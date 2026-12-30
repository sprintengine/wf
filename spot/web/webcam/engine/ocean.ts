/**
 * The wind's sea as a whole spectrum: every wave that fits in two tiles of
 * water, some sixty thousand of them, moved each frame on the graphics card by a
 * fast Fourier transform (Tessendorf, 2001). The water also moves back and
 * forth, not only up and down, which draws the crests sharp and the troughs flat.
 */
import * as THREE from "three";
import { QUAD_V, clamp, type Pass } from "./sea";

/** Cells along each side of a tile. A power of two. */
const N = 256;
const G = 9.81;

/** A wind sea to draw. */
export interface WindSea {
  /** Significant height, metres, and peak period, seconds. */
  h: number;
  t: number;
  /** The way the waves run, in the tiles' own axes: radians round from the second towards the first. */
  to: number;
  /** Depth of the water, metres. */
  depth: number;
  /** The wind, m/s, for the slope of the small ripples. */
  wind: number;
}
/** One tile's waves at the start: for each, its own size and phase and those of the one running the other way. */
export interface Tile {
  length: number;
  waves: Float32Array;
}
export interface Spectrum {
  A: Tile;
  B: Tile;
  /** Significant height, and the mean square of the slope. */
  h: number;
  mss: number;
  depth: number;
}

const omega = (k: number, depth: number) =>
  Math.sqrt(G * k * Math.tanh(k * depth) + 7.4e-5 * k ** 3);
const sech2 = (x: number) => 1 / Math.cosh(clamp(x, -20, 20)) ** 2;

/** How tightly waves keep to the wind's way, for their speed next to the peak's: Donelan and Banner (1985, 1990). */
function tight(r: number) {
  if (r < 0.95) return 2.61 * Math.max(r, 0.56) ** 1.3;
  if (r < 1.6) return 2.28 * r ** -1.3;
  return 10 ** (-0.4 + 0.8393 * Math.exp(-0.567 * Math.log(r * r)));
}

export function spectrum(sea: WindSea): Spectrum {
  const w0 = (2 * Math.PI) / Math.max(sea.t, 0.45),
    long = (2 * Math.PI * G) / (w0 * w0),
    split = (2 * Math.PI * 7) / long;
  let seed = 9173;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // JONSWAP's shape, with the tail that waves of a young sea are measured to have
  const S = (w: number) =>
    w ** -4 *
    w0 ** -1 *
    Math.exp(-1.25 * (w0 / w) ** 4) *
    3.3 **
      Math.exp(-((w - w0) ** 2) / (2 * ((w < w0 ? 0.07 : 0.09) * w0) ** 2));
  const tile = (length: number, from: number, to: number) => {
    const dk = (2 * Math.PI) / length,
      own = new Float32Array(N * N * 2);
    let energy = 0,
      slope = 0;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const kx = (i < N / 2 ? i : i - N) * dk,
          ky = (j < N / 2 ? j : j - N) * dk,
          k = Math.hypot(kx, ky),
          a = Math.sqrt(-Math.log(1 - random() * 0.9999)),
          ph = 2 * Math.PI * random();
        if (!k || k < from || k >= to || i === N / 2 || j === N / 2) continue;
        const w = omega(k, sea.depth),
          speed = (omega(k * 1.01, sea.depth) - w) / (k * 0.01),
          b = tight(w / w0),
          turn = Math.atan2(
            Math.sin(Math.atan2(kx, ky) - sea.to),
            Math.cos(Math.atan2(kx, ky) - sea.to),
          ),
          e = ((S(w) * speed) / k) * (b / 2) * sech2(b * turn) * dk * dk,
          size = Math.sqrt(2 * e) * a,
          at = (j * N + i) * 2;
        own[at] = size * Math.cos(ph);
        own[at + 1] = size * Math.sin(ph);
        energy += (size * size) / 2;
        slope += (size * k) ** 2 / 2;
      }
    return { length, own, energy, slope };
  };
  const LA = clamp(12 * long, 6, 150),
    LB = LA / 5.3,
    a = tile(LA, 0, split),
    b = tile(LB, split, Infinity),
    calm = clamp(sea.wind / 1.5, 0, 1),
    // the ripples have the slopes that Cox and Munk (1954) measured, less on short water
    scale = (sea.h * calm) / 4 / Math.sqrt(a.energy + b.energy),
    want = (0.003 + 0.00512 * sea.wind) * 1.0 * calm * calm,
    left = Math.max(want - a.slope * scale * scale, want * 0.5),
    fine =
      scale *
      clamp(Math.sqrt(left / Math.max(b.slope * scale * scale, 1e-9)), 0.3, 4);
  const both = (t: typeof a, by: number): Tile => {
    const waves = new Float32Array(N * N * 4);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const me = (j * N + i) * 2,
          other = (((N - j) % N) * N + ((N - i) % N)) * 2;
        waves.set(
          [
            t.own[me] * by,
            t.own[me + 1] * by,
            t.own[other] * by,
            t.own[other + 1] * by,
          ],
          me * 2,
        );
      }
    return { length: t.length, waves };
  };
  return {
    A: both(a, scale),
    B: both(b, fine),
    h: 4 * Math.sqrt(a.energy * scale * scale + b.energy * fine * fine),
    mss: a.slope * scale * scale + b.slope * fine * fine,
    depth: sea.depth,
  };
}

// Where every wave has got to. Eight real fields travel as four complex ones:
// height and the two shifts, the two slopes, and how the shifts change from place to place.
const NOW_F = /* glsl */ `
precision highp float; precision highp sampler2D; uniform sampler2D uStart; uniform float uL, uT, uDeep;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
vec2 by(vec2 a, vec2 b){ return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 im(vec2 a){ return vec2(-a.y, a.x); }
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); vec2 n = vec2(c); n -= step(${(N / 2).toFixed(1)}, n) * ${N.toFixed(1)};
  vec2 k = n * 6.2831853 / uL; float l = max(length(k), 1e-4), w = sqrt(9.81 * l * tanh(min(l * uDeep, 10.0)) + 7.4e-5 * l * l * l);
  vec4 s = texelFetch(uStart, c, 0); float q = mod(w * uT, 6.2831853); vec2 e = vec2(cos(q), -sin(q));
  vec2 H = 0.5 * (by(s.xy, e) + vec2(1.0, -1.0) * by(s.zw, e));
  vec2 dx = im(H) * k.x / l, dy = im(H) * k.y / l, sx = im(H) * k.x, sy = im(H) * k.y;
  o0 = vec4(H + im(dx), dy + im(sx));
  o1 = vec4(sy - im(H) * k.x * k.x / l, -H * k.y * k.y / l - im(H) * k.x * k.y / l);
}`;
const FFT_F = /* glsl */ `
precision highp float; precision highp sampler2D; uniform sampler2D uP0, uP1; uniform float uSpan; uniform bool uAcross;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); int n = uAcross ? c.x : c.y, span = int(uSpan), half_ = span / 2, e = (n / span) * half_ + n % half_, d = e + ${N / 2};
  ivec2 a = uAcross ? ivec2(e, c.y) : ivec2(c.x, e), b = uAcross ? ivec2(d, c.y) : ivec2(c.x, d);
  float q = 6.2831853 * float(n % span) / uSpan; vec2 w = vec2(cos(q), sin(q));
  vec4 r = texelFetch(uP0, b, 0), s = texelFetch(uP1, b, 0);
  o0 = texelFetch(uP0, a, 0) + vec4(w.x * r.x - w.y * r.y, w.x * r.y + w.y * r.x, w.x * r.z - w.y * r.w, w.x * r.w + w.y * r.z);
  o1 = texelFetch(uP1, a, 0) + vec4(w.x * s.x - w.y * s.y, w.x * s.y + w.y * s.x, w.x * s.z - w.y * s.w, w.x * s.w + w.y * s.z);
}`;
// The surface as it is over each place, once the water has shifted: height, slope, and how far the crest has folded.
const OVER_F = /* glsl */ `
precision highp float; precision highp sampler2D; in vec2 vUv; uniform sampler2D uP0, uP1; uniform float uL; out vec4 o;
void main(){
  vec2 q = vUv; for (int i = 0; i < 7; i++) q = mix(q, vUv - texture(uP0, q).yz * 1.25 / uL, 0.7);
  vec4 a = texture(uP0, q), b = texture(uP1, q);
  float xx = 1.0 + 1.25 * b.y, yy = 1.0 + 1.25 * b.z, xy = 1.25 * b.w, fold = xx * yy - xy * xy, d = max(fold, 0.30);
  o = vec4(a.x, (yy * a.w - xy * b.x) / d, (xx * b.x - xy * a.w) / d, 1.0 - fold);
}`;

/** The two tiles, drawn again for each picture. */
export function ocean(renderer: THREE.WebGLRenderer) {
  const tile = () => {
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
  const start = () => {
    const t = new THREE.DataTexture(
      new Float32Array(N * N * 4),
      N,
      N,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    t.needsUpdate = true;
    return t;
  };
  const sides = [0, 1].map(() => ({ target: tile(), start: start() })),
    work = [0, 1].map(
      () =>
        new THREE.WebGLRenderTarget(N, N, {
          count: 2,
          type: THREE.HalfFloatType,
          depthBuffer: false,
          wrapS: THREE.RepeatWrapping,
          wrapT: THREE.RepeatWrapping,
        }),
    );
  const U = {
    uStart: { value: null as THREE.Texture | null },
    uP0: { value: null as THREE.Texture | null },
    uP1: { value: null as THREE.Texture | null },
    uL: { value: 1 },
    uT: { value: 0 },
    uDeep: { value: 1 },
    uSpan: { value: 2 },
    uAcross: { value: true },
  };
  const [now, fft, over] = [NOW_F, FFT_F, OVER_F].map(
    (fragmentShader) =>
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: QUAD_V,
        fragmentShader,
        uniforms: U,
        depthTest: false,
        depthWrite: false,
      }),
  );
  let sea: Spectrum | null = null;
  return {
    A: sides[0].target.texture,
    B: sides[1].target.texture,
    set(next: Spectrum) {
      sea = next;
      [next.A, next.B].forEach((t, i) => {
        (sides[i].start.image.data as Float32Array).set(t.waves);
        sides[i].start.needsUpdate = true;
      });
    },
    draw(time: number, pass: Pass) {
      if (!sea) return;
      U.uT.value = time;
      U.uDeep.value = sea.depth;
      [sea.A, sea.B].forEach((t, i) => {
        let at = 0;
        const read = () => {
          [U.uP0.value, U.uP1.value] = work[at].textures;
        };
        U.uL.value = t.length;
        U.uStart.value = sides[i].start;
        [U.uP0.value, U.uP1.value] = [null, null];
        pass(now, work[at]);
        for (const across of [true, false])
          for (let span = 2; span <= N; span *= 2) {
            read();
            U.uAcross.value = across;
            U.uSpan.value = span;
            at ^= 1;
            pass(fft, work[at]);
          }
        read();
        pass(over, sides[i].target);
      });
    },
    dispose() {
      for (const s of sides) {
        s.target.dispose();
        s.start.dispose();
      }
      for (const t of [...work, now, fft, over]) t.dispose();
    },
  };
}
