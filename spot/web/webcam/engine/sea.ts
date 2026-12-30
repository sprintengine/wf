/**
 * What every webcam picture shares: the waves that a wind raises, drawn as two
 * tiles of water, the sun over the place, and soft noise.
 */
import * as THREE from "three";
import type { Conditions } from "../conditions";

/** A webcam picture, drawn on the canvas it was started with. */
export interface Scene {
  /** Draw other conditions: another hour, or the same one a little later. */
  set(conditions: Conditions): void;
  /** Hold the picture where it is, or let it move again. */
  rest(held: boolean): void;
  /** Stop drawing and let the graphics card's memory go. */
  stop(): void;
}

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  /** One picture and no movement, for a reader who asks for less motion. */
  still: boolean;
  /** The first picture is on the canvas. */
  onReady: () => void;
}

export const rad = (d: number) => (d * Math.PI) / 180;
export const clamp = (v: number, a: number, b: number) =>
  Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const hash = (i: number) => {
  const s = Math.sin(i * 127.1 + 3.7) * 43758.5453;
  return s - Math.floor(s);
};

export interface Wave {
  kx: number;
  ky: number;
  w: number;
  a: number;
  ph: number;
}
export interface Ripples {
  A: Wave[];
  B: Wave[];
  LA: number;
  LB: number;
  h: number;
  t: number;
  mss: number;
}

/** Waves that a wind raises over a stretch of water: JONSWAP (1973). Height in metres, period in seconds. */
export function windSea(U: number, fetch: number) {
  const g = 9.81,
    u = Math.max(U, 0.5),
    x = Math.min((g * fetch) / (u * u), 2.2e4);
  return {
    h: (0.0016 * Math.sqrt(x) * u * u) / g,
    t: (0.286 * Math.cbrt(x) * u) / g,
    x,
  };
}

/** Waves in each of the two tiles. */
export const N = 60;
export const QUAD_V = `out vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
// One tile of water: every wave fits a whole number of times, so the tile repeats without a seam.
export const TILE_F = /* glsl */ `
precision highp float; in vec2 vUv; uniform vec4 uW[${N}]; uniform float uL; out vec4 o;
void main(){
  vec2 p = vUv * uL; float h = 0.0, c = 0.0; vec2 s = vec2(0.0);
  for (int i = 0; i < ${N}; i++) {
    vec4 w = uW[i]; float k = length(w.xy), q = dot(w.xy, p) - w.z, ka = k * w.w, cs = cos(q), sn = sin(q);
    h += w.w * (cs + 0.5 * ka * (2.0 * cs * cs - 1.0));
    s -= w.w * w.xy * sn * (1.0 + 2.0 * ka * cs); c += ka * cs;
  }
  o = vec4(h, s, c);
}`;
/**
 * The waves for a wind: two sets, the longer in one tile and the ripples in the
 * other. `to` is the way they run, clockwise from straight ahead, and `dep` the
 * depth of the water.
 */
export function waves(
  U0: number,
  fetch: number,
  to: number,
  dep: number,
): Ripples {
  const m = windSea(U0, fetch),
    w0 = (2 * Math.PI) / Math.max(m.t, 0.45),
    g = 9.81;
  const S = (w: number) =>
    (1 / w ** 4) *
    Math.exp(-1.25 * (w0 / w) ** 4) *
    3.3 **
      Math.exp(-((w - w0) ** 2) / (2 * (w < w0 ? 0.07 : 0.09) ** 2 * w0 * w0));
  const LA = clamp((9 * 2 * Math.PI * g) / (w0 * w0), 6, 60),
    LB = LA / 4.3;
  const pick = (L: number, a: number, b: number, seed: number) => {
    const list: Wave[] = [];
    for (let i = 0; i < N; i++) {
      const f = (i + hash(i + seed)) / N,
        w = a * (b / a) ** f,
        dw = (w * Math.log(b / a)) / N;
      let k = (w * w) / g;
      for (let j = 0; j < 6; j++) k = (w * w) / (g * Math.tanh(k * dep));
      const wide = 0.95 + 0.9 * clamp(w / w0 / 3 - 0.33, 0, 1),
        th =
          to +
          wide *
            1.25 *
            (hash(i * 7 + seed) +
              hash(i * 13 + seed + 5) +
              hash(i * 29 + seed + 9) -
              1.5);
      const nx = Math.round((k * Math.sin(th) * L) / 6.28319),
        ny = Math.round((k * Math.cos(th) * L) / 6.28319);
      if (!nx && !ny) continue;
      const kx = (nx * 6.28319) / L,
        ky = (ny * 6.28319) / L,
        kk = Math.hypot(kx, ky);
      list.push({
        kx,
        ky,
        w: Math.sqrt(g * kk * Math.tanh(kk * dep) + 7.4e-5 * kk ** 3),
        a: Math.sqrt(2 * S(w) * dw),
        ph: hash(i * 3 + seed) * 6.283,
      });
    }
    return list;
  };
  const A = pick(LA, 0.75 * w0, 3.3 * w0, 11),
    B = pick(LB, 3.3 * w0, 10 * w0, 77),
    e = [...A, ...B].reduce((v, o) => v + (o.a * o.a) / 2, 0),
    s = m.h / 4 / Math.sqrt(e);
  for (const o of [...A, ...B]) o.a *= s;
  // the slopes of a real sea grow with the wind: Cox and Munk (1954), less on short water
  const want = (0.003 + 0.00512 * U0) * 0.62,
    mss = (l: Wave[]) =>
      l.reduce((v, o) => v + (o.a * Math.hypot(o.kx, o.ky)) ** 2 / 2, 0),
    have = mss(A),
    left = Math.max(want - have, want * 0.25),
    b = Math.sqrt(left / Math.max(mss(B), 1e-9));
  for (const o of B) o.a *= clamp(b, 0.3, 3);
  // with no wind the water lies still
  const calm = clamp(U0 / 1.5, 0, 1);
  for (const o of [...A, ...B]) o.a *= calm;
  return { A, B, LA, LB, h: m.h * calm, t: m.t, mss: mss(A) + mss(B) };
}

/**
 * The light of a low sun, over photos taken with it high (`uLow`, 0 to 1): a
 * deeper sky with the glow along the horizon, warmest under the sun, and a
 * shore with no sun on it.
 */
export const LOW_SUN = /* glsl */ `
uniform float uLow;
vec3 lowSky(vec3 c, float up, float fromSun){      // up: tangent above the horizon; fromSun: radians round from the sun
  if (uLow < 0.004) return c;
  float y = dot(c, vec3(0.3, 0.59, 0.11)), w = exp(-pow(abs(atan(sin(fromSun), cos(fromSun))), 2.0) * 1.1), h = exp(-max(up, 0.0) * 5.0) * (up < 0.0 ? 0.45 : 1.0);
  vec3 glow = mix(c, vec3(y), 0.75) * mix(vec3(1.02, 0.86, 0.84), vec3(1.55, 0.98, 0.56), w);
  return mix(c, mix(c * vec3(0.62, 0.68, 0.84), glow, h), uLow);
}
// The shore as it is with no sun on it: the photo's sunlit faces and hard shadows are evened out, at two scales.
vec3 noSun(sampler2D t, vec2 u){
  vec3 k = vec3(0.3, 0.59, 0.11), l = lin(texture(t, u).rgb);
  vec4 a = textureLod(t, u, 2.6), b = textureLod(t, u, 5.0);
  float y = dot(l, k), fine = dot(lin(a.rgb / max(a.a, 0.3)), k), wide = dot(lin(b.rgb / max(b.a, 0.3)), k);
  float even = pow(0.075 / (fine + 0.008), 0.62) * pow(0.075 / (wide + 0.012), 0.30);
  return mix(vec3(y), l, 0.40) * clamp(even, 0.12, 2.2) * vec3(0.90, 0.97, 1.08);
}
`;
/** How far a sun this high, in degrees, is a low one, and how bright the camera makes the picture then. */
export const lowSun = (el: number) => {
  const q = clamp((7.5 - el) / 6, 0, 1),
    up = clamp(el / 9, 0, 1),
    set = clamp((el + 7) / 7, 0, 1);
  return {
    low: q * q * (3 - 2 * q),
    bright: (0.72 + 0.28 * up) * (0.01 + 0.99 * set ** 2),
  };
};

/** The two tiles, drawn again for each picture. */
export function tiles(renderer: THREE.WebGLRenderer) {
  const target = () => {
    const t = new THREE.WebGLRenderTarget(512, 512, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      minFilter: THREE.LinearMipmapLinearFilter,
      generateMipmaps: true,
    });
    t.texture.anisotropy = Math.min(
      16,
      renderer.capabilities.getMaxAnisotropy(),
    );
    return t;
  };
  const A = target(),
    B = target();
  const uniforms = {
    uW: { value: Array.from({ length: N }, () => new THREE.Vector4()) },
    uL: { value: 24 },
  };
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: QUAD_V,
    fragmentShader: TILE_F,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });
  return {
    A: A.texture,
    B: B.texture,
    draw(sea: Ripples, time: number, pass: Pass) {
      for (const [target, list, length] of [
        [A, sea.A, sea.LA],
        [B, sea.B, sea.LB],
      ] as const) {
        uniforms.uL.value = length;
        uniforms.uW.value.forEach((v, i) => {
          const o = list[i];
          if (o) v.set(o.kx, o.ky, (o.w * time + o.ph) % (2 * Math.PI), o.a);
          else v.set(1, 0, 0, 0);
        });
        pass(material, target);
      }
    },
    dispose() {
      A.dispose();
      B.dispose();
      material.dispose();
    },
  };
}

/** Draw one material over the whole of a target, or of the canvas. */
export type Pass = (
  material: THREE.Material,
  target: THREE.WebGLRenderTarget | null,
) => void;
export function passes(renderer: THREE.WebGLRenderer): Pass {
  const scene = new THREE.Scene(),
    camera = new THREE.Camera(),
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  scene.add(quad);
  return (material, target) => {
    quad.material = material as THREE.MeshBasicMaterial;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  };
}

/** No graphics card: the processor draws, so each frame holds up the whole page. */
function software(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2"),
    info = gl?.getExtension("WEBGL_debug_renderer_info");
  return (
    !!info &&
    /swiftshader|llvmpipe|softpipe|software|basic render/i.test(
      String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)),
    )
  );
}

/**
 * Draw again and again while the canvas is on screen, or once for each change
 * where the picture is to be still. A slow device is given fewer lines, and one
 * that cannot keep up at all a still picture, so that the page stays usable.
 */
export function clock({
  canvas,
  still,
  every,
  ready,
  size,
  step,
}: {
  canvas: HTMLCanvasElement;
  still: boolean;
  every: number;
  ready: () => boolean;
  size: (lines: number) => boolean;
  step: (dt: number) => void;
}) {
  let lines = 720,
    seen = 0,
    slow = 0,
    stuck = 0,
    last = 0,
    frame = 0,
    visible = true,
    held = false,
    due = true;
  if (software(canvas)) {
    still = true;
    lines = 400;
  }
  const eye = new IntersectionObserver((e) => {
    visible = e[e.length - 1].isIntersecting;
  });
  eye.observe(canvas);
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (!ready() || !visible || held || document.hidden) {
      last = now;
      return;
    }
    if (still) {
      if (size(lines) || due) {
        due = false;
        step(0.04);
      }
      return;
    }
    const gap = now - last;
    if (gap < every - 4) return;
    stuck = gap > 400 && last ? stuck + 1 : 0;
    if (stuck === 3 || (stuck && gap > 1500)) still = true;
    if (gap < 500) {
      seen++;
      if (gap > 95) slow++;
      if (seen === 45) {
        if (slow > 20 && lines > 400) lines = lines > 540 ? 540 : 400;
        seen = slow = 0;
      }
    }
    last = now;
    size(lines);
    step(clamp(gap / 1000, 0.001, 0.25));
  };
  frame = requestAnimationFrame(tick);
  return {
    draw() {
      due = true;
    },
    rest(on: boolean) {
      held = on;
    },
    stop() {
      cancelAnimationFrame(frame);
      eye.disconnect();
    },
  };
}

/**
 * The part of the photo that fits a frame of this shape: all its rows, or
 * fewer where the frame is wider than the photo. In the photo's own pixels.
 */
export function crop(
  f: { x: number; x0: number; x1: number; y0: number; y1: number },
  aspect: number,
) {
  const rows = Math.min(f.y1 - f.y0, (f.x1 - f.x0) / aspect),
    y0 = f.y0 + (f.y1 - f.y0 - rows) * 0.62,
    half = (rows * aspect) / 2;
  const x = clamp(f.x, f.x0 + half, f.x1 - half);
  return { x0: x - half, x1: x + half, y0, y1: y0 + rows };
}

export function noise() {
  const n = 256,
    out = new Float32Array(n * n);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let amp = 1,
    sum = 0;
  for (let cells = 8; cells <= 128; cells *= 2) {
    const g = Array.from({ length: cells * cells }, rnd),
      s = (t: number) => t * t * (3 - 2 * t),
      q = (x: number, y: number) => g[(y % cells) * cells + (x % cells)];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const u = (i / n) * cells,
          v = (j / n) * cells,
          a = u | 0,
          b = v | 0,
          fu = s(u - a),
          fv = s(v - b);
        out[j * n + i] +=
          amp *
          ((q(a, b) * (1 - fu) + q(a + 1, b) * fu) * (1 - fv) +
            (q(a, b + 1) * (1 - fu) + q(a + 1, b + 1) * fu) * fv);
      }
    sum += amp;
    amp *= 0.5;
  }
  const t = new THREE.DataTexture(
    Uint8Array.from(out, (v) =>
      clamp(((v / sum - 0.5) * 1.75 + 0.5) * 255, 0, 255),
    ),
    n,
    n,
    THREE.RedFormat,
  );
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** The sun over the place: NOAA's low-precision equations. */
export function sunAt(ms: number, lat: number, lon: number) {
  const d = ms / 864e5 + 2440587.5 - 2451545,
    g = rad(357.529 + 0.98560028 * d),
    q = 280.459 + 0.98564736 * d,
    L = rad(q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)),
    e = rad(23.439);
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)),
    dec = Math.asin(Math.sin(e) * Math.sin(L)),
    H = rad((18.697374558 + 24.06570982441908 * d) * 15 + lon) - ra,
    la = rad(lat);
  const el = Math.asin(
      Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H),
    ),
    az = Math.atan2(
      -Math.sin(H),
      Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H),
    );
  return { el: (el * 180) / Math.PI, az: ((az * 180) / Math.PI + 360) % 360 };
}
