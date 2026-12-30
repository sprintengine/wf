/** The pattern of foam on the water, made once for the beach pictures. */
import * as THREE from "three";

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function tile(data: Uint8Array, size: number) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// Red is a net of threads, like old foam or light on the seabed. Green is soft cloud, and blue is fine bubbles.
export function froth(size = 512) {
  const rnd = random(21);
  const cells = (n: number) => {
    const p = Array.from({ length: n * n }, () => [rnd(), rnd()]);
    return (u: number, v: number) => {
      const x = u * n;
      const y = v * n;
      const cx = Math.floor(x);
      const cy = Math.floor(y);
      let a = 9;
      let b = 9;
      for (let j = -1; j < 2; j++)
        for (let i = -1; i < 2; i++) {
          const q = p[((cy + j + n) % n) * n + ((cx + i + n) % n)];
          const d = Math.hypot(cx + i + q[0] - x, cy + j + q[1] - y);
          if (d < a) {
            b = a;
            a = d;
          } else if (d < b) b = d;
        }
      return [a, b];
    };
  };
  const cloud = (n: number) => {
    const p = Array.from({ length: n * n }, () => rnd());
    return (u: number, v: number) => {
      const x = u * n;
      const y = v * n;
      const cx = Math.floor(x);
      const cy = Math.floor(y);
      const s = (t: number) => t * t * (3 - 2 * t);
      const fx = s(x - cx);
      const fy = s(y - cy);
      const g = (i: number, j: number) =>
        p[((cy + j) % n) * n + ((cx + i) % n)];
      return (
        (g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) +
        (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy
      );
    };
  };
  const big = cells(7);
  const small = cells(17);
  const fine = cells(60);
  const clouds = [4, 8, 16, 32, 64].map(cloud);
  const wrap = (t: number) => t - Math.floor(t);
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      let c = 0;
      clouds.forEach((f, i) => (c += f(u, v) * 0.5 ** (i + 1)));
      // Bending the cells stops their edges from looking ruled.
      const bu = wrap(
        u + 0.05 * (clouds[1](u, v) - 0.5) + 0.02 * (clouds[3](u, v) - 0.5),
      );
      const bv = wrap(
        v + 0.05 * (clouds[2](u, v) - 0.5) + 0.02 * (clouds[3](v, u) - 0.5),
      );
      const [a, b] = big(bu, bv);
      const [d, e] = small(bu, bv);
      const net = Math.max(1 - (b - a) * 2.6, 0.72 * (1 - (e - d) * 2.4));
      const i = (y * size + x) * 4;
      out[i] = 255 * Math.max(0, Math.min(1, net));
      out[i + 1] = 255 * Math.min(1, c * 1.03);
      out[i + 2] = 255 * Math.max(0, 1 - fine(u, v)[0] * 1.2);
      out[i + 3] = 255;
    }
  return tile(out, size);
}
