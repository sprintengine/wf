/**
 * Water seen from its shore, where the wind raises the waves: a photo of the
 * place (../scenes/), with the water drawn from the wind. No swell is drawn, so
 * the waves are the wind's own, as high as the open water upwind lets them grow.
 */
import * as THREE from "three";
import type { Conditions } from "../conditions";
import far from "./far.png";
import {
  GLINTS,
  LOW_SUN,
  SUN,
  clamp,
  clock,
  crop,
  lowSun,
  mix,
  noise,
  painter,
  passes,
  rad,
  sunAt,
  windSea,
  type Frame,
  type Scene,
  type SceneOptions,
} from "./sea";
import { webcam } from "./camera";
import { ocean, spectrum } from "./ocean";
import { reaches } from "./shelter";

/** A place seen from its shore: everything that never changes there. */
export interface Place {
  lat: number;
  lon: number;
  /** Where the photo looks, degrees from true north. */
  yaw: number;
  /** What is behind the water, by a clear and by a grey sky, and what stands in front of it. */
  back: string;
  dull: string;
  front: string;
  /** In pixels: the lens, the row of the horizon, and where `back` ends and `front` begins. */
  photo: {
    w: number;
    h: number;
    focal: number;
    horizon: number;
    back: number;
    front: number;
  };
  /** The part of the photo that the webcam shows. */
  frame: Frame;
  /** Metres above the water when the photo was taken. */
  eye: number;
  /** Metres of open water upwind of the middle of the view, every 10 degrees. */
  fetch: readonly number[];
  /** And of the water nearest the camera. */
  near: readonly number[];
  /** How tall the trees and the high ground stand behind that shore upwind, metres, every 10 degrees. */
  tall: readonly number[];
  depth: number;
  /** The colour of the open sea here, blue to green; without it the water is brown with an estuary's silt. */
  sea?: readonly [r: number, g: number, b: number];
  /** How near and how far the water is drawn, metres. */
  reach: readonly [near: number, far: number];
  /** How many pixels below the horizon the far shore meets the water. */
  shore: number;
}
const around = (t: readonly number[], d: number) => {
  const q = (((d % 360) + 360) % 360) / 10,
    i = q | 0,
    f = q - i;
  return t[i % 36] * (1 - f) + t[(i + 1) % 36] * f;
};

const smooth = (v: number, a: number, b: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const HEAD = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
uniform float uNear, uClear; uniform vec3 uSea; uniform sampler2D uA, uB, uBack, uBack2, uFar, uNoise;
uniform vec3 uEye, uSun, uSunCol, uTint; uniform vec4 uTile; uniform vec2 uWind; uniform vec4 uPh; uniform float uTime, uGrey, uU, uGust, uMss, uHs, uHaze, uLight, uSat;
vec3 lin(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }
float n2(vec2 p){ return texture(uNoise, p).r; }
${GLINTS}
${LOW_SUN}
${SUN}
vec3 back(vec2 t, float lod){                    // t: right and up from the horizon, as tangents
  vec2 u = vec2(0.5 + t.x * uPh.x, (uPh.y - t.y * uPh.z) / uPh.w);
  u.x += 0.010 * sin(uTime * 0.003) * smoothstep(0.03, 0.2, t.y);
  u.x = 1.0 - abs(1.0 - mod(u.x, 2.0)); u.y = clamp(u.y, 0.004, 0.996);
  vec3 a = uGrey < 0.996 ? lin(textureLod(uBack, u, lod).rgb) : vec3(0.0), b = uGrey > 0.004 ? lin(textureLod(uBack2, u, lod).rgb) : vec3(0.0);
  return mix(lowSky(a, t.y, atan(t.x) - atan(uSun.x, -uSun.z)), b, uGrey);
}
vec3 grade(vec3 c){ float y = dot(c, vec3(0.3, 0.59, 0.11)); return mix(vec3(y), c, uSat) * uTint; }
float gusts(vec2 p){ return 0.5 + n2((p - uWind * uU * uTime) * vec2(0.0031, 0.0043)) * 0.62 + 0.38 * n2((p - uWind * uU * uTime) * 0.013); }   // cat's paws, crossing the water as fast as the wind
mat2 R2 = mat2(0.848, 0.530, -0.530, 0.848);
uniform vec4 uSwell[2]; uniform vec2 uSwellNear;             // for each swell: which way and how close its waves are, half its height, its speed; and how much of it gets in to the near water
vec3 swell(vec2 p, float r){                                  // the height it lifts the water, and the slope
  vec3 o = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    vec4 s = uSwell[i]; if (s.z <= 0.0) continue;
    float bend = n2(p * 0.0021 + 0.3 * float(i)), q = dot(s.xy, p) - s.w * uTime + 2.4 * (bend - 0.5);
    float a = s.z * (0.55 + 0.9 * n2(p * 0.0037 - 0.21 * float(i))) * mix(uSwellNear[i], 1.0, clamp(r / 350.0, 0.0, 1.0)), e = exp(1.6 * (cos(q) - 1.0));   // narrow crests and long flat troughs, as in shallow water
    o += a * vec3(2.0 * e - 0.9, -3.2 * sin(q) * e * s.xy);
  }
  return o;
}
`;
const WATER_V = /* glsl */ `
uniform vec2 uFan; uniform vec2 uReach; out vec2 vP; out float vD; out float vH;
void main(){
  float r = uReach.x * pow(uReach.y / uReach.x, position.x), a = mix(-uFan.x, uFan.x, position.y);
  vec2 p = r * vec2(sin(a), cos(a)); float lod = log2(max(1.0, r * 0.012 / uTile.x * 512.0));
  float gu = gusts(p), h = (textureLod(uA, p / uTile.x, lod).r * 1.15 + textureLod(uA, (R2 * p) / (uTile.x * 1.37) + 0.31, lod).r * 0.75) * mix(0.75, 1.2, clamp(gu - 0.5, 0.0, 1.0)) * mix(uNear, 1.0, clamp(r / 350.0, 0.0, 1.0));   // waves are still small near a shore the wind blows off
  vP = p; vD = r; vH = h; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, h + swell(p, r).x, -p.y, 1.0);
}`;
const WATER_F = /* glsl */ `
in vec2 vP; in float vD; in float vH; out vec4 o;
void main(){
  vec2 p = vP; vec3 V = normalize(vec3(-p.x, uEye.y, -p.y)), sun = uSun * vec3(1.0, 1.0, -1.0); /* here z is into the picture */ float gu = gusts(p), am = mix(0.72, 1.22, clamp(gu - 0.5, 0.0, 1.0)) * mix(uNear, 1.0, clamp(vD / 350.0, 0.0, 1.0));
  vec4 a = texture(uA, p / uTile.x), b = texture(uA, (R2 * p) / (uTile.x * 1.37) + 0.31);
  vec2 q = p + (a.yz + transpose(R2) * b.yz) * 0.16;           // ripples ride on the bigger waves and bunch up on their fronts
  vec4 c = texture(uB, q / uTile.y), d = texture(uB, (R2 * q) / (uTile.y * 1.29) + 0.17);
  float rip = 0.40 + 1.0 * n2(p * 0.19 - uWind * uTime * 0.05) + 0.5 * clamp(vH / max(uHs, 0.05), -0.5, 0.8);
  vec2 s = (a.yz * 1.25 + (transpose(R2) * b.yz) * 0.80 + (c.yz * 1.5 + (transpose(R2) * d.yz) * 1.2) * rip) * am;
  float close = smoothstep(60.0, 10.0, vD);            // short ripples that cross the rest, seen only from near
  mat2 R3 = mat2(0.52, 0.854, -0.854, 0.52); vec4 e = texture(uB, (R3 * q) / (uTile.y * 0.43) + 0.63);
  s = mix(s, ((a.yz * 1.25 + (transpose(R2) * b.yz) * 0.80) + (c.yz * 0.75 + (transpose(R2) * d.yz) * 0.70 + (transpose(R3) * e.yz) * 1.05) * rip) * am, close);
  s *= mix(1.0, 0.40, smoothstep(12.0, 110.0, vD));
  // what the distance blurs away is still there as roughness
  float far = smoothstep(18.0, 150.0, vD), sig = sqrt(uMss) * am;
  vec2 toEye = normalize(V.xz);                       // faces that lean to the eye fill most of a low view
  s -= toEye * sig * mix(0.10, 0.62, far);
  vec2 sw = swell(p, vD).yz * mix(1.0, 0.3, smoothstep(250.0, 1500.0, vD)); s += sw * 2.0;
  vec3 N = normalize(vec3(-s.x, 1.0, -s.y)); float nv = dot(N, V);
  float ruffled = clamp(sqrt(uMss) / 0.05, 0.0, 1.0), least = mix(0.002, 0.05, ruffled);       // still water is a mirror, down to the far shore
  if (nv < 0.8 * least) { N = normalize(N + V * (least - nv)); nv = least; }
  float sg = sig * mix(mix(0.95, 1.05, far), 1.25, close), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * sg)) / (1.0 + 22.7 * pow(sg, 1.5));   // on rough water: Bruneton and others (2010)
  vec3 R = reflect(-V, N); float up = max(R.y, 0.0) + 0.004, hz = max(length(R.xz), 0.15);
  float fwd = max(R.z, 0.25); vec2 t = vec2(clamp(R.x / fwd, -1.3, 1.3), 0.05 * ruffled + 0.35 * sg + up / hz);
  vec3 sky = back(vec2(t.x, min(t.y, 0.44)), mix(3.0, 5.0, far));
  sky *= mix(vec3(1.0), mix(vec3(0.62, 0.72, 0.86), vec3(0.85), uGrey), smoothstep(0.30, 1.3, t.y));      // above the picture the sky goes on, deeper
  sky *= mix(vec3(1.08, 1.13, 1.15), vec3(1.38, 1.40, 1.42), uGrey);
  float lit = 0.5 + 0.5 * clamp(dot(N, normalize(sun + vec3(0.0, 0.5, 0.0))), 0.0, 1.0);
  vec3 body = mix(mix(vec3(0.030, 0.042, 0.034), uSea * 0.4, uClear), mix(vec3(0.120, 0.124, 0.076), uSea, uClear), clamp(0.5 + vH / max(uHs, 0.05), 0.0, 1.0)) * uLight * lit;
  // a rough face is seen as all its small faces together: brighter as a whole when it leans back, darker when it stands up to the eye
  float lean = dot(a.yz + 0.6 * (transpose(R2) * b.yz), toEye) * am * mix(1.0, 1.5, uClear);
  vec3 col = mix(body, sky * 1.42, F) * exp(clamp(lean * 1.5, -0.45, mix(0.40, 0.18, close)) * (1.0 - mix(0.6, 0.35, uClear) * far) + clamp(dot(sw, toEye) * 9.0, -0.35, 0.35));
  // light comes through a thin crest between the eye and the sun, green and brown with silt
  float az = dot(normalize(vec2(p.x, -p.y)), normalize(uSun.xz)), high = clamp(vH / max(uHs, 0.05), 0.0, 1.0);
  col += vec3(0.105, 0.110, 0.050) * uSunCol * high * high * smoothstep(-0.10, 0.25, lean) * (0.35 + 0.65 * smoothstep(0.2, 1.0, az)) * (1.0 - F) * (1.0 - uGrey);
  // a thin veil of old foam and fine bubbles, drawn out by the wind and lying in the troughs and on the backs
  vec2 pw = vec2(dot(p, uWind), dot(p, vec2(-uWind.y, uWind.x))) - vec2(uTime * 0.12, 0.0);
  float film = 0.6 * n2(pw * vec2(0.021, 0.075) + s * 0.03) + 0.4 * n2(pw * vec2(0.09, 0.23) + s * 0.05);
  film = smoothstep(0.44, 0.68, film) * smoothstep(0.30, -0.15, lean) * smoothstep(3.5, 8.0, uU) * smoothstep(90.0, 14.0, vD);
  col = mix(col, vec3(0.40, 0.40, 0.37) * uLight, 0.12 * film);
  // the sun, broken up on every ripple
  vec3 Hf = normalize(V + sun); float al = 0.010 + uMss * mix(0.25, 0.9, far), nh = max(dot(N, Hf), 0.0), t2 = (1.0 - nh * nh) / max(nh * nh, 0.01);
  col += uSunCol * min(exp(-t2 / al) / (al * 12.6) * 0.045 / max(nv, 0.08), 1.6) * (1.0 - uGrey);
  col += uSunCol * glints(N, V, sun, uMss, vec2(atan(p.x, p.y), uEye.y / vD)) * 1.1 * (1.0 - uGrey);
  // glare spreads wide under a low sun
  col += uSunCol * 0.10 * smoothstep(0.70, 1.0, az) * (0.35 + 1.3 * F) * (1.0 - uGrey) * mix(0.7, 1.0, far);
  // the photo's own texture where single waves are finer than the picture
  float dep = uEye.y / vD, real = 0.0;
  for (int k = 0; k < 2; k++) {
    float q = uTime / 1.7 + float(k) * 0.5, n = floor(q), f = q - n; vec2 P = p - uWind * (f - 0.5) * 2.2; float r = length(P);
    vec2 u = vec2(P.x / max(P.y, 1.0) * 1500.0 / 1340.0 + fract(n * 0.754 + float(k) * 0.37), (uEye.y / r * 1500.0 - 2.0) / 64.0);
    real += (1.0 - abs(2.0 * f - 1.0)) * (texture(uFar, u).r - 0.431) * smoothstep(1.0, 0.72, u.y);
  }
  col *= exp(real * 1.15 * clamp(uU / 7.5, 0.0, 1.5) * smoothstep(30.0, 90.0, vD));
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
  float on = step(s4, share / each / dens) * step(3.0, U), grow = smoothstep(0.0, 0.2, a) * smoothstep(1.0, 0.4, a), px = r * uPix;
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
const BACK_F = `in vec2 vT; out vec4 o; void main(){ o = vec4(grade(withSun(back(vT, 0.0), vec3(vT, 1.0), uSun * vec3(1.0, 1.0, -1.0), uSunCol.r * (1.0 - uGrey))), 1.0); }`;
const LAND_F = /* glsl */ `in vec2 vT; out vec4 o; uniform float uShore; void main(){ if (vT.y < uShore) discard; o = vec4(grade(withSun(back(vT, 0.0), vec3(vT, 1.0), uSun * vec3(1.0, 1.0, -1.0), uSunCol.r * (1.0 - uGrey))), 1.0); }`;
const FRONT_F = /* glsl */ `
in vec2 vT; uniform sampler2D uFront; uniform vec2 uFr; out vec4 o;
void main(){
  vec2 u = vec2(0.5 + vT.x * uPh.x, ((uPh.y - vT.y * uPh.z) - uFr.x) / uFr.y); if (u.y < 0.0) discard;
  vec4 c = texture(uFront, u); vec3 l = lin(c.rgb);
  o = vec4(grade(mix(l, noSun(uFront, u), max(uLow, uGrey))), c.a);
}`;
export async function lagoon(
  place: Place,
  { canvas, onStopped, onReady, onFailed }: SceneOptions,
): Promise<Scene> {
  const ph = place.photo,
    loader = new THREE.TextureLoader();
  const [photo, clouds, rocks, distance] = await Promise.all(
    [place.back, place.dull, place.front, far].map((url) =>
      loader.loadAsync(url),
    ),
  );
  for (const t of [photo, clouds, rocks, distance]) {
    t.flipY = false;
    t.needsUpdate = true;
  }
  distance.wrapS = THREE.RepeatWrapping;
  const paint = painter({ canvas, onFailed }),
    { renderer } = paint;
  const water = ocean(renderer),
    pass = passes(renderer),
    val = <T>(value: T) => ({ value });
  const U = {
    uA: val(water.A),
    uB: val(water.B),
    uBack: val(photo),
    uBack2: val(clouds),
    uFar: val(distance),
    uNoise: val(noise()),
    uEye: val(new THREE.Vector3(0, place.eye, 0)),
    uSun: val(new THREE.Vector3(0, 1, 0)),
    uSunCol: val(new THREE.Color(1, 1, 1)),
    uTint: val(new THREE.Vector3(1, 1, 1)),
    uTile: val(new THREE.Vector4(24, 5, 0, 0)),
    uWind: val(new THREE.Vector2(1, 0)),
    uPh: val(new THREE.Vector4(ph.focal / ph.w, ph.horizon, ph.focal, ph.back)),
    uTime: val(0),
    uGrey: val(0),
    uLow: val(0),
    uU: val(7),
    uGust: val(9),
    uMss: val(0.02),
    uHs: val(0.15),
    uHaze: val(0.2),
    uLight: val(1),
    uSat: val(1),
    uFan: val(new THREE.Vector2(0.75, 0)),
    uReach: val(new THREE.Vector2(...place.reach)),
    uCrop: val(new THREE.Vector4()),
    uNear: val(1),
    uClear: val(place.sea ? 1 : 0),
    uSea: val(new THREE.Vector3(...(place.sea ?? [0, 0, 0]))),
    uSwell: val([new THREE.Vector4(), new THREE.Vector4()]),
    uSwellNear: val(new THREE.Vector2()),
    uFanA: val(0.72),
    uPix: val(0.001),
    uCapN: val(24000),
    uFront: val(rocks),
    uFr: val(new THREE.Vector2(ph.front, ph.h - ph.front)),
    uShore: val(-place.shore / ph.focal),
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
  const eye = webcam(paint, U.uNoise.value);
  let ready = false,
    T = 40,
    first = true;
  function size(H: number) {
    const w = canvas.clientWidth || 640,
      h = canvas.clientHeight || 360,
      W = Math.round((H * w) / h);
    if (!eye.size(W, H)) return false;
    const f = crop(place.frame, w / h),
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
    const F = around(place.fetch, c.from),
      near = around(place.near, c.from),
      tall = around(place.tall, c.from),
      share = reaches(F, tall),
      blow = mix(c.wind, c.gust, 0.25) * share;
    const raised = windSea(blow, F),
      sea = spectrum({
        h: raised.h,
        t: raised.t,
        to: rad(c.from + 180 - place.yaw),
        depth: place.depth,
        wind: blow,
      });
    water.set(sea);
    U.uNear.value = clamp(
      (Math.sqrt(near / F) * reaches(near, tall)) / share,
      0.2,
      1,
    );
    // A swell comes in only where the sea is open the way it comes from. In
    // shallow water it slows and stands taller (Green's law, from about 20 m).
    const rolls = Math.sqrt(9.81 * place.depth);
    U.uSwell.value.forEach((v, i) => {
      const s = c.swells[i],
        open = s ? smooth(around(place.fetch, s.from), 3000, 8000) : 0;
      if (!s || !open) return v.set(0, 0, 0, 0);
      const way = rad(s.from + 180 - place.yaw),
        speed = (2 * Math.PI) / s.t,
        k = speed / rolls,
        tall = s.h * open * (20 / place.depth) ** 0.25;
      v.set(k * Math.sin(way), k * Math.cos(way), tall / 2, speed);
      U.uSwellNear.value.setComponent(
        i,
        0.25 + 0.75 * smooth(around(place.near, s.from), 3000, 8000),
      );
    });
    const to = rad(c.from + 180 - place.yaw);
    U.uWind.value.set(Math.sin(to), Math.cos(to));
    U.uTile.value.set(sea.A.length, sea.B.length, 0, 0);
    U.uMss.value = sea.mss;
    U.uHs.value = sea.h;
    U.uU.value = c.wind * share;
    U.uGust.value = c.gust * share;
    U.uEye.value.y = place.eye - c.rise;
    const s = sunAt(c.time, place.lat, place.lon),
      el = s.el,
      az = rad(s.az - place.yaw),
      day = clamp((el + 5) / 14, 0, 1),
      low = clamp(1 - el / 9, 0, 1),
      k = clamp((c.cloud - 0.72) / 0.2, 0, 1),
      grey = k * k * (3 - 2 * k),
      sun = lowSun(el),
      d = sun.bright * (1 + 0.3 * grey);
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
    U.uLow.value = sun.low;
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
    eye.U.uRainy.value = clamp(c.rain / 2.5, 0, 1);
    eye.U.uNight.value = clamp(1 - day * 3.2, 0, 1);
    glare(eye.U.uGlare.value, az, el);
    eye.U.uSalt.value = 0.55;
    eye.cut();
    frames.draw();
  }
  /** Where the sun is in the picture, or past its edge. */
  function glare(to: THREE.Vector2, az: number, el: number) {
    const c = U.uCrop.value,
      x = Math.tan(clamp(Math.atan2(Math.sin(az), Math.cos(az)), -1.4, 1.4)),
      y = Math.tan(rad(clamp(el, 0, 60)));
    to.set((x - c.x) / (c.y - c.x), (y - c.z) / (c.w - c.z));
  }
  function step(dt: number) {
    T += dt;
    U.uTime.value = T;
    eye.U.uT.value = T;
    water.draw(T, pass);
    cam.position.set(0, U.uEye.value.y, 0);
    cam.updateMatrixWorld();
    renderer.setRenderTarget(eye.pic);
    renderer.clear();
    renderer.render(scene, cam);
    if (eye.draw(pass) && first) {
      first = false;
      onReady();
    }
  }
  const frames = clock({
    canvas,
    onStopped,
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
      eye.dispose();
      for (const t of [photo, clouds, rocks, distance]) t.dispose();
      paint.stop();
    },
  };
}
