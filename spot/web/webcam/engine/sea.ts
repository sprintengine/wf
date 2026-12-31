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
  /** The device cannot keep up, so the picture has stopped as if it were paused. */
  onStopped: () => void;
  /** The first picture is on the canvas. */
  onReady: () => void;
  /** There is no picture, or no longer one. */
  onFailed: (why: Failure) => void;
}

/**
 * Why there is no picture: the browser took the graphics card away, the card
 * would not take a shader, or what it drew came out black.
 */
export type Failure = "lost" | "shader" | "blank";

/** What draws on the canvas, and says so when it cannot. */
export function painter({
  canvas,
  onFailed,
}: Pick<SceneOptions, "canvas" | "onFailed">) {
  const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "low-power",
    }),
    gl = renderer.getContext() as WebGL2RenderingContext;
  renderer.autoClear = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  let told = false;
  const fail = (why: Failure, more = "") => {
    if (told) return;
    told = true;
    const info = gl.getExtension("WEBGL_debug_renderer_info"),
      card = info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
    console.warn(`Webcam not drawn: ${why}. ${card ?? ""} ${more}`);
    onFailed(why);
  };
  renderer.debug.onShaderError = (_, program, vertex, fragment) =>
    fail(
      "shader",
      [
        gl.getProgramInfoLog(program),
        gl.getShaderInfoLog(vertex),
        gl.getShaderInfoLog(fragment),
      ].join(" "),
    );
  const lost = () => fail("lost");
  canvas.addEventListener("webglcontextlost", lost);
  return {
    renderer,
    fail,
    stop() {
      canvas.removeEventListener("webglcontextlost", lost);
      renderer.dispose();
    },
  };
}
export type Painter = ReturnType<typeof painter>;

export const rad = (d: number) => (d * Math.PI) / 180;
export const clamp = (v: number, a: number, b: number) =>
  Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const hash = (i: number) => {
  const s = Math.sin(i * 127.1 + 3.7) * 43758.5453;
  return s - Math.floor(s);
};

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

export const QUAD_V = `out vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
/**
 * The light of a low sun, over photos taken with it high (`uLow`, 0 to 1): a
 * deeper sky with the glow along the horizon, warmest under the sun, and a
 * shore with no sun on it.
 */
/**
 * The sun on rough water, for any shader that draws it: small faces that happen
 * to throw it at the eye. Each is a point that flashes and goes; how likely one
 * is follows from the slope it needs against the slope the water has there (Cox
 * and Munk, 1954). `at` is the place in the view, across and down, as angles.
 */
export const GLINTS = /* glsl */ `
float hash1(vec2 p){ p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float glints(vec3 N, vec3 V, vec3 sun, float mss, vec2 at){
  vec3 H = normalize(V + sun); vec2 off = H.xz / max(H.y, 0.05) - N.xz / max(N.y, 0.05);
  float like = 0.30 * exp(-dot(off, off) / (mss * 2.6 + 0.0004)), sum = 0.0; if (like < 0.002) return 0.0;
  for (int k = 0; k < 2; k++) {
    vec2 g = at * vec2(300.0, 560.0) * (k == 0 ? 1.0 : 0.61) + float(k) * 17.3, id = floor(g);
    float h = hash1(id), t = uTime * (3.0 + 3.0 * h) + h * 40.0, n = floor(t);
    vec2 c = 0.3 + 0.4 * vec2(hash1(id + n * 1.7), hash1(id + n * 2.9 + 5.0));
    sum += step(hash1(id + n * 0.37 + 9.0), like) * sin(3.14159 * (t - n)) * smoothstep(0.36, 0.05, length((g - id - c) * vec2(0.8, 1.0))) * (0.35 + h);
  }
  return sum;
}`;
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
/**
 * The sun itself, where it is in the view: far too bright for a camera, so it
 * is a white patch wider than the sun, with a glow round it. Cloud dims it,
 * and it goes down behind the land, which is the dark part of the photo.
 */
export const SUN = /* glsl */ `
vec3 withSun(vec3 c, vec3 way, vec3 sun, float clear){
  float r = length(normalize(way) - sun), sky = smoothstep(0.05, 0.15, dot(c, vec3(0.3, 0.59, 0.11)));
  if (r > 0.9 || sun.y < -0.012 || clear < 0.01) return c;
  vec3 warm = mix(vec3(1.0, 0.93, 0.80), vec3(1.0, 0.62, 0.30), uLow);
  float near = 5.0 * exp(-r * r / 0.00009) + 0.75 * exp(-r / 0.017), wide = 0.34 * exp(-r / 0.055) + 0.16 * exp(-r / 0.20);
  return c + clear * (mix(warm, vec3(1.0), 0.6 * smoothstep(0.022, 0.006, r)) * near * sky + warm * wide * mix(0.30, 1.0, sky));
}`;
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

/** Milliseconds between pictures: about fifteen a second, as webcams send. */
const PACE = 62;
/**
 * Draw again and again while the canvas is on screen, or once for each change
 * where the picture is to be still. A device that falls behind is given fewer
 * lines, then fewer pictures a second, and at last a still one, so that the
 * page stays usable and nobody watches it stutter.
 */
const LADDER = [
  { lines: 720, every: PACE },
  { lines: 540, every: PACE },
  { lines: 400, every: PACE },
  { lines: 400, every: 100 },
  { lines: 400, every: 160 },
];
export function clock({
  canvas,
  onStopped,
  ready,
  size,
  step,
}: {
  canvas: HTMLCanvasElement;
  onStopped: () => void;
  ready: () => boolean;
  size: (lines: number) => boolean;
  step: (dt: number) => void;
}) {
  let rung = 0,
    seen = 0,
    slow = 0,
    stuck = 0,
    last = 0,
    frame = 0,
    visible = true,
    paused = false,
    due = true;
  if (software(canvas)) {
    paused = true;
    onStopped();
    rung = LADDER.length - 1;
  }
  const eye = new IntersectionObserver((e) => {
    visible = e[e.length - 1].isIntersecting;
  });
  eye.observe(canvas);
  const stop = () => {
    paused = true;
    seen = slow = stuck = 0;
    onStopped();
  };
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (!ready() || !visible || document.hidden) {
      last = now;
      return;
    }
    const { lines, every } = LADDER[rung];
    if (paused) {
      last = now;
      if (size(lines) || due) {
        due = false;
        step(0.04);
      }
      return;
    }
    const gap = now - last;
    if (gap < every - 4) return;
    stuck = gap > 400 && last ? stuck + 1 : 0;
    if (stuck === 3 || (stuck && gap > 1500)) stop();
    if (gap < 500) {
      seen++;
      if (gap > Math.max(95, every * 1.6)) slow++;
      if (seen === 30) {
        if (slow > 14) {
          if (rung < LADDER.length - 1) rung++;
          else stop();
        }
        seen = slow = 0;
      }
    }
    last = now;
    due = false;
    size(lines);
    step(clamp(gap / 1000, 0.001, 0.25));
  };
  frame = requestAnimationFrame(tick);
  return {
    draw() {
      due = true;
    },
    /** Stop the water where it is, or let it go on. A new hour is still drawn, once. */
    rest(on: boolean) {
      paused = on;
    },
    stop() {
      cancelAnimationFrame(frame);
      eye.disconnect();
    },
  };
}

/** The part of a photo that may be shown, and what stands in its middle (`x`). */
export interface Frame {
  x: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  off?: number;
}

/**
 * The part of the photo that fits a frame of this shape: all its rows, or
 * fewer where the frame is wider than the photo: `off` is how much of what goes
 * is taken from the top. In the photo's own pixels.
 */
export function crop({ off = 0.62, ...f }: Frame, aspect: number) {
  const rows = Math.min(f.y1 - f.y0, (f.x1 - f.x0) / aspect),
    y0 = f.y0 + (f.y1 - f.y0 - rows) * off,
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
