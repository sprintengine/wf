/**
 * How each swell bends, slows and grows over the real seabed, worked out in a
 * worker. For one swell it solves |grad S| = k(depth) for the phase S (where
 * every crest is), then carries the wave energy along the rays, so that a
 * headland shelters the water behind it and a shoal focuses the swell.
 */

/** Heights of the seabed; rows run north to south, x east and y north. */
export interface Grid {
  n: number;
  x0: number;
  y0: number;
  step: number;
  bed: Float32Array;
  /** How tall the trees stand on it, where that is known. */
  trees?: Float32Array;
}
/** One regular wave of a swell: angular frequency, way, amplitude and phase. */
export interface Train {
  w: number;
  dir: [number, number];
  a: number;
  ph: number;
}
interface Fields {
  S: Float32Array[];
  A: Float32Array[];
}
/** The answer to a job: each wave's phase and amplitude over both grids, and the wind's own waves. */
export interface Solved {
  id: number;
  out: { bay: Fields; near: Fields };
  /** For each place in the bay, the height of the wind's own waves and the share of the wind that reaches the water. */
  sea: Float32Array;
}
interface Ray {
  S: Float32Array;
  F: Float32Array;
  A: Float32Array;
  px: Float32Array;
  py: Float32Array;
  grid: Grid;
}
interface Job {
  grids?: { near: Grid; bay: Grid };
  id: number;
  tide: number;
  trains: Train[];
  wind: number;
  from: number;
}

const G = 9.81;
const INF = 1e9;

/** Wave number at depth h for angular frequency w (Newton on the dispersion relation). */
function waveNumber(w: number, h: number) {
  const k0 = (w * w) / G;
  let k = k0 / Math.sqrt(Math.tanh(Math.max(k0 * h, 1e-4)));
  for (let i = 0; i < 4; i++) {
    const t = Math.tanh(k * h);
    k -= (G * k * t - w * w) / (G * t + G * k * h * (1 - t * t));
  }
  return k;
}
function groupSpeed(w: number, k: number, h: number) {
  const x = Math.min(2 * k * h, 60);
  return (w / k) * 0.5 * (1 + x / Math.sinh(x));
}

function solve(grid: Grid, tide: number, train: Train, outer?: Ray): Ray {
  const { n, step, bed, x0, y0 } = grid;
  const N = n * n;
  const S = new Float32Array(N).fill(INF);
  const F = new Float32Array(N);
  const K = new Float32Array(N);
  const C = new Float32Array(N);
  // k and cg by depth, from a table
  const tabK: number[] = [],
    tabC: number[] = [];
  for (let i = 0; i <= 700; i++) {
    const h = 0.7 + i * 0.1;
    const k = waveNumber(train.w, h);
    tabK.push(k);
    tabC.push(groupSpeed(train.w, k, h));
  }
  const wet = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const d = tide - bed[i];
    wet[i] = d > -0.6 ? 1 : 0;
    const q = Math.min(700, Math.max(0, Math.round((d - 0.3) * 10)));
    K[i] = tabK[q];
    C[i] = tabC[q];
  }
  const kd = waveNumber(train.w, 60);
  const F0 = train.a * train.a * groupSpeed(train.w, kd, 60);
  const [dx, dy] = train.dir;
  const fixed = new Uint8Array(N);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      if (i && j && i < n - 1 && j < n - 1) continue;
      const c = j * n + i;
      if (!wet[c]) continue;
      const x = x0 + i * step,
        y = y0 - j * step;
      if (outer) {
        S[c] = sample(outer.grid, outer.S, x, y);
        F[c] = sample(outer.grid, outer.F, x, y);
        if (S[c] > INF / 100) {
          S[c] = INF;
          continue;
        }
        fixed[c] = 1;
      } else {
        // only the edges the swell comes in through
        const nx = i === 0 ? 1 : i === n - 1 ? -1 : 0,
          ny = j === 0 ? -1 : j === n - 1 ? 1 : 0;
        if (nx * dx + ny * dy <= 0.02) continue;
        S[c] = kd * (dx * x + dy * y) + 6000;
        F[c] = F0;
        fixed[c] = 1;
      }
    }
  for (let pass = 0; pass < 8; pass++) {
    const fi = pass & 1,
      fj = (pass >> 1) & 1;
    for (let jj = 0; jj < n; jj++) {
      const j = fj ? n - 1 - jj : jj;
      for (let ii = 0; ii < n; ii++) {
        const i = fi ? n - 1 - ii : ii,
          c = j * n + i;
        if (!wet[c]) continue;
        const a = Math.min(i ? S[c - 1] : INF, i < n - 1 ? S[c + 1] : INF);
        const b = Math.min(j ? S[c - n] : INF, j < n - 1 ? S[c + n] : INF);
        const f = K[c] * step;
        const m = Math.min(a, b);
        if (m >= INF) continue;
        const s =
          Math.abs(a - b) >= f
            ? m + f
            : (a + b + Math.sqrt(2 * f * f - (a - b) ** 2)) / 2;
        if (s < S[c]) {
          S[c] = s;
          fixed[c] = 0;
        }
      }
    }
  }
  // energy, in the order the crests arrive
  const keys = new Float64Array(N);
  let count = 0;
  for (let c = 0; c < N; c++)
    if (wet[c] && S[c] < INF)
      keys[count++] = Math.round(S[c] * 256) * 65536 + c;
  const order = keys
    .subarray(0, count)
    .sort()
    .map((v) => v % 65536);
  const px = new Float32Array(N),
    py = new Float32Array(N);
  for (const c of order) {
    const i = c % n,
      j = (c / n) | 0;
    let ax = 0,
      ay = 0,
      sx = 0,
      sy = 0,
      cx = -1,
      cy = -1;
    if (i && S[c - 1] < S[c]) {
      ax = S[c] - S[c - 1];
      sx = 1;
      cx = c - 1;
    }
    if (i < n - 1 && S[c + 1] < S[c] && S[c] - S[c + 1] > ax) {
      ax = S[c] - S[c + 1];
      sx = -1;
      cx = c + 1;
    }
    if (j && S[c - n] < S[c]) {
      ay = S[c] - S[c - n];
      sy = 1;
      cy = c - n;
    }
    if (j < n - 1 && S[c + n] < S[c] && S[c] - S[c + n] > ay) {
      ay = S[c] - S[c + n];
      sy = -1;
      cy = c + n;
    }
    const l = Math.hypot(ax, ay) || 1;
    ax /= l;
    ay /= l;
    if (fixed[c]) {
      const x = x0 + i * step,
        y = y0 - j * step;
      px[c] = outer ? sample(outer.grid, outer.px, x, y) : dx;
      py[c] = outer ? sample(outer.grid, outer.py, x, y) : -dy;
      continue;
    }
    px[c] = ax * sx;
    py[c] = ay * sy;
    let inn = 0;
    if (cx >= 0) inn += F[cx] * Math.max(0, px[cx] * sx);
    if (cy >= 0) inn += F[cy] * Math.max(0, py[cy] * sy);
    F[c] = Math.min(F0 * 2.2, inn / (ax + ay || 1));
  }
  // amplitude, lightly smoothed; dry cells take a neighbour's phase so the
  // shader can interpolate across the waterline
  const A = new Float32Array(N);
  for (const c of order) A[c] = Math.sqrt(F[c] / C[c]);
  const B = new Float32Array(N);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let s = 0,
        m = 0;
      for (let q = -1; q < 2; q++)
        for (let p = -1; p < 2; p++) {
          const u = i + p,
            v = j + q;
          if (u < 0 || v < 0 || u >= n || v >= n) continue;
          const c = v * n + u;
          if (S[c] < INF) {
            s += A[c];
            m++;
          }
        }
      B[j * n + i] = m ? s / m : 0;
    }
  for (let g = 0; g < 6; g++) {
    const add: [number, number][] = [];
    for (let j = 1; j < n - 1; j++)
      for (let i = 1; i < n - 1; i++) {
        const c = j * n + i;
        if (S[c] < INF) continue;
        let m = INF;
        for (const o of [-1, 1, -n, n]) m = Math.min(m, S[c + o]);
        if (m < INF) add.push([c, m + K[c] * step * 0.6]);
      }
    for (const [c, s] of add) S[c] = s;
  }
  return { S, F, A: B, px, py, grid };
}
function sample(g: Grid, V: Float32Array, x: number, y: number) {
  const u = Math.min(g.n - 1.001, Math.max(0, (x - g.x0) / g.step));
  const v = Math.min(g.n - 1.001, Math.max(0, (g.y0 - y) / g.step));
  const i = u | 0,
    j = v | 0,
    a = u - i,
    b = v - j,
    c = j * g.n + i;
  const p = [V[c], V[c + 1], V[c + g.n], V[c + g.n + 1]];
  if (Math.max(p[0], p[1], p[2], p[3]) >= INF / 100)
    return Math.min(p[0], p[1], p[2], p[3]);
  return (
    (p[0] * (1 - a) + p[1] * a) * (1 - b) + (p[2] * (1 - a) + p[3] * a) * b
  );
}

/**
 * How much of the wind's push is lost at a distance behind something this tall.
 * The lee of trees or a bluff reaches some fifty times their height out over
 * the water (Markfort and others, 2010).
 */
const lost = (away: number, tall: number) =>
  0.85 * Math.exp((-3 * away) / (50 * tall));
/** Air that has crossed any land arrives slowed, and takes some hundreds of metres of water to pick up again. */
const slowed = (fetch: number) => 0.45 * Math.exp(-fetch / 400);
/** How far upwind land and trees are looked at, metres from the shore. */
const INLAND = 1500;

/**
 * The chop the wind raises, by how far it has blown over water here, and how
 * much of the wind the land upwind lets through: two numbers for each place.
 */
function windSea(grid: Grid, tide: number, U: number, from: number) {
  const { n, step, bed, trees } = grid;
  const H = new Float32Array(n * n),
    share = new Float32Array(n * n).fill(1);
  const r = (from * Math.PI) / 180,
    dx = Math.sin(r),
    dy = -Math.cos(r);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let x = i,
        y = j,
        fetch = 0;
      const here = j * n + i;
      if (tide - bed[here] <= 0) continue;
      for (;;) {
        x += dx;
        y += dy;
        fetch += step;
        if (x < 0 || y < 0 || x >= n || y >= n) {
          fetch = 1e5;
          break;
        }
        if (bed[(y | 0) * n + (x | 0)] > tide + 1) break;
      }
      let blows = 1;
      if (fetch < 1e5) {
        let gone = 0,
          atShore = 0;
        for (let d = 0; d < INLAND; d += step, x += dx, y += dy) {
          if (x < 0 || y < 0 || x >= n || y >= n) break;
          const c = (y | 0) * n + (x | 0),
            tall = bed[c] - tide + (trees?.[c] ?? 0);
          if (tall < 1.5) continue;
          gone = Math.max(gone, lost(fetch + d, tall));
          atShore = Math.max(atShore, lost(d, tall));
        }
        const left = (1 - gone) * (1 - slowed(fetch));
        share[here] = Math.sqrt(left);
        // the waves here grew on the wind all the way from the shore
        blows = Math.sqrt((left + (1 - atShore) * (1 - slowed(0))) / 2);
      }
      H[here] = chop(U * blows, fetch);
    }
  // the wind's spread of directions softens the edge of a lee
  for (const V of [H, share])
    for (let p = 0; p < 3; p++)
      for (let j = 1; j < n - 1; j++)
        for (let i = 1; i < n - 1; i++) {
          const c = j * n + i;
          if (!H[c]) continue;
          let sum = V[c] * 2,
            of = 2;
          for (const o of [-1, 1, -n, n])
            if (H[c + o]) {
              sum += V[c + o];
              of++;
            }
          V[c] = sum / of;
        }
  // the picture blends each place with the next, so the edge of the land takes the share of the water beside it
  for (let j = 1; j < n - 1; j++)
    for (let i = 1; i < n - 1; i++) {
      const c = j * n + i;
      if (H[c]) continue;
      const wet = [-1, 1, -n, n, -n - 1, -n + 1, n - 1, n + 1].filter(
        (o) => H[c + o],
      );
      if (wet.length)
        share[c] = wet.reduce((sum, o) => sum + share[c + o], 0) / wet.length;
    }
  const both = new Float32Array(n * n * 2);
  for (let c = 0; c < H.length; c++) both.set([H[c], share[c]], c * 2);
  return both;
}
/** JONSWAP fetch-limited growth. */
function chop(U: number, fetch: number) {
  if (U < 1) return 0.01;
  const x = Math.min((G * fetch) / (U * U), 2.2e4);
  return Math.min(0.45, (0.0016 * Math.sqrt(x) * U * U) / G); // longer waves come from the forecast
}

let grids: { near: Grid; bay: Grid };
self.onmessage = ({ data }: MessageEvent<Job>) => {
  if (data.grids) {
    grids = data.grids;
    return;
  }
  const { id, tide, trains, wind, from } = data;
  const pack = (g: Grid): Fields => ({
    S: [0, 1].map(() => new Float32Array(g.n * g.n * 4)),
    A: [0, 1].map(() => new Float32Array(g.n * g.n * 4)),
  });
  const out = { bay: pack(grids.bay), near: pack(grids.near) };
  trains.forEach((t, i) => {
    const bay = solve(grids.bay, tide, t);
    const near = solve(grids.near, tide, t, bay);
    for (const [name, r] of [
      ["bay", bay],
      ["near", near],
    ] as const) {
      const o = out[name],
        q = i >> 2,
        m = i & 3;
      for (let c = 0; c < r.S.length; c++) {
        o.S[q][c * 4 + m] = r.S[c] >= INF ? 0 : r.S[c];
        o.A[q][c * 4 + m] = r.S[c] >= INF ? 0 : r.A[c];
      }
    }
  });
  const sea = windSea(grids.bay, tide, wind, from);
  self.postMessage({ id, out, sea } satisfies Solved);
};
