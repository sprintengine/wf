/**
 * An open beach: a photo of it, with the sea drawn from the forecast. The solver
 * (solver.worker.ts) bends and slows each swell over the real seabed, and the
 * wind adds its own waves on top.
 */
import * as THREE from "three";
import type { Conditions } from "../conditions";
import back from "../scenes/donabate/back.jpg";
import bedBay from "../scenes/donabate/bed-bay.png";
import bedNear from "../scenes/donabate/bed-near.png";
import chopPhoto from "../scenes/donabate/chop.jpg";
import dullSky from "../scenes/donabate/dull.jpg";
import foamLine from "../scenes/donabate/foam.png";
import front from "../scenes/donabate/front.webp";
import { froth } from "./froth";
import {
  GLINTS,
  LOW_SUN,
  SUN,
  QUAD_V,
  clamp,
  clock,
  crop,
  hash,
  lowSun,
  noise,
  painter,
  passes,
  rad,
  sunAt,
  windSea,
  type Scene,
  type SceneOptions,
} from "./sea";
import { webcam } from "./camera";
import { ocean, spectrum, type Spectrum } from "./ocean";
import type { Grid, Solved, Train } from "./solver.worker";
import { SURF, surf, type SurfBox } from "./surf";

interface Box {
  x: number;
  y: number;
  half: number;
  n: number;
}
/** The conditions, with bearings from the map grid's north and the water the wind has crossed. */
type Sea = Conditions & { fetch: number };

// Everything that never changes for the place. World axes: x east and y north
// of the beach's own origin, metres.
const SPOT = {
  name: "Donabate",
  lat: 53.476222,
  lon: -6.118269,
  turn: 2.32, // degrees between the map grid's north and true north here
  near: { x: 700, y: -200, half: 1600, n: 512 },
  bay: { x: 5200, y: -600, half: 7168, n: 512 },
  msl: 2.52, // mean sea level above lowest tide, metres
  facing: 115, // straight out from the beach
  water: { x: 520, y: -40 }, // a place always afloat, where the waves are read
  open: { x: 5200, y: -600 }, // out in the bay, where the forecast's wind waves are
  surf: { x: 68, y: 295, facing: 115, n: [512, 480], cell: [1, 2] } as SurfBox, // where the breaking waves are worked out
  slope: 0.02, // how steeply the seabed rises toward the beach
  photo: {
    yaw: 163.4,
    w: 2000,
    h: 1500,
    focal: 990,
    horizon: 771,
    back: 1100,
    front: 700,
    frame: { x: 1035, x0: 330, x1: 1740, y0: 430, y1: 1222 },
  }, // where the photo looks, its lens and horizon in pixels, and the part shown
  camera: { x: 106, y: 211, high: 8.4 },
};

async function pixels(url: string) {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob, {
    colorSpaceConversion: "none",
    premultiplyAlpha: "none",
  });
  const c = document.createElement("canvas");
  c.width = bmp.width;
  c.height = bmp.height;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(bmp, 0, 0);
  return g.getImageData(0, 0, c.width, c.height).data;
}
async function heights(url: string) {
  const d = await pixels(url);
  const h = new Float32Array(d.length / 4);
  for (let i = 0; i < h.length; i++)
    h[i] = (d[i * 4] * 256 + d[i * 4 + 1]) / 50 - 100;
  return h;
}
/** The trees on the land round the bay, kept in the third number of its seabed's picture: fifths of a metre. */
async function treesOn(url: string) {
  const d = await pixels(url);
  return Float32Array.from(
    { length: d.length / 4 },
    (_, i) => d[i * 4 + 2] / 5,
  );
}
function shrink(h: Float32Array, n: number, by: number) {
  const m = n / by,
    o = new Float32Array(m * m);
  for (let j = 0; j < m; j++)
    for (let i = 0; i < m; i++) {
      let s = 0;
      for (let q = 0; q < by; q++)
        for (let p = 0; p < by; p++) s += h[(j * by + q) * n + i * by + p];
      o[j * m + i] = s / by / by;
    }
  return o;
}
/** Fifths of a second of sea before the first picture. */
const WARM = 75;
/** And the longest that may take on a slow machine, milliseconds. */
const PATIENCE = 4000;
const halfFloat = THREE.DataUtils.toHalfFloat;
function heightTex(h: Float32Array, n: number, two = false) {
  const t = new THREE.DataTexture(
    Uint16Array.from(h, halfFloat),
    n,
    n,
    two ? THREE.RGFormat : THREE.RedFormat,
    THREE.HalfFloatType,
  );
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const at = (g: Box, h: Float32Array, x: number, y: number) => {
  const s = (2 * g.half) / g.n;
  const u = clamp((x - g.x + g.half) / s - 0.5, 0, g.n - 1.01),
    v = clamp((g.y + g.half - y) / s - 0.5, 0, g.n - 1.01);
  const i = u | 0,
    j = v | 0,
    a = u - i,
    b = v - j,
    c = j * g.n + i;
  return (
    (h[c] * (1 - a) + h[c + 1] * a) * (1 - b) +
    (h[c + g.n] * (1 - a) + h[c + g.n + 1] * a) * b
  );
};

// World axes in the shaders: x east, y up, z south. Heights are metres above
// the lowest tide, as the seabed data is.
const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uBedN, uBedB, uSN0, uSN1, uAN0, uAN1, uSB0, uSB1, uAB0, uAB1, uSea, uNoise;
uniform vec4 uSwellW[2];           // w*t, wrapped, for the eight swell trains
uniform float uRaised;             // height of the wind's sea in the tiles, metres
uniform vec4 uBoxN, uBoxB;         // centre x, centre z, half, n
uniform sampler2D uTA, uTB; uniform vec2 uTile; uniform float uMss; uniform float uTide, uSwell, uTime, uChopScale, uWind, uWetTop;
uniform vec2 uWindDir;             // the way it blows, x east z south
uniform vec3 uSun, uSunCol, uAmb, uFog;
uniform float uCloud, uDay, uHaze, uRain, uGust;
uniform float uOpen, uShort;       // height of the wind's sea out in the bay, metres; 0 a clean long swell, 1 a short confused one
uniform sampler2D uPlate, uDull; uniform float uGrey; uniform vec3 uShot;      // yaw the photo looks along, its focal length in photo widths, drift of the clouds
uniform vec4 uGrade; uniform float uStand, uBreak;     // uBreak: how fast a front may rise, for its speed, before it breaks
vec3 lin(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }
${LOW_SUN}
${SUN}
${GLINTS}
${SURF}
// The photo in a direction. Up to the horizon it is sky and far land; below, the beach.
vec2 plateUv(vec3 v){
  vec2 f = vec2(sin(uShot.x), -cos(uShot.x)), r = vec2(-f.y, f.x);
  float z = max(dot(v.xz, f), 0.05);
  return vec2(0.5 + uShot.y * dot(v.xz, r) / z, 0.29909 + 0.9 * v.y / z);
}
vec3 plate(vec2 u, float lod){
  float up = smoothstep(0.36, 0.70, u.y);            // clouds drift, the hills do not
  u.x += uShot.z * up;
  u.x = 1.0 - abs(1.0 - mod(u.x, 2.0)); u.y = clamp(u.y, 0.004, 0.992);
  vec3 c = lowSky(lin(textureLod(uPlate, u, lod).rgb), (u.y - 0.29909) / 0.9, atan((u.x - 0.5) / uShot.y) + uShot.x - atan(uSun.x, -uSun.z));
  return uGrey > 0.004 ? mix(c, lin(textureLod(uDull, u, lod).rgb), uGrey) : c;
}
vec3 graded(vec3 c){                                  // dull weather and the time of day
  float y = dot(c, vec3(0.30, 0.59, 0.11));
  return mix(c, vec3(y) * vec3(0.985, 1.0, 1.015), uGrade.w) * uGrade.rgb;
}

vec2 boxUv(vec4 b, vec2 p){ return (p - b.xy) / (2.0 * b.z) + 0.5; }
bool inNear(vec2 p){ vec2 u = abs(p - uBoxN.xy); return max(u.x, u.y) < uBoxN.z - 14.0; }
float bedAt(vec2 p){
  if (inNear(p)) return texture(uBedN, boxUv(uBoxN, p)).r;
  return texture(uBedB, clamp(boxUv(uBoxB, p), 0.001, 0.999)).r;
}
vec4 grab(sampler2D t, vec2 u){    // float textures do not filter on every phone
  ivec2 s = textureSize(t, 0);
  vec2 q = clamp(u * vec2(s) - 0.5, vec2(0.0), vec2(s) - 1.001);
  ivec2 i = ivec2(q); vec2 f = q - vec2(i);
  return mix(mix(texelFetch(t, i, 0), texelFetch(t, i + ivec2(1,0), 0), f.x),
             mix(texelFetch(t, i + ivec2(0,1), 0), texelFetch(t, i + ivec2(1,1), 0), f.x), f.y);
}
float n2(vec2 p){ return texture(uNoise, p).r; }

struct Sea { vec3 d; float brk; float surf; float depth; float env; };
// The level of the swell alone, as the solver has it.
float swellAt(vec2 p){
  vec2 u = boxUv(uBoxN, p);
  float n1 = n2(p * 0.0031 + uTime * vec2(0.0011, 0.0007)), n3 = n2(p.yx * 0.0078 - uTime * vec2(0.0016, 0.0012));      // short crests, as below
  float n4 = n2(p * 0.021 + uTime * vec2(0.0021, -0.0034));                          // and each crest is itself uneven, high here and gone a few metres on
  return uSwell * mix(1.0, mix(0.30, 1.85, clamp(0.5 * n1 + 0.5 * n3, 0.0, 1.0)) * mix(0.10, 1.95, smoothstep(0.30, 0.70, n4)), uShort) * (dot(grab(uAN0, u), cos(grab(uSN0, u) - uSwellW[0])) + dot(grab(uAN1, u), cos(grab(uSN1, u) - uSwellW[1])));
}
// How much of the tiles' wind sea there is at a place: what the shelter, the depth and the gust leave of it.
float windy(vec2 p, float d, float brk){
  float hs = min(texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).r * uChopScale, 0.45 * max(d, 0.0)) * (1.0 - 0.45 * brk);
  return hs / max(uRaised, 0.01) * (0.75 + 0.5 * n2((p - uWindDir * uWind * uTime) * 0.0013));
}
// How far the wind has got in raising its sea here: 0 in the lee of the land, 1 out in the bay.
float grown(vec2 p){ return clamp(texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).r * uChopScale / max(uOpen, 0.01), 0.0, 1.0); }
const mat2 R2 = mat2(0.970, 0.242, -0.242, 0.970);
float chopAt(vec2 p, float reach){
  float lod = log2(max(reach / uTile.x * 512.0, 1.0));
  return textureLod(uTA, p / uTile.x, lod).r * 0.9 + textureLod(uTA, (R2 * p) / (uTile.x * 1.37) + 0.31, lod).r * 0.6;
}
// The surface at p. "reach" is the shortest wave worth drawing there.
Sea seaAt(vec2 p, float reach){
  Sea o;
  float bed = bedAt(p);
  float d = uTide - bed;
  vec4 S0, S1, A0, A1;
  vec2 u = boxUv(uBoxN, p);
  if (inNear(p)) {
    S0 = grab(uSN0, u); S1 = grab(uSN1, u); A0 = grab(uAN0, u); A1 = grab(uAN1, u);
  } else {
    u = clamp(boxUv(uBoxB, p), 0.0, 1.0);
    S0 = grab(uSB0, u); S1 = grab(uSB1, u); A0 = grab(uAB0, u); A1 = grab(uAB1, u);
  }
  A0 *= uSwell; A1 *= uSwell;
  vec4 p0 = S0 - uSwellW[0], p1 = S1 - uSwellW[1];
  float re = dot(A0, cos(p0)) + dot(A1, cos(p1));
  float im = dot(A0, sin(p0)) + dot(A1, sin(p1));
  // real crests are short: each swell comes in as humps a few tens of metres long that shift about as they run in
  float n1 = n2(p * 0.0031 + uTime * vec2(0.0011, 0.0007)), n3 = n2(p.yx * 0.0078 - uTime * vec2(0.0016, 0.0012));
  float env = length(vec2(re, im)) * mix(1.0, mix(0.35, 2.15, clamp(0.62 * n1 + 0.38 * n3, 0.0, 1.0)), uShort);
  float psi = atan(im, re) + (4.6 * (n1 - 0.5) + 2.6 * (n3 - 0.5)) * uShort;
  psi = mod(psi + 3.14159, 6.28318) - 3.14159;
  // a wave stands no higher than the water under it lets it
  float big = sqrt(dot(A0, A0) + dot(A1, A1));
  float lim = 0.5 * uStand * max(d + 0.22 * min(big, 2.0), 0.0) + 0.02;
  float over = env / lim;
  float brk = smoothstep(0.66, 1.05, over);
  float e = lim * (1.0 - exp(-over * (1.0 + 0.35 * over)));
  float steep = clamp(e / max(d, 0.4) * 1.9, 0.0, 0.8);
  float ps = psi + 0.95 * brk * (1.0 - cos(psi));
  float c1 = cos(ps);
  float shape = c1 + steep * 0.42 * (2.0 * c1 * c1 - 1.0) - steep * 0.12;
  o.d = vec3(0.0, e * shape, 0.0);
  // off the beach the water has been worked out as it moves
  vec2 su = surfUv(p); o.surf = inSurf(su);
  if (o.surf > 0.0) {
    vec4 w = texture(uSurf, su);
    o.d.y = mix(o.d.y, w.x - 0.02 * smoothstep(0.04, 0.0, w.x + d), o.surf); brk = mix(brk, w.w, o.surf); e = mix(e, abs(w.x), o.surf); d = mix(d, max(d + w.x, 0.0), o.surf);
  }
  o.brk = brk; o.depth = d; o.env = e;
  return o;
}

`;

const WATER_V = /* glsl */ `
uniform vec3 uEye; uniform vec2 uFan; uniform float uR0, uRk;
out vec3 vW; out vec3 vN; out vec4 vI; out float vReach;
void main(){
  float r = uR0 * exp(position.x * uRk);
  float a = uFan.x + position.y * uFan.y;
  vec2 p = uEye.xz + r * vec2(sin(a), -cos(a));
  float reach = max(r * uRk / 440.0, 0.35);
  Sea s = seaAt(p, reach);
  float e = max(reach, 0.6);
  Sea sx = seaAt(p + vec2(e, 0.0), reach), sz = seaAt(p + vec2(0.0, e), reach);
  vec3 tx = vec3(e, 0.0, 0.0) + sx.d - s.d, tz = vec3(0.0, 0.0, e) + sz.d - s.d;
  vN = normalize(cross(tz, tx));
  vW = vec3(p.x, uTide, p.y) + s.d; vW.y += chopAt(p, reach) * windy(p, s.depth, s.brk);
  vI = vec4(s.brk, s.surf, s.depth, s.env);
  vReach = reach;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const WATER_F = /* glsl */ `
in vec3 vW; in vec3 vN; in vec4 vI; in float vReach;
uniform vec3 uEye; uniform sampler2D uFroth, uReal;
out vec4 o;
// White water: how thick it is at a point across the view and up it, metres, and how much more there than just above.
vec4 lumps(vec2 q){
  float t = uTime * 0.055;
  float a = n2(vec2(q.x * 0.11, q.y * 0.26 - t)), b = n2(vec2(q.x * 0.29 + 0.3, q.y * 0.62 - t * 2.6)), c = texture(uFroth, vec2(q.x / 3.1, q.y * 0.55 - t * 3.6)).r;
  float a1 = n2(vec2(q.x * 0.11, q.y * 0.26 - t + 0.035)), b1 = n2(vec2(q.x * 0.29 + 0.3, q.y * 0.62 - t * 2.6 + 0.05));
  return vec4(0.45 * a + 0.33 * b + 0.22 * c, 0.5 * (a + b - a1 - b1), 0.0, 0.0);
}
void main(){
  vec3 V = uEye - vW; float dist = length(V); V /= dist;
  vec2 p = vW.xz;
  float bed = bedAt(p), depth = vW.y - bed;
  if (depth < 0.0) discard;
  float here = texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).g;                      // the share of the wind that gets past the land to this water
  float rough = clamp(uWind * here / 12.0, 0.06, 1.3);
  vec2 w = uWindDir; mat2 wr = mat2(w.x, w.y, -w.y, w.x); vec2 pw = p * wr;
  float near = exp(-dist / 160.0), mid = exp(-dist / 700.0);
  float young = texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).r * uChopScale;     // height of the chop here, metres
  float gusty = clamp(uGust / max(uWind, 1.0) - 1.0, 0.0, 0.8), gustP = 0.55 + 0.9 * smoothstep(0.5 - 0.5 / (1.0 + gusty), 0.5 + 0.5 / (1.0 + gusty), n2((p - w * uWind * uTime) * vec2(0.0019, 0.0027)));          // gusts darken the water as they cross it
  vec4 ta = texture(uTA, p / uTile.x), tb = texture(uTA, (R2 * p) / (uTile.x * 1.37) + 0.31);
  vec2 q0 = p + (ta.yz + transpose(R2) * tb.yz) * 0.16; vec4 tc = texture(uTB, q0 / uTile.y), td = texture(uTB, (R2 * q0) / (uTile.y * 1.29) + 0.17);
  float lee = grown(p), am = mix(0.72 - 0.35 * gusty, 1.22 + 0.25 * gusty, clamp(gustP - 0.55, 0.0, 1.0)) * smoothstep(0.0, 0.35, depth) * (1.0 - 0.5 * vI.x) * mix(0.25, 1.0, smoothstep(0.35, 1.0, here)), tall = clamp(windy(p, vI.z, vI.x), 0.0, 1.5) * mix(0.26, 1.0, smoothstep(0.10, 0.80, lee));
  vec2 g = (ta.yz * 1.25 + transpose(R2) * tb.yz * 0.80) * tall * mix(2.3, 1.6, smoothstep(100.0, 600.0, dist)) + (tc.yz * 1.5 + transpose(R2) * td.yz * 1.2) * (0.4 + n2(p * 0.19 - w * uTime * 0.05)) * am * mix(1.0, 0.4, smoothstep(20.0, 200.0, dist));
  float steep = mix(2.0, 0.8, smoothstep(90.0, 450.0, dist)) * mix(1.8, 1.0, smoothstep(0.1, 0.8, lee));        // smooth water shows every swell
  vec3 N = normalize(vec3(vN.x * steep, vN.y, vN.z * steep) + vec3(-g.x, 0.0, -g.y));
  // seen from low down, the faces that lean toward the eye fill most of the view
  vec3 toEye = normalize(vec3(V.x, 0.0, V.z));
  float lean = dot(N, toEye);                                                           // a face turned to the eye shows the water, a back the sky
  N = normalize(N + toEye * (0.035 + 0.10 * rough * gustP) * mix(1.0, 0.75, near));
  if (dot(N, V) < 0.03) N = normalize(N + V * (0.04 - dot(N, V)));
  float nv = clamp(dot(N, V), 0.0, 1.0);
  float sg = sqrt(uMss) * am * mix(0.40, 0.62, smoothstep(30.0, 250.0, dist)), fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * sg)) / (1.0 + 22.7 * pow(sg, 1.5));
  vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.05 + 0.9 * sg;
  float lod = mix(5.2, 3.2, near);
  vec3 sky = plate(plateUv(R), lod); sky *= mix(vec3(0.62, 0.88, 1.08), vec3(1.05), uGrey);   // haze and unseen cloud take the blue down

  // real glitter and streaks from the photo, scaled with distance as they are there, and always changing
  vec3 fw = vec3(sin(uShot.x), 0.0, -cos(uShot.x)); vec3 rt = vec3(-fw.z, 0.0, fw.x);
  float az = dot(-V, rt) / max(dot(-V, fw), 0.1), lr = log(dist);
  float real = 0.0;
  for (int k = 0; k < 2; k++) {
    float t = uTime / 2.4 + float(k) * 0.5, n = floor(t), f = t - n, ww = 1.0 - abs(2.0 * f - 1.0);
    vec2 P = p - uEye.xz - w * (f - 0.5) * 2.2 * min(uWind * here * here / 6.0, 1.3); float rr = length(P), vv = (3.2 / rr * 1500.0 - 2.0) / 432.0;
    real += ww * (min(texture(uReal, vec2(dot(P, rt.xz) / max(dot(P, fw.xz), 1.0) * 1.12 + fract(n * 0.754 + float(k) * 0.37), 1.0 - vv)).r, 0.50) - 0.425) * smoothstep(1.0, 0.75, vv);
  }
  real *= mix(0.30, 1.0, smoothstep(0.35, 1.0, here)) * 1.35 * clamp(0.35 + 0.8 * rough, 0.3, 1.15) * mix(0.55, 1.0, smoothstep(0.02, 0.22, young + 0.35 * vI.w));

  float light = dot(uAmb, vec3(0.3333)) * mix(1.0, 0.82, uGrey);
  vec3 deep = mix(vec3(0.022, 0.050, 0.082), mix(vec3(0.034, 0.076, 0.080), vec3(0.100, 0.112, 0.094), smoothstep(0.1, 0.8, lee)), smoothstep(9.0, 0.8, vI.z));   // greener in the shallows, and sandy where the wind stirs them
  float crest = clamp((vW.y - uTide) / max(vI.w, 0.25), 0.0, 1.0);
  deep += vec3(0.050, 0.060, 0.030) * crest * crest * smoothstep(0.10, 0.5, vI.w);
  deep = mix(deep, vec3(0.20, 0.185, 0.16), exp(-depth * 3.0) * 0.75);
  vec3 c = mix(deep * light, sky, clamp(fr, 0.0, 0.88));
  c *= mix(1.0, 0.87, clamp((gustP - 0.8) * rough * 1.6, 0.0, 1.0));
  c *= exp(real * smoothstep(0.5, 3.5, uWind) * mix(2.2, 1.4, near) * smoothstep(0.007, 0.030, (uEye.y - uTide) / dist) - 0.03);

  c *= exp(clamp(-lean * 2.3, -0.42, 0.55) * vec3(0.85, 0.92, 1.12) * smoothstep(420.0, 100.0, dist));

  // light comes through a thin crest that stands between the eye and the sun
  float toSun = smoothstep(0.1, 1.0, dot(-toEye.xz, normalize(uSun.xz))), clear = (1.0 - uGrey) * (1.0 - 0.7 * uCloud) * uGrade.r;
  c += vec3(0.085, 0.105, 0.055) * crest * crest * smoothstep(0.05, 0.35, lean) * smoothstep(0.10, 0.5, vI.w) * (0.3 + 0.7 * toSun) * clear;
  // and the path of light under the sun, broken up on every ripple
  vec3 Hs = normalize(V + uSun); float al = 0.012 + uMss * mix(0.5, 1.0, smoothstep(50.0, 500.0, dist)), nh = max(dot(N, Hs), 0.05), t2 = (1.0 - nh * nh) / (nh * nh);
  c += mix(vec3(1.0, 0.90, 0.72), vec3(1.0, 0.62, 0.34), uLow) * uSunCol.r * (1.0 - uGrey) * min(exp(-t2 / al) / (al * 12.6) * 0.045 / max(nv, 0.08), 1.3);
  c += vec3(1.0, 0.90, 0.72) * glints(N, V, uSun, uMss, vec2(az, (uEye.y - uTide) / dist)) * 0.9 * clear * smoothstep(0.0, 0.03, uSun.y);

  // the surf
  vec2 su = surfUv(p); vec4 sw = texture(uSurf, su); vec2 fm = texture(uSurfFoam, su).rg * vI.y;
  float along = az * dist;
  // (sizes are as seen: two scales, blended by distance, so that none is stretched along the line of sight)
  float high = vW.y - uTide, up = high + (uEye.y - uTide) * lr, oct = lr * 2.0, o0 = floor(oct), mixO = smoothstep(0.25, 0.75, oct - o0);
  vec4 l0 = lumps(vec2(az * exp(o0 * 0.5), up)), l1 = lumps(vec2(az * exp((o0 + 1.0) * 0.5), up)), lm = mix(l0, l1, mixO);
  // the sparkle in it: beads of white water with dark gaps, about the size that a camera like this can tell apart
  float beads = mix(texture(uFroth, vec2(az * exp(o0 * 0.5) * 0.42, up * 0.9 - uTime * 0.21)).b, texture(uFroth, vec2(az * exp((o0 + 1.0) * 0.5) * 0.42, up * 0.9 - uTime * 0.21)).b, mixO);
  float rough3 = mix(lm.x, beads, 0.40);
  // The roller: thickest where the front is falling, thin and torn at its edges.
  float roll = max(smoothstep(0.05, 0.75, sw.w * vI.y), 0.8 * smoothstep(mix(0.45, 0.72, smoothstep(0.8, 2.5, vI.z)), 1.0, fm.r));
  float f = smoothstep(0.38, 0.70, roll * 0.55 + (rough3 - 0.5) * 1.9 + mix(0.02, 0.10, smoothstep(0.15, 0.5, vI.w))) * smoothstep(0.02, 0.25, roll);
  // what it leaves behind: a net of foam that opens, drifts and goes
  float old = fm.g;
  float lace = texture(uFroth, p / 11.0 + n2(p * 0.031) * 0.06).r * 0.5 + texture(uFroth, p / 4.3 + 0.2).r * 0.5;
  float net = smoothstep(1.02 - 0.55 * old, 1.20 - 0.50 * old, 0.28 + lace) * smoothstep(0.05, 0.45, old);
  f = max(f, net * mix(0.48, 0.22, smoothstep(0.8, 2.5, vI.z)) * mix(0.45, 1.0, smoothstep(0.15, 0.5, vI.w)));   // a small wave leaves little behind
  // the last run up the sand: a thin broken line, and lace left behind it
  float wob = n2(vec2(along * 0.021, uTime * 0.02)) - 0.5, fine = n2(vec2(along * 0.33, uTime * 0.09)) * 0.6 + n2(vec2(along * 0.95, uTime * 0.13)) * 0.4;
  float lip = smoothstep(0.050 + 0.05 * wob, 0.012, depth - 0.02 * fine) * smoothstep(0.30, 0.60, fine + 0.55 * wob);
  float trail = smoothstep(0.24, 0.05, depth) * smoothstep(0.46, 0.78, lace + 0.5 * wob);
  f = max(f, max(lip * 0.85, trail * 0.5) * smoothstep(0.02, 0.12, vI.w + 0.03));
  // White water is lit from above: bright on top and where it stands out, brown-grey underneath and in the gaps.
  float rise = texture(uSurf, su + uSurfSize.zw * vec2(1.5, 0.0)).x - texture(uSurf, su - uSurfSize.zw * vec2(1.5, 0.0)).x;     // above 0 on the front of a wave
  float shade = clamp(0.60 - 0.55 * smoothstep(0.05, 0.6, rise) * smoothstep(0.7, 0.1, crest) + 0.30 * crest * roll + 2.3 * (rough3 - 0.5) + 2.2 * lm.y - 0.35 * (1.0 - roll), 0.0, 2.0);
  shade = 1.0 - exp(-1.25 * shade * shade * mix(0.75, 1.25, n2(p * 0.021 + 0.4)));
  vec3 white = mix(vec3(0.20, 0.19, 0.17), vec3(0.95, 0.94, 0.91) * mix(1.0, 1.08, uGrey), shade) * light;
  c *= 1.0 - 0.42 * smoothstep(0.06, 0.6, rise) * vI.y;                                 // the front of a wave stands in its own shadow
  c = mix(c, white, clamp(f, 0.0, 0.96));
  // the air between
  vec3 air = plate(vec2(plateUv(-V).x, 0.306), 4.0);
  c = mix(c, air, 1.0 - exp(-dist * mix(0.000018, 0.0005, uHaze * uHaze)));
  o = vec4(graded(c), clamp(max(smoothstep(0.0, 0.06, depth) * 0.92 + 0.08 * smoothstep(0.06, 0.4, depth), f * 0.9), 0.0, 1.0));
}`;

// White horses. From a camera this low a patch lying on the water would be thinner than a line of the picture, so each is
// a small upright crest: it grows, spills and goes in a few seconds, running with the wind. How many there are is
// Monahan and O'Muircheartaigh's share of white water for the wind (1980), wherever the wind has had room to raise a sea.
const CAPS_V = /* glsl */ `
in vec4 aCap; uniform vec3 uEye; uniform vec2 uFan; uniform vec2 uPix; uniform float uCapN;
out vec2 vQ; out vec4 vL; out float vD;
float h(float n){ return fract(sin(n * 91.345 + 47.853) * 47453.5453); }
void main(){
  float life = 2.2 + 2.6 * aCap.z, t = uTime / life + aCap.w, n = floor(t), a = t - n;
  float s1 = h(aCap.x * 713.0 + n * 1.37), s2 = h(aCap.y * 397.0 + n * 2.11), s3 = h(aCap.z * 531.0 + n * 0.73), s4 = h(aCap.w * 211.0 + n * 3.1);
  float R0 = 40.0, R1 = 3200.0, r = sqrt(mix(R0 * R0, R1 * R1, pow(s1, 1.75)));       // more of them where they can be seen
  float ang = uFan.x + (s2 - 0.5) * uFan.y;
  vec2 p = uEye.xz + r * vec2(sin(ang), -cos(ang)) + uWindDir * a * life * (1.2 + 0.12 * uWind);
  float young = texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).r * uChopScale;
  float depth = uTide - bedAt(p);
  float gust = 0.55 + 0.9 * n2((p - uWindDir * uWind * uTime) * vec2(0.0019, 0.0027));
  float U = texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).g * mix(uWind, uGust, 0.6) * mix(0.85, 1.15, gust - 0.5);
  float size = (0.35 + 1.15 * s3 * s3 * s3) * clamp(uWind / 9.0, 0.5, 1.7) * mix(0.45, 1.0, smoothstep(0.08, 0.5, young)) ;
  float each = max(size * 2.2 * size * 0.9, 0.05);                                     // square metres of white in one
  float share = clamp(3.84e-6 * pow(U, 3.41), 0.0, 0.12) * smoothstep(0.05, 0.18, young) * smoothstep(0.35, 0.90, grown(p));      // short waves near the land seldom break
  float q = pow(s1, 1.75), dens = uCapN / (0.5 * uFan.y * (R1 * R1 - R0 * R0)) * (1.0 / (1.75 * pow(max(s1, 1e-4), 0.75)));   // how thickly they are sown here
  float want = share / each / dens;
  float on = step(s4, want) * step(0.7, depth) * step(3.0, U);
  float grow = smoothstep(0.0, 0.18, a) * smoothstep(1.0, 0.45, a);
  Sea s = seaAt(p, max(r * 0.02, 1.0));
  vec3 view = normalize(vec3(p.x - uEye.x, 0.0, p.y - uEye.z)), side = vec3(-view.z, 0.0, view.x);
  float px = r * uPix.y;                                                                // metres in one line of the picture
  float hgt = size * 0.36 * grow, wide = size * (1.0 + 0.8 * a) * (0.75 + 0.5 * abs(dot(side.xz, vec2(-uWindDir.y, uWindDir.x))));
  float show = min(1.0, hgt / (0.9 * px)) * min(1.0, 2.0 * wide / (1.2 * px));           // too small to fill a line: fainter instead
  hgt = max(hgt, 0.9 * px); wide = max(wide, 0.6 * px);
  vec3 W = vec3(p.x, uTide + s.d.y + 0.02, p.y) + side * position.x * wide + vec3(0.0, (position.y - 0.25) * hgt, 0.0);
  vQ = vec2(position.x, position.y); vL = vec4(show * on * smoothstep(0.0, 0.12, a) * mix(1.0, 0.25, smoothstep(300.0, 1500.0, r)), s3, a, s1); vD = r;
  gl_Position = on * grow > 0.01 ? projectionMatrix * viewMatrix * vec4(W, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const CAPS_F = /* glsl */ `
in vec2 vQ; in vec4 vL; in float vD; uniform sampler2D uLine; out vec4 o;
void main(){
  // the shape is a short piece of the photo's own line of white water, so its edges are as ragged as the real thing
  vec2 q = vec2(vQ.x * 0.028 + vL.w * 5.0 + vL.y * 3.0, 1.0 - mix(0.40, 0.86, vQ.y));
  float n = n2(vec2(vQ.x * 0.13 + vL.w * 7.0, vL.y * 3.0 + vL.z * 0.12)), l = texture(uLine, q).r, m = n2(vec2(vQ.x * 0.40 + vL.y * 5.0, vQ.y * 0.2 + vL.w * 9.0));
  float top = pow(1.0 - vQ.x * vQ.x, 0.6) * smoothstep(0.18, 0.80, n + 0.12) + 0.08;
  float a = smoothstep(0.0, 0.30, top - vQ.y) * smoothstep(1.0, 0.40, abs(vQ.x) + 0.6 * (m - 0.5)) * smoothstep(0.40, 0.62, l * 0.75 + 0.35 * m - 0.12 * vL.z);
  vec3 c = vec3(0.70, 0.725, 0.75) * dot(uAmb, vec3(0.3333)) * mix(0.58, 0.96, smoothstep(0.40, 0.85, l));
  c = mix(c, plate(vec2(0.5, 0.306), 6.0), 1.0 - exp(-vD * mix(0.000018, 0.0005, uHaze * uHaze)));
  o = vec4(graded(c), a * vL.x * mix(0.55, 0.95, vL.y));
}`;

const BACK_F = /* glsl */ `
in vec2 vUv; uniform mat4 uInv; uniform vec3 uEye; out vec4 o;
void main(){
  vec4 q = uInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 v = normalize(q.xyz / q.w - uEye);
  vec2 u = plateUv(v); vec3 c = plate(u, 0.0);
  if (v.y > -0.003) c = withSun(c, v, uSun, uSunCol.r * (1.0 - uGrey));
  if (v.y < -0.003) {
    // The sand that the photo's tide covered: darker and shinier where the water has just gone.
    vec2 p = uEye.xz; float h = uTide;
    for (int k = 0; k < 4; k++) { p = uEye.xz + v.xz * (uEye.y - h) / -v.y; h = mix(h, clamp(bedAt(p), uTide - 0.5, uTide + 4.0), 0.8); }
    float seen = smoothstep(0.0, 0.10, (u.x - 0.50) * 0.42 + (0.215 - u.y));       // where the photo shows the sand itself
    float wet = exp(-max(h - uTide, 0.0) * 5.0);
    vec3 sand = mix(plate(u, 0.0), plate(u, 4.0), 0.55) * 0.97;
    sand = mix(sand, plate(vec2(u.x, 0.36), 4.5) * vec3(0.62, 0.70, 0.78), mix(0.60, 0.34, uGrey) * wet);
    c = mix(sand, c, seen);
  }
  o = vec4(graded(c), 1.0);
}`;

const FRONT_F = /* glsl */ `
in vec2 vUv; uniform mat4 uInv; uniform vec3 uEye; uniform sampler2D uFront; out vec4 o;
void main(){
  vec4 q = uInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec2 u = plateUv(normalize(q.xyz / q.w - uEye)); float row = (1.0 - u.y) * 1100.0;
  if (row < 700.0) discard;
  vec2 f = vec2(u.x, 1.0 - (row - 700.0) / 800.0); vec4 c = texture(uFront, f); vec3 l = lin(c.rgb);
  o = vec4(graded(mix(l, noSun(uFront, f), max(uLow, uGrey))), c.a);
}`;

const floatTex = (d: Float32Array, n: number) => {
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
};
const box = (g: Box) => new THREE.Vector4(g.x, -g.y, g.half, g.n);

export async function beach({
  canvas,
  onStopped,
  onReady,
  onFailed,
}: SceneOptions): Promise<Scene> {
  const loader = new THREE.TextureLoader();
  const [[hn, hb], trees, [clear, dull, line, real, frontTex]] =
    await Promise.all([
      Promise.all([bedNear, bedBay].map(heights)),
      treesOn(bedBay),
      Promise.all(
        [back, dullSky, foamLine, chopPhoto, front].map((url) =>
          loader.loadAsync(url),
        ),
      ),
    ]);
  clear.anisotropy = dull.anisotropy = 4;
  line.wrapS = THREE.RepeatWrapping;
  real.wrapS = THREE.RepeatWrapping;

  const paint = painter({ canvas, onFailed }),
    { renderer } = paint;
  const soft = noise(),
    water = ocean(renderer),
    pass = passes(renderer);
  const blank = () => floatTex(new Float32Array(16), 2);
  const U = {
    uBedN: { value: heightTex(hn, 512) },
    uBedB: { value: heightTex(hb, 512) },
    uNoise: { value: soft },
    uSN0: { value: blank() },
    uSN1: { value: blank() },
    uAN0: { value: blank() },
    uAN1: { value: blank() },
    uSB0: { value: blank() },
    uSB1: { value: blank() },
    uAB0: { value: blank() },
    uAB1: { value: blank() },
    uSea: { value: heightTex(new Float32Array(8), 2, true) },
    uSwellW: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uRaised: { value: 1 },
    uBoxN: { value: box(SPOT.near) },
    uBoxB: { value: box(SPOT.bay) },
    uTide: { value: 2.8 },
    uSwell: { value: 1 },
    uTime: { value: 0 },
    uChopScale: { value: 1 },
    uWind: { value: 5 },
    uGust: { value: 6 },
    uOpen: { value: 0.3 },
    uShort: { value: 1 },
    uWetTop: { value: 4 },
    uWindDir: { value: new THREE.Vector2(1, 0) },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color(1, 1, 1) },
    uAmb: { value: new THREE.Color(1, 1, 1) },
    uFog: { value: new THREE.Color(0.7, 0.75, 0.8) },
    uCloud: { value: 0.5 },
    uDay: { value: 1 },
    uHaze: { value: 0.3 },
    uRain: { value: 0 },
    uEye: { value: new THREE.Vector3() },
    uFan: { value: new THREE.Vector2() },
    uR0: { value: 1.5 },
    uRk: { value: 9 },
    uFroth: { value: froth() },
    uSurf: { value: null as THREE.Texture | null },
    uSurfFoam: { value: null as THREE.Texture | null },
    uSurfAt: { value: new THREE.Vector4() },
    uSurfSize: { value: new THREE.Vector4() },
    uPlate: { value: clear },
    uDull: { value: dull },
    uGrey: { value: 0 },
    uLow: { value: 0 },
    uLine: { value: line },
    uReal: { value: real },
    uShot: {
      value: new THREE.Vector3(
        rad(SPOT.photo.yaw),
        SPOT.photo.focal / SPOT.photo.w,
        0,
      ),
    },
    uTA: { value: water.A },
    uTB: { value: water.B },
    uTile: { value: new THREE.Vector2(24, 5) },
    uMss: { value: 0.03 },
    uFront: { value: frontTex },
    uGrade: { value: new THREE.Vector4(1, 1, 1, 0) },
    uStand: { value: 0.8 },
    uBreak: { value: 0.2 },
    uPix: { value: new THREE.Vector2(0.001, 0.001) },
    uInv: { value: new THREE.Matrix4() },
    uCapN: { value: 16000 },
  };
  const mat = (
    v: string,
    f: string,
    extra: THREE.ShaderMaterialParameters["uniforms"] = {},
    opt: THREE.ShaderMaterialParameters = {},
  ) =>
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: COMMON + v,
      fragmentShader: COMMON + f,
      uniforms: { ...U, ...extra },
      ...opt,
    });

  const scene = new THREE.Scene();
  const add = (m: THREE.Mesh, order: number) => {
    m.frustumCulled = false;
    m.renderOrder = order;
    scene.add(m);
    return m;
  };
  add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      mat(QUAD_V, BACK_F, {}, { depthTest: false, depthWrite: false }),
    ),
    0,
  );

  const RINGS = 440,
    SPOKES = 340;
  const wg = new THREE.BufferGeometry();
  {
    const v: number[] = [],
      ix: number[] = [];
    for (let r = 0; r <= RINGS; r++)
      for (let s = 0; s <= SPOKES; s++) v.push(r / RINGS, s / SPOKES - 0.5, 0);
    for (let r = 0; r < RINGS; r++)
      for (let s = 0; s < SPOKES; s++) {
        const a = r * (SPOKES + 1) + s,
          b = a + SPOKES + 1;
        ix.push(a, a + 1, b, a + 1, b + 1, b);
      }
    wg.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    wg.setIndex(ix);
  }
  add(
    new THREE.Mesh(
      wg,
      mat(WATER_V, WATER_F, {}, { side: THREE.DoubleSide, transparent: true }),
    ),
    3,
  );

  {
    const n = U.uCapN.value,
      g = new THREE.InstancedBufferGeometry(),
      seeds = new Float32Array(n * 4);
    let seed = 5;
    for (let i = 0; i < seeds.length; i++)
      seeds[i] = (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0],
        3,
      ),
    );
    g.setIndex([0, 1, 2, 1, 3, 2]);
    g.setAttribute("aCap", new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = n;
    add(
      new THREE.Mesh(
        g,
        mat(
          CAPS_V,
          CAPS_F,
          {},
          { side: THREE.DoubleSide, transparent: true, depthWrite: false },
        ),
      ),
      4,
    );
  }

  add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      mat(
        QUAD_V,
        FRONT_F,
        {},
        { depthTest: false, depthWrite: false, transparent: true },
      ),
    ),
    6,
  );

  const camera = new THREE.PerspectiveCamera();
  const shallows = surf(SPOT.surf, pass, COMMON, U, (x, y) =>
    at(SPOT.near, hn, x, y),
  );
  const eye = webcam(paint, soft);
  let frame = { l: -1, r: 1, up: 1 };
  function size(H: number) {
    const w = canvas.clientWidth || 640,
      h = canvas.clientHeight || 360,
      W = Math.round((H * w) / h);
    if (!eye.size(W, H)) return false;
    const f = SPOT.photo,
      c = crop(f.frame, w / h),
      n = 0.4,
      l = (c.x0 - f.w / 2) / f.focal,
      r = (c.x1 - f.w / 2) / f.focal,
      t = (f.horizon - c.y0) / f.focal,
      b = (f.horizon - c.y1) / f.focal;
    camera.projectionMatrix.makePerspective(
      l * n,
      r * n,
      t * n,
      b * n,
      n,
      45000,
    );
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    frame = { l, r, up: t - b };
    return true;
  }

  // ------------------------------------------------------------ the sea
  const worker = new Worker(new URL("./solver.worker.ts", import.meta.url), {
    type: "module",
  });
  const small = (g: Box, h: Float32Array, by: number): Grid => {
    const n = g.n / by,
      step = (2 * g.half) / n;
    return {
      n,
      step,
      x0: g.x - g.half + step / 2,
      y0: g.y + g.half - step / 2,
      bed: shrink(h, g.n, by),
    };
  };
  const grids = {
    near: small(SPOT.near, hn, 2),
    bay: { ...small(SPOT.bay, hb, 2), trees: shrink(trees, SPOT.bay.n, 2) },
  };
  worker.postMessage({ grids });
  let job = 0,
    trains: Train[] = [],
    cond: Sea | null = null,
    solved: Solved["out"] | null = null,
    waiting: { c: Sea; trains: Train[] } | null = null,
    blown: Float32Array = new Float32Array(1),
    raised: Spectrum | null = null;

  /** A swell from far away, 0 at 11 seconds and 1 at 15: long level crests, all running one way. */
  const clean = (t: number) => clamp((t - 11) / 4, 0, 1);
  /** The swells, each spread over a few periods and directions as real ones are; the solver takes eight waves. */
  function trainsOf(c: Sea): Train[] {
    const list = c.swells
      .filter((s) => s.h >= 0.04)
      .sort((a, b) => b.h - a.h)
      .slice(0, 3);
    if (!list.length) list.push({ h: 0.04, t: 6, from: SPOT.facing });
    const share = [[8], [5, 3], [4, 2, 2]][list.length - 1];
    return list.flatMap((s, k) => {
      const n = share[k],
        wild = clamp((11 - s.t) / 6, 0, 1), // a young, short swell is the more confused
        own = Array.from({ length: n }, (_, i) => {
          const q = ((i + 0.5) / n) * 2 - 1,
            way = rad(
              s.from +
                180 +
                (hash(i * 7 + k * 31 + 5) - 0.5) *
                  (24 + 56 * wild - 16 * clean(s.t)),
            );
          return {
            w: (2 * Math.PI) / (s.t * (1 - (0.12 + 0.16 * wild) * q)),
            dir: [Math.sin(way), Math.cos(way)] as [number, number],
            a: Math.exp(-1.2 * q * q),
            ph: hash(i * 3 + n + k * 17) * 6.283,
          };
        }),
        e = own.reduce((v, t) => v + (t.a * t.a) / 2, 0);
      return own.map((t) => ({ ...t, a: (t.a * s.h) / 4 / Math.sqrt(e) }));
    });
  }
  /**
   * The wind's own sea off the beach. The forecast has it out in the bay; close
   * in it has only had the water it crossed to grow on, so it is lower and shorter.
   */
  function raise(c: Sea): Spectrum {
    const own = windSea(c.wind, c.fetch);
    return spectrum({
      h: Math.max(U.uChopScale.value * windAt(SPOT.water), 0.03),
      t: clamp(Math.min(c.chop?.t ?? own.t, own.t), 0.8, 5),
      to: rad(-(c.chop?.from ?? c.from)),
      depth: 4,
      wind: c.wind * 0.75 + c.gust * 0.25,
    });
  }
  worker.onmessage = ({ data }: MessageEvent<Solved>) => {
    if (data.id !== job || !waiting) return;
    const put = (u: { value: THREE.Texture }, t: THREE.Texture) => {
      u.value.dispose();
      u.value = t;
    };
    const { near, bay } = data.out,
      n = grids.near.n,
      m = grids.bay.n;
    put(U.uSN0, floatTex(near.S[0], n));
    put(U.uSN1, floatTex(near.S[1], n));
    put(U.uAN0, floatTex(near.A[0], n));
    put(U.uAN1, floatTex(near.A[1], n));
    put(U.uSB0, floatTex(bay.S[0], m));
    put(U.uSB1, floatTex(bay.S[1], m));
    put(U.uAB0, floatTex(bay.A[0], m));
    put(U.uAB1, floatTex(bay.A[1], m));
    put(U.uSea, heightTex(data.sea, m, true));
    blown = data.sea;
    trains = waiting.trains;
    solved = data.out;
    cond = waiting.c;
    match(cond);
    raised = raise(cond);
    water.set(raised);
    U.uTile.value.set(raised.A.length, raised.B.length);
    U.uMss.value = raised.mss;
    U.uRaised.value = raised.h;
    light(cond);
    settle();
  };
  /** How far the wind has blown over water before it reaches the water in view. */
  function fetchAt(c: Conditions) {
    const g = grids.bay,
      r = rad(c.from);
    let { x, y } = SPOT.water,
      f = 0;
    for (; f < 1e5; f += 60) {
      x += Math.sin(r) * 60;
      y += Math.cos(r) * 60;
      const i = (x - g.x0) / g.step,
        j = (g.y0 - y) / g.step;
      if (i < 0 || j < 0 || i >= g.n || j >= g.n) return 1e5;
      if (g.bed[(j | 0) * g.n + (i | 0)] > c.tide + 1) break;
    }
    return Math.max(f, 150);
  }
  /**
   * How tall the swell and the wind's sea stand off this beach. The page's own
   * height is the whole sea; the parts say how it divides.
   */
  function off(c: Sea) {
    const swells = Math.hypot(...c.swells.map((s) => s.h)),
      wind = c.chop?.h ?? windAt(SPOT.open),
      all = Math.hypot(swells, wind) || 1,
      beach = c.beach ?? all;
    return { swell: (beach * swells) / all, chop: (beach * wind) / all };
  }
  /** Scale what was solved to that. */
  function match(c: Sea) {
    const open = windAt(SPOT.open),
      want = off(c),
      long = c.swells.reduce((e, s) => e + s.h ** 2 * clean(s.t), 0),
      all = c.swells.reduce((e, s) => e + s.h ** 2, 0);
    U.uSwell.value = clamp(
      (1.3 * want.swell) / Math.max(swellNow(), 0.01), // as tall as in the photo and the video
      0,
      14,
    );
    U.uChopScale.value = clamp(want.chop / Math.max(open, 0.02), 0, 4);
    U.uOpen.value = open * U.uChopScale.value;
    U.uShort.value = 1 - (0.8 * long) / Math.max(all, 1e-6);
  }
  function light(c: Sea) {
    const s = sunAt(c.time, SPOT.lat, SPOT.lon),
      el = s.el,
      day = clamp((el + 5) / 13.5, 0, 1),
      low = clamp(1 - el / 8.5, 0, 1),
      cl = c.cloud;
    U.uSun.value.set(
      Math.sin(rad(s.az - SPOT.turn)) * Math.cos(rad(el)),
      Math.sin(rad(el)),
      -Math.cos(rad(s.az - SPOT.turn)) * Math.cos(rad(el)),
    );
    U.uSunCol.value.setScalar(
      clamp((el + 0.5) / 4, 0, 1) * clamp(1.25 - cl, 0, 1),
    );
    U.uDay.value = 0.012 + 0.99 * day ** 1.5;
    U.uCloud.value = cl;
    U.uAmb.value.setRGB(
      1 - 0.22 * cl * cl,
      1 - 0.22 * cl * cl,
      1 - 0.22 * cl * cl,
    );
    const grey = clamp((cl - 0.7) / 0.18, 0, 1),
      dusk = low * (1 - grey) * day,
      sun = lowSun(el),
      d = sun.bright * (1 + 0.3 * grey);
    U.uGrey.value = grey * grey * (3 - 2 * grey);
    U.uLow.value = sun.low;
    U.uGrade.value.set(
      (1 + 0.05 * dusk) * d,
      (1 - 0.06 * dusk) * d,
      (1 - 0.2 * dusk) * d,
      clamp((cl - 0.4) * 0.5, 0, 0.2) + 0.15 * (1 - day),
    );
    U.uRain.value = clamp(c.rain / 2.5, 0, 1);
    U.uHaze.value =
      clamp(1 - (c.vis - 1000) / 23000, 0.12, 1) * 0.7 + 0.3 * U.uRain.value;
    U.uWind.value = c.wind;
    U.uGust.value = c.gust;
    U.uTide.value = c.tide + 0.12; // breaking waves pile a little water up against the beach
    // How hard the wind blows against the waves, and how tall a wave can stand
    // in a given depth (Weggel, 1972). Wind off the land holds waves up; wind behind them breaks them in deeper water.
    const toSea = Math.cos(rad(c.from + 180 - SPOT.facing)),
      H0 = Math.max(0.1, c.beach ?? c.hs * 0.5),
      // what counts is the wind's speed beside the breaking wave's own (Feddersen and others, 2023)
      against = clamp((toSea * c.wind) / Math.sqrt(2 * 9.81 * H0), -1, 1),
      Tp = Math.max(2.5, c.tp);
    const wa = 43.75 * (1 - Math.exp(-19 * SPOT.slope)),
      wb = 1.56 / (1 + Math.exp(-19.5 * SPOT.slope));
    U.uStand.value =
      clamp(wb - (wa * H0) / (9.81 * Tp * Tp), 0.7, 1.4) * (1 + 0.15 * against);
    U.uBreak.value = 0.2 * (1 + 0.2 * against);
    const w = rad(c.from + 180);
    U.uWindDir.value.set(Math.sin(w), -Math.cos(w));
    eye.U.uNight.value = clamp(1 - day * 3.2, 0, 1);
    eye.U.uRainy.value = U.uRain.value;
    eye.U.uSalt.value = 0.6;
    const off = rad(
      clamp(((s.az - SPOT.turn - SPOT.photo.yaw + 540) % 360) - 180, -80, 80),
    );
    eye.U.uGlare.value.set(
      (Math.tan(off) - frame.l) / (frame.r - frame.l),
      1 + (Math.tan(rad(clamp(el, 0, 60))) - frame.up * 0.35) / frame.up,
    );
    eye.cut();
  }
  /** Height of the wind's sea at a place, as the solver has it. */
  function windAt({ x, y }: { x: number; y: number }) {
    const g = grids.bay,
      i = clamp(Math.round((x - g.x0) / g.step), 0, g.n - 1),
      j = clamp(Math.round((g.y0 - y) / g.step), 0, g.n - 1);
    return blown[(j * g.n + i) * 2] ?? 0;
  }
  /** How tall the swell stands off the beach as solved, metres. */
  function swellNow() {
    if (!solved || !cond) return 1;
    const g = grids.near,
      hs = (x: number, y: number) => {
        const i = clamp(Math.round((x - g.x0) / g.step), 0, g.n - 1),
          j = clamp(Math.round((g.y0 - y) / g.step), 0, g.n - 1),
          c = (j * g.n + i) * 4;
        let e = 0;
        for (const q of [0, 1])
          for (let m = 0; m < 4; m++) e += solved!.near.A[q][c + m] ** 2 / 2;
        return 4 * Math.sqrt(e);
      };
    let e = 0,
      n = 0;
    for (let a = 0; a < 6; a++) {
      const X = SPOT.water.x + a * 25,
        Y = SPOT.water.y - 60 + a * 25;
      e += Math.min(
        hs(X, Y),
        0.6 * Math.max(0, cond!.tide - at(SPOT.near, hn, X, Y)),
      );
      n++;
    }
    return e / n;
  }

  // ------------------------------------------------------------ each frame
  let T = 100,
    first = true,
    warming = 0;
  /** The scene's clock at time t. */
  function moment(t: number) {
    U.uTime.value = eye.U.uT.value = t;
    trains.forEach((w, i) =>
      U.uSwellW.value[i >> 2].setComponent(
        i & 3,
        (w.w * t + w.ph) % (2 * Math.PI),
      ),
    );
  }
  function run(dt: number) {
    T += dt;
    shallows.run(dt, (ago) => moment(T - ago));
    moment(T);
  }
  /**
   * Let the waves find their shape and break before anyone sees them: a little
   * in each frame, so that the page stays usable, and no longer than a reader waits.
   */
  function settle() {
    cancelAnimationFrame(warming);
    moment(T);
    shallows.start();
    let left = WARM;
    const began = performance.now();
    const on = () => {
      for (let i = 0; i < 3 && left > 0; i++, left--) run(0.2);
      if (performance.now() - began > PATIENCE) left = 0;
      warming = left > 0 ? requestAnimationFrame(on) : 0;
      if (!warming) frames.draw();
    };
    warming = requestAnimationFrame(on);
  }
  function step(dt: number) {
    if (!cond || !raised || !eye.pic) return;
    const c = SPOT.camera,
      y = Math.max(c.high, cond.tide + 1.2),
      yaw = rad(SPOT.photo.yaw),
      a0 = Math.atan(frame.l),
      a1 = Math.atan(frame.r);
    camera.position.set(c.x, y, -c.y);
    camera.rotation.set(0, -yaw, 0, "YXZ");
    camera.updateMatrixWorld();
    U.uEye.value.copy(camera.position);
    U.uFan.value.set(yaw + (a0 + a1) / 2, a1 - a0 + 0.12);
    const high = y - cond.tide;
    U.uR0.value = Math.max(1.2, high * 1.6);
    U.uRk.value = Math.log(26000 / U.uR0.value);
    U.uInv.value
      .copy(camera.matrixWorld)
      .multiply(camera.projectionMatrixInverse);
    U.uPix.value.setScalar(frame.up / eye.pic.height);
    run(dt);
    U.uShot.value.z = 0.012 * Math.sin(T * 0.004);
    water.draw(T, pass);
    renderer.setRenderTarget(eye.pic);
    renderer.clear();
    renderer.render(scene, camera);
    if (eye.draw(pass) && first) {
      first = false;
      onReady();
    }
  }
  const frames = clock({
    canvas,
    onStopped,
    ready: () => cond !== null && !warming,
    size,
    step,
  });
  return {
    set(given) {
      const turned = {
          ...given,
          from: given.from - SPOT.turn,
          swells: given.swells.map((s) => ({ ...s, from: s.from - SPOT.turn })),
          chop: given.chop && {
            ...given.chop,
            from: given.chop.from - SPOT.turn,
          },
        },
        c = { ...turned, fetch: fetchAt(turned) };
      waiting = { c, trains: trainsOf(c) };
      worker.postMessage({
        id: ++job,
        tide: c.tide,
        trains: waiting.trains,
        wind: c.wind,
        from: c.from,
      });
    },
    rest: frames.rest,
    stop() {
      frames.stop();
      cancelAnimationFrame(warming);
      worker.terminate();
      water.dispose();
      shallows.stop();
      eye.dispose();
      for (const u of Object.values(U))
        if (u.value instanceof THREE.Texture) u.value.dispose();
      paint.stop();
    },
  };
}
