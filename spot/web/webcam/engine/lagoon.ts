/**
 * A lagoon seen from its shore: a photo of the place, with the water drawn from
 * the wind. No swell reaches it, so the waves are the wind's own, as high as the
 * open water upwind lets them grow.
 */
import * as THREE from "three";
import type { Conditions } from "../conditions";
import back from "../scenes/malahide-north/back.jpg";
import dull from "../scenes/malahide-north/dull.jpg";
import far from "../scenes/malahide-north/water.webp";
import front from "../scenes/malahide-north/front.webp";
import {
  QUAD_V,
  clamp,
  clock,
  crop,
  mix,
  noise,
  passes,
  rad,
  sunAt,
  tiles,
  waves,
  type Ripples,
  type Scene,
  type SceneOptions,
} from "./sea";

// Everything that never changes for a place.
const SPOT = {
  name: "Malahide Estuary",
  lat: 53.46953,
  lon: -6.17258,
  yaw: 166.5, // where the photo looks, degrees from true north
  photo: {
    w: 2000,
    h: 1500,
    focal: 1500,
    horizon: 688.6,
    back: 728,
    front: 1100,
    wind: 242, // the bearing the wind came from
  },
  frame: { x: 1168, x0: 345, x1: 1996, y0: 400, y1: 1328 }, // the part of the photo that the webcam shows
  eye: 3.2, // metres above the water when the photo was taken
  // metres of open water upwind of the middle of the view, every 10 degrees
  fetch: [
    405, 425, 445, 455, 485, 540, 615, 880, 1015, 1000, 1015, 1065, 1155, 1305,
    1530, 1745, 1325, 1130, 1100, 1090, 1140, 1140, 1085, 1130, 1350, 1500,
    1880, 1070, 570, 510, 485, 465, 440, 420, 400, 405,
  ],
  near: [
    95, 95, 105, 115, 135, 175, 235, 300, 395, 680, 1090, 1145, 1240, 1405,
    1670, 2060, 1670, 1455, 1475, 1395, 1395, 1295, 1310, 1480, 1585, 460, 355,
    275, 205, 160, 130, 110, 100, 90, 90, 95,
  ],
  depth: 1.5,
};
const around = (t: readonly number[], d: number) => {
  const q = (((d % 360) + 360) % 360) / 10,
    i = q | 0,
    f = q - i;
  return t[i % 36] * (1 - f) + t[(i + 1) % 36] * f;
};

const HEAD = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
uniform float uNear, uPace, uLike, uReal; uniform sampler2D uA, uB, uBack, uBack2, uFar, uNoise;
uniform vec3 uEye, uSun, uSunCol, uTint; uniform vec4 uTile; uniform vec2 uWind; uniform vec4 uPh; uniform float uTime, uGrey, uU, uGust, uMss, uHs, uHaze, uLight, uSat;
vec3 lin(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }
float n2(vec2 p){ return texture(uNoise, p).r; }
vec3 back(vec2 t, float lod){                    // t: right and up from the horizon, as tangents
  vec2 u = vec2(0.5 + t.x * uPh.x, (uPh.y - t.y * uPh.z) / uPh.w);
  u.x += 0.010 * sin(uTime * 0.003) * smoothstep(0.03, 0.2, t.y);
  u.x = 1.0 - abs(1.0 - mod(u.x, 2.0)); u.y = clamp(u.y, 0.004, 0.996);
  vec3 a = uGrey < 0.996 ? lin(textureLod(uBack, u, lod).rgb) : vec3(0.0), b = uGrey > 0.004 ? lin(textureLod(uBack2, u, lod).rgb) : vec3(0.0);
  return mix(a, b, uGrey);
}
vec3 grade(vec3 c){ float y = dot(c, vec3(0.3, 0.59, 0.11)); return mix(vec3(y), c, uSat) * uTint; }
float gusts(vec2 p){ return 0.5 + n2((p - uWind * uU * uTime) * vec2(0.0031, 0.0043)) * 0.62 + 0.38 * n2((p - uWind * uU * uTime) * 0.013); }   // cat's paws, crossing the water as fast as the wind
mat2 R2 = mat2(0.970, 0.242, -0.242, 0.970);
`;
const WATER_V = /* glsl */ `
uniform vec2 uFan; uniform vec2 uReach; out vec2 vP; out float vD; out float vH;
void main(){
  float r = uReach.x * pow(uReach.y / uReach.x, position.x), a = mix(-uFan.x, uFan.x, position.y);
  vec2 p = r * vec2(sin(a), cos(a)); float lod = log2(max(1.0, r * 0.012 / uTile.x * 512.0));
  float gu = gusts(p), h = (textureLod(uA, p / uTile.x, lod).r * 0.74 + textureLod(uA, (R2 * p) / (uTile.x * 1.37) + 0.31, lod).r * 0.74 * 1.17) * mix(0.75, 1.2, clamp(gu - 0.5, 0.0, 1.0)) * mix(uNear, 1.0, clamp(r / 350.0, 0.0, 1.0));   // waves are still small near a shore the wind blows off
  vP = p; vD = r; vH = h; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, h, -p.y, 1.0);
}`;
const WATER_F = /* glsl */ `
in vec2 vP; in float vD; in float vH; out vec4 o;
void main(){
  vec2 p = vP; vec3 V = normalize(vec3(-p.x, uEye.y, -p.y)); float gu = gusts(p), am = mix(0.72, 1.22, clamp(gu - 0.5, 0.0, 1.0)) * mix(uNear, 1.0, clamp(vD / 350.0, 0.0, 1.0));
  vec4 a = texture(uA, p / uTile.x), b = texture(uA, (R2 * p) / (uTile.x * 1.37) + 0.31);
  vec2 q = p + (a.yz + transpose(R2) * b.yz) * 0.16;           // ripples ride on the bigger waves and bunch up on their fronts
  vec4 c = texture(uB, q / uTile.y), d = texture(uB, (R2 * q) / (uTile.y * 1.29) + 0.17);
  float rip = 0.40 + 1.0 * n2(p * 0.19 - uWind * uTime * 0.05) + 0.5 * clamp(vH / max(uHs, 0.05), -0.5, 0.8);
  vec2 s = (a.yz * 0.66 + (transpose(R2) * b.yz) * 0.66 * 0.85 + (c.yz * 0.72 + (transpose(R2) * d.yz) * 0.72 * 0.9) * rip) * am;
  // the finest ripples, pushed along by the wind, thickest where a gust is
  vec2 w = q - uWind * uTime * 0.12;
  vec2 e = texture(uB, (R2 * w) / (uTile.y * 0.37) + 0.4).yz * 0.5 + texture(uB, w / (uTile.y * 0.15) + 0.7).yz * 0.42;
  s += e * rip * clamp(gu, 0.6, 1.4) * smoothstep(1.0, 6.0, uU) * (1.0 - smoothstep(20.0, 90.0, vD));
  s *= mix(0.5, 0.13, uLike) * mix(1.0, 0.58, smoothstep(25.0, 160.0, vD));     // the photo's water brings most of the waves' light and shade
  // what the distance blurs away is still there as roughness
  float far = smoothstep(18.0, 150.0, vD), sig = sqrt(uMss) * am;
  vec2 toEye = normalize(V.xz);                       // faces that lean to the eye fill most of a low view
  s -= toEye * sig * mix(0.10, 0.62, far);
  vec3 N = normalize(vec3(-s.x, 1.0, -s.y)); float nv = dot(N, V);
  if (nv < 0.04) { N = normalize(N + V * (0.05 - nv)); nv = 0.05; }
  float sg = sig * mix(0.45, 0.62, far), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * sg)) / (1.0 + 22.7 * pow(sg, 1.5));   // on rough water: Bruneton and others (2010)
  vec3 R = reflect(-V, N); float up = max(R.y, 0.0) + 0.004, hz = max(length(R.xz), 0.15);
  float fwd = max(R.z, 0.25); vec2 t = vec2(clamp(R.x / fwd, -1.3, 1.3), 0.05 + 0.35 * sg + up / hz);
  vec3 sky = back(vec2(t.x, min(t.y, 0.44)), mix(3.4, 5.4, far));
  sky *= mix(vec3(1.0), mix(vec3(0.62, 0.72, 0.86), vec3(0.85), uGrey), smoothstep(0.30, 1.3, t.y));      // above the picture the sky goes on, deeper
  sky *= mix(vec3(0.92, 1.03, 1.05), vec3(1.38, 1.40, 1.42), uGrey);
  float lit = 0.5 + 0.5 * clamp(dot(N, normalize(uSun + vec3(0.0, 0.5, 0.0))), 0.0, 1.0);
  vec3 body = mix(vec3(0.040, 0.050, 0.036), vec3(0.120, 0.122, 0.072), clamp(0.5 + vH / max(uHs, 0.05), 0.0, 1.0)) * uLight * lit;
  vec3 col = mix(body, sky, F);
  // the sun, broken up on every ripple
  vec3 Hf = normalize(V + uSun); float al = 0.010 + uMss * mix(0.25, 0.9, far), nh = max(dot(N, Hf), 0.0), t2 = (1.0 - nh * nh) / max(nh * nh, 0.01);
  col += uSunCol * min(exp(-t2 / al) / (al * 12.6) * 0.07 / max(nv, 0.08), 3.0) * (1.0 - uGrey);
  float az = dot(normalize(vec2(p.x, -p.y)), normalize(uSun.xz));                    // glare spreads wide under a low sun
  col += uSunCol * 0.10 * smoothstep(0.70, 1.0, az) * (0.35 + 1.3 * F) * (1.0 - uGrey) * mix(0.7, 1.0, far);
  // the photo's own water: a piece of it goes along with the waves for a moment, then gives way to the next
  float still = clamp(uU / 7.5, 0.0, 1.45); vec3 real = vec3(0.0);
  float turn = smoothstep(0.40, 0.60, 1.0 - abs(2.0 * fract(uTime / 1.9) - 1.0) + 0.9 * (n2(p * 0.11) - 0.5));      // patch by patch, so that it is seldom two at once
  for (int k = 0; k < 2; k++) {
    float q = uTime / 1.9 + float(k) * 0.5, n = floor(q), f = q - n; vec2 P = p - uWind * (f - 0.5) * 1.9 * uPace - s * 0.2; float r = length(P);
    vec2 u = vec2(P.x / max(P.y, 1.0) * 1500.0 / 1400.0 + fract(n * 0.754 + float(k) * 0.37), (uEye.y / r * 1500.0 - 2.0) / 436.0); u.y = 1.0 - abs(1.0 - u.y);
    vec3 fine = texture(uFar, u).rgb, wide = texture(uFar, u, 4.0).rgb; float w = k == 0 ? turn : 1.0 - turn;
    real += w / sqrt(w * w + (1.0 - w) * (1.0 - w)) * (fine - wide + (wide - 0.463) * uLike);           // its longer waves only where the wind blows as it did then
  }
  real = mix(vec3(dot(real, vec3(0.299, 0.587, 0.114))), real, 0.65 * (1.0 - uGrey)) * mix(1.0, 0.55, uGrey);     // a flat light has less light and shade
  col *= exp(real * 1.7 * uReal * still * mix(1.75, 2.4, smoothstep(45.0, 12.0, vD)));
  col = mix(col, back(vec2(p.x / max(p.y, 1.0), 0.012), 4.0), 1.0 - exp(-vD * mix(0.00006, 0.0011, uHaze * uHaze)));
  o = vec4(grade(col), 1.0);
}`;
// White horses: small upright crests, because one lying flat would be thinner than a line of the picture.
// How much of the water is white for a wind: Monahan and O'Muircheartaigh (1980).
const CAPS_V = /* glsl */ `
in vec4 aCap; uniform float uFanA, uPix, uCapN; out vec2 vQ; out vec4 vL; out float vD;
float h1(float n){ return fract(sin(n * 91.345 + 47.853) * 47453.5453); }
void main(){
  float life = 0.9 + 1.5 * aCap.z, t = uTime / life + aCap.w, n = floor(t), a = t - n;
  float s1 = h1(aCap.x * 713.0 + n * 1.37), s2 = h1(aCap.y * 397.0 + n * 2.11), s3 = h1(aCap.z * 531.0 + n * 0.73), s4 = h1(aCap.w * 211.0 + n * 3.1);
  float R0 = 14.0, R1 = 1300.0, r = R0 * pow(R1 / R0, s1), an = (s2 * 2.0 - 1.0) * uFanA;
  vec2 p = r * vec2(sin(an), cos(an)) + uWind * a * life * 1.6;
  float U = mix(uU, uGust, 0.6) * mix(0.82, 1.2, gusts(p) - 0.5);
  float size = (0.16 + 0.5 * s3 * s3 * s3) * clamp(uHs / 0.16, 0.55, 3.0), each = size * size * 1.3 / (1.0 + 1.6 * smoothstep(13.0, 20.0, U));
  float share = clamp(3.84e-6 * pow(max(U, 0.01), 3.41), 0.0, 0.09) * mix(0.14, 2.6, smoothstep(9.5, 19.0, U)) * mix(uNear * uNear, 1.0, clamp(r / 350.0, 0.0, 1.0));            // short water breaks less of itself
  float dens = uCapN / (2.0 * uFanA * r * r * log(R1 / R0));
  float on = step(s4, share / each / dens), grow = smoothstep(0.0, 0.2, a) * smoothstep(1.0, 0.4, a), px = r * uPix;
  float hgt = size * 0.24 * grow, wide = size * (0.9 + 0.7 * a), show = min(1.0, hgt / (0.8 * px)) * min(1.0, wide / (0.7 * px));
  hgt = max(hgt, 0.8 * px); wide = max(wide, 0.7 * px);
  float y = textureLod(uA, p / uTile.x, 3.0).r * 0.74 + 0.02; vec2 side = vec2(cos(an), -sin(an));
  vec3 W = vec3(p.x, y, -p.y) + vec3(side.x, 0.0, -side.y) * position.x * wide + vec3(0.0, (position.y - 0.3) * hgt, 0.0);
  vQ = position.xy; vL = vec4(show * on * grow * smoothstep(-0.25, 0.15, (y - 0.02) / max(uHs, 0.05)), s3, a, s1); vD = r;
  gl_Position = on * grow > 0.02 ? projectionMatrix * viewMatrix * vec4(W, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const CAPS_F = /* glsl */ `
in vec2 vQ; in vec4 vL; in float vD; out vec4 o;
void main(){
  float m = n2(vec2(vQ.x * 0.21 + vL.w * 9.0, vQ.y * 0.10 + vL.y * 5.0 + uTime * 0.05)), n = n2(vec2(vQ.x * 0.16 + vL.y * 7.0, vL.w * 3.0));
  float a = smoothstep(0.0, 0.35, (1.0 - vQ.x * vQ.x) * (0.05 + 1.5 * n) - vQ.y) * smoothstep(1.0, 0.3, abs(vQ.x) + 0.8 * (m - 0.5)) * smoothstep(0.42, 0.64, m + 0.06 - 0.22 * vL.z * vL.z + 0.10 * vQ.y);
  vec3 c = mix(vec3(0.42, 0.43, 0.42), vec3(0.86, 0.82, 0.74), m) * mix(uLight, 1.45 * uLight, uGrey);
  c = mix(c, back(vec2(0.0, 0.012), 5.0), 1.0 - exp(-vD * mix(0.00006, 0.0011, uHaze * uHaze)));
  o = vec4(grade(c), a * vL.x * 0.75);
}`;
const BACK_V = `uniform vec4 uCrop; out vec2 vT; void main(){ vec2 q = position.xy * 0.5 + 0.5; vT = vec2(mix(uCrop.x, uCrop.y, q.x), mix(uCrop.z, uCrop.w, q.y)); gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const BACK_F = `in vec2 vT; out vec4 o; void main(){ o = vec4(grade(back(vT, 0.0)), 1.0); }`;
const LAND_F = /* glsl */ `in vec2 vT; out vec4 o; uniform float uShore; void main(){ if (vT.y < uShore) discard; o = vec4(grade(back(vT, 0.0)), 1.0); }`;
const FRONT_F = /* glsl */ `
in vec2 vT; uniform sampler2D uFront; uniform vec2 uFr; out vec4 o;
void main(){
  vec2 u = vec2(0.5 + vT.x * uPh.x, ((uPh.y - vT.y * uPh.z) - uFr.x) / uFr.y); if (u.y < 0.0) discard;
  vec4 c = texture(uFront, u); vec3 l = lin(c.rgb);
  float y = dot(l, vec3(0.3, 0.59, 0.11)); vec3 dull = mix(vec3(y), l, 0.45) ; dull = pow(dull, vec3(0.72)) * 0.36 * vec3(0.96, 1.0, 1.05);   // no sun: no hard shadows
  o = vec4(grade(mix(l, dull, uGrey)), c.a);
}`;
const POST_F = /* glsl */ `
precision highp float; in vec2 vUv; uniform sampler2D uPic; uniform vec2 uPx; uniform float uT, uGain, uNight, uRainy; out vec4 o;
float h1(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 pic(vec2 u){ return pow(clamp(texture(uPic, u).rgb * uGain, 0.0, 1.0), vec3(1.0 / 2.2)); }
void main(){
  vec2 u = vUv, px = uPx; vec3 a = pic(u);
  vec3 s = (pic(u + vec2(px.x, 0)) + pic(u - vec2(px.x, 0)) + pic(u + vec2(0, px.y)) + pic(u - vec2(0, px.y))) * 0.25;
  vec3 r = a + dot(a - s, vec3(0.299, 0.587, 0.114)) * 0.45;
  r += (h1(vUv * 913.0 + fract(uT) * 7.0) - 0.5) * mix(0.004, 0.06, uNight);
  if (uRainy > 0.02) { vec2 q = vUv * vec2(640.0, 9.0) + vec2(vUv.y * 9.0, uT * 23.0); r += step(1.0 - 0.035 * uRainy, h1(floor(q))) * 0.035 * (1.0 - abs(fract(q.x) - 0.5) * 2.0); }
  o = vec4(r, 1.0);
}`;

export async function lagoon({
  canvas,
  still,
  onReady,
}: SceneOptions): Promise<Scene> {
  const ph = SPOT.photo,
    loader = new THREE.TextureLoader();
  const [photo, clouds, rocks, distance] = await Promise.all(
    [back, dull, front, far].map((url) => loader.loadAsync(url)),
  );
  for (const t of [photo, clouds, rocks, distance]) {
    t.flipY = false;
    t.needsUpdate = true;
  }
  distance.wrapS = THREE.RepeatWrapping;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "low-power",
  });
  renderer.autoClear = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const water = tiles(renderer),
    pass = passes(renderer),
    val = <T>(value: T) => ({ value });
  const U = {
    uA: val(water.A),
    uB: val(water.B),
    uBack: val(photo),
    uBack2: val(clouds),
    uFar: val(distance),
    uNoise: val(noise()),
    uEye: val(new THREE.Vector3(0, SPOT.eye, 0)),
    uSun: val(new THREE.Vector3(0, 1, 0)),
    uSunCol: val(new THREE.Color(1, 1, 1)),
    uTint: val(new THREE.Vector3(1, 1, 1)),
    uTile: val(new THREE.Vector4(24, 5, 0, 0)),
    uWind: val(new THREE.Vector2(1, 0)),
    uPh: val(new THREE.Vector4(ph.focal / ph.w, ph.horizon, ph.focal, ph.back)),
    uTime: val(0),
    uGrey: val(0),
    uU: val(7),
    uGust: val(9),
    uMss: val(0.02),
    uHs: val(0.15),
    uHaze: val(0.2),
    uLight: val(1),
    uSat: val(1),
    uFan: val(new THREE.Vector2(0.75, 0)),
    uReach: val(new THREE.Vector2(5, 1400)),
    uCrop: val(new THREE.Vector4()),
    uNear: val(1),
    uPace: val(2),
    uLike: val(1),
    uReal: val(1),
    uFanA: val(0.72),
    uPix: val(0.001),
    uCapN: val(24000),
    uFront: val(rocks),
    uFr: val(new THREE.Vector2(ph.front, ph.h - ph.front)),
    uShore: val(-3.4 / ph.focal),
  };
  const mat = (v: string, f: string, o: THREE.ShaderMaterialParameters = {}) =>
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: HEAD + v,
      fragmentShader: HEAD + f,
      uniforms: U,
      ...o,
    });
  const scene = new THREE.Scene(),
    add = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => {
      const q = new THREE.Mesh(g, m);
      q.frustumCulled = false;
      q.renderOrder = n;
      scene.add(q);
    },
    quad = new THREE.PlaneGeometry(2, 2),
    flat = { depthTest: false, depthWrite: false };
  add(quad, mat(BACK_V, BACK_F, flat), 0);
  {
    const R = 420,
      S = 300,
      v: number[] = [],
      ix: number[] = [],
      g = new THREE.BufferGeometry();
    for (let r = 0; r <= R; r++)
      for (let s = 0; s <= S; s++) v.push(r / R, s / S, 0);
    for (let r = 0; r < R; r++)
      for (let s = 0; s < S; s++) {
        const a = r * (S + 1) + s,
          b = a + S + 1;
        ix.push(a, a + 1, b, a + 1, b + 1, b);
      }
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    g.setIndex(ix);
    add(g, mat(WATER_V, WATER_F, { side: THREE.DoubleSide }), 1);
  }
  {
    const n = U.uCapN.value,
      g = new THREE.InstancedBufferGeometry(),
      s = new Float32Array(n * 4);
    let seed = 5;
    for (let i = 0; i < s.length; i++)
      s[i] = (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0],
        3,
      ),
    );
    g.setIndex([0, 1, 2, 1, 3, 2]);
    g.setAttribute("aCap", new THREE.InstancedBufferAttribute(s, 4));
    g.instanceCount = n;
    add(
      g,
      mat(CAPS_V, CAPS_F, {
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
      }),
      2,
    );
  }
  add(quad, mat(BACK_V, LAND_F, flat), 3);
  add(quad, mat(BACK_V, FRONT_F, { ...flat, transparent: true }), 4);

  const cam = new THREE.PerspectiveCamera();
  const P = {
      uPic: val<THREE.Texture | null>(null),
      uPx: val(new THREE.Vector2()),
      uT: val(0),
      uGain: val(1),
      uNight: val(0),
      uRainy: val(0),
    },
    post = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: QUAD_V,
      fragmentShader: POST_F,
      uniforms: P,
      depthTest: false,
      depthWrite: false,
    });
  let pic: THREE.WebGLRenderTarget | null = null,
    sea: Ripples,
    ready = false,
    T = 40,
    first = true;
  function size(H: number) {
    const w = canvas.clientWidth || 640,
      h = canvas.clientHeight || 360,
      W = Math.round((H * w) / h);
    if (pic?.width === W && pic.height === H) return false;
    pic?.dispose();
    pic = new THREE.WebGLRenderTarget(W, H, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    renderer.setSize(W, H, false);
    P.uPic.value = pic.texture;
    P.uPx.value.set(1 / W, 1 / H);
    const f = crop(SPOT.frame, w / h),
      c = U.uCrop.value.set(
        (f.x0 - ph.w / 2) / ph.focal,
        (f.x1 - ph.w / 2) / ph.focal,
        (ph.horizon - f.y1) / ph.focal,
        (ph.horizon - f.y0) / ph.focal,
      );
    // the photo's own lens, shifted, so that the water lines up everywhere
    cam.projectionMatrix.makePerspective(c.x, c.y, c.w, c.z, 1, 6000);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    U.uPix.value = (c.w - c.z) / H;
    return true;
  }
  function set(c: Conditions) {
    ready = true;
    const F = around(SPOT.fetch, c.from),
      blow = mix(c.wind, c.gust, 0.25);
    sea = waves(blow, F, rad(c.from + 180 - SPOT.yaw), SPOT.depth);
    U.uNear.value = clamp(Math.sqrt(around(SPOT.near, c.from) / F), 0.3, 1);
    const to = rad(c.from + 180 - SPOT.yaw);
    U.uWind.value.set(Math.sin(to), Math.cos(to));
    U.uPace.value = (9.81 * sea.t) / 2 / Math.PI;
    U.uLike.value = clamp(
      (Math.cos(rad(c.from - SPOT.photo.wind)) - 0.3) / 0.5,
      0,
      1,
    );
    U.uTile.value.set(sea.LA, sea.LB, 0, 0);
    U.uMss.value = sea.mss;
    U.uHs.value = sea.h;
    U.uU.value = c.wind;
    U.uGust.value = c.gust;
    U.uEye.value.y = SPOT.eye - c.rise;
    const s = sunAt(c.time, SPOT.lat, SPOT.lon),
      el = s.el,
      az = rad(s.az - SPOT.yaw),
      day = clamp((el + 6) / 8, 0, 1),
      low = clamp(1 - el / 9, 0, 1),
      k = clamp((c.cloud - 0.72) / 0.2, 0, 1),
      grey = k * k * (3 - 2 * k),
      d = (0.006 + 0.994 * day ** 1.3) * (1 + 0.3 * grey);
    U.uSun.value.set(
      Math.sin(az) * Math.cos(rad(el)),
      Math.sin(rad(el)),
      -Math.cos(az) * Math.cos(rad(el)),
    );
    U.uSunCol.value
      .setRGB(1, 0.86, 0.64)
      .multiplyScalar(
        clamp((el + 0.5) / 4, 0, 1) * clamp(1.25 - c.cloud, 0, 1),
      );
    U.uGrey.value = grey;
    U.uTint.value.set(
      (1 + 0.04 * low) * d,
      (1 - 0.05 * low) * d,
      (1 - 0.14 * low * (1 - grey)) * d,
    );
    U.uSat.value =
      1 - 0.35 * (1 - day) - 0.12 * clamp((c.cloud - 0.35) * 2, 0, 1);
    U.uLight.value = 1 - 0.3 * grey;
    U.uHaze.value =
      clamp(1 - (c.vis - 1000) / 23000, 0.05, 1) * 0.7 +
      0.3 * clamp(c.rain / 2.5, 0, 1);
    P.uRainy.value = clamp(c.rain / 2.5, 0, 1);
    P.uNight.value = clamp(1 - day * 3.2, 0, 1);
    P.uGain.value = 1 + 5 * clamp(1 - day * 2.5, 0, 1);
    frames.draw();
  }
  function step(dt: number) {
    T += dt;
    U.uTime.value = T;
    P.uT.value = T;
    water.draw(sea, T, pass);
    cam.position.set(0, U.uEye.value.y, 0);
    cam.updateMatrixWorld();
    renderer.setRenderTarget(pic);
    renderer.clear();
    renderer.render(scene, cam);
    pass(post, null);
    if (first) {
      first = false;
      onReady();
    }
  }
  const frames = clock({
    canvas,
    still,
    every: 40,
    ready: () => ready,
    size,
    step,
  });
  return {
    set,
    rest: frames.rest,
    stop() {
      frames.stop();
      water.dispose();
      pic?.dispose();
      for (const t of [photo, clouds, rocks, distance]) t.dispose();
      renderer.dispose();
    },
  };
}
