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
  LOW_SUN,
  QUAD_V,
  clamp,
  clock,
  crop,
  hash,
  lowSun,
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
import type { Grid, Solved, Train } from "./solver.worker";

interface Box {
  x: number;
  y: number;
  half: number;
  n: number;
}
interface Chop {
  kx: number;
  kz: number;
  w: number;
  a: number;
  ph: number;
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
  foam: { x: 420, y: -170, half: 640 },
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
const halfFloat = THREE.DataUtils.toHalfFloat;
function heightTex(h: Float32Array, n: number) {
  const t = new THREE.DataTexture(
    Uint16Array.from(h, halfFloat),
    n,
    n,
    THREE.RedFormat,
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
uniform vec4 uChop[8];             // kx, kz, phase, amplitude share
uniform vec4 uBoxN, uBoxB;         // centre x, centre z, half, n
uniform sampler2D uTA, uTB; uniform vec2 uTile; uniform float uMss; uniform float uTide, uSwell, uTime, uChopScale, uWind, uWetTop;
uniform vec2 uWindDir;             // the way it blows, x east z south
uniform vec3 uSun, uSunCol, uAmb, uFog;
uniform float uCloud, uDay, uHaze, uRain, uGust;
uniform sampler2D uPlate, uDull; uniform float uGrey; uniform vec3 uShot;      // yaw the photo looks along, its focal length in photo widths, drift of the clouds
uniform vec4 uGrade; uniform float uStand, uAgainst;
vec3 lin(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }
${LOW_SUN}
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

struct Sea { vec3 d; float brk; float psi; float depth; float env; };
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
  float env = length(vec2(re, im)) * mix(0.35, 2.65, clamp(0.62 * n1 + 0.38 * n3, 0.0, 1.0));
  float psi = atan(im, re) + 4.6 * (n1 - 0.5) + 2.6 * (n3 - 0.5);
  psi = mod(psi + 3.14159, 6.28318) - 3.14159;
  // a wave stands no higher than the water under it lets it
  float big = sqrt(dot(A0, A0) + dot(A1, A1));
  float lim = 0.5 * uStand * max(d + 0.22 * min(big, 2.0), 0.0) + 0.02;
  float over = env / lim;
  float brk = smoothstep(0.50, 0.86, over);
  float e = lim * (1.0 - exp(-over * (1.0 + 0.35 * over)));
  float steep = clamp(e / max(d, 0.4) * 1.9, 0.0, 0.8);
  float ps = psi + 0.55 * brk * (1.0 - cos(psi));
  float c1 = cos(ps);
  float shape = c1 + steep * 0.42 * (2.0 * c1 * c1 - 1.0) - steep * 0.12;
  o.d = vec3(0.0, e * shape, 0.0);
  // wind chop on top
  float hs = texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).r * uChopScale;
  hs = min(hs, 0.45 * max(d, 0.0)) * (1.0 - 0.55 * brk);
  float gustPatch = 0.75 + 0.5 * n2((p - uWindDir * uWind * uTime) * 0.0013);
  for (int i = 0; i < 8; i++) {
    vec4 c = uChop[i];
    float k = length(c.xy);
    float vis = smoothstep(2.0, 4.5, 6.2832 / k / reach);
    if (vis <= 0.0) continue;
    float a = c.w * hs * gustPatch * vis;
    float ph = dot(c.xy, p) - c.z;
    float sn = sin(ph);
    o.d.y += a * (cos(ph) + 0.5 * a * k * cos(2.0 * ph));
    o.d.xz -= 0.8 * a * sn * c.xy / k;
  }
  o.d.y += e * brk * max(c1, 0.0) * (0.9 * (n2(p * 0.055 + uTime * 0.02) - 0.5) + 0.7 * (n2(p * 0.19 - uTime * 0.05) - 0.5));   // an uneven, crumbling crest
  o.brk = brk; o.psi = psi; o.depth = d; o.env = e;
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
  vW = vec3(p.x, uTide, p.y) + s.d;
  vI = vec4(s.brk, s.psi, s.depth, s.env);
  vReach = reach;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const WATER_F = /* glsl */ `
in vec3 vW; in vec3 vN; in vec4 vI; in float vReach;
uniform vec3 uEye; uniform sampler2D uFoam, uFroth, uLine, uReal; uniform vec4 uBoxF;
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
  float rough = clamp(uWind / 12.0, 0.06, 1.3);
  vec2 w = uWindDir; mat2 wr = mat2(w.x, w.y, -w.y, w.x); vec2 pw = p * wr;
  float near = exp(-dist / 160.0), mid = exp(-dist / 700.0);
  float young = texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).r * uChopScale;     // height of the chop here, metres
  float gustP = 0.55 + 0.9 * n2(pw * vec2(0.0014, 0.0034) - vec2(uTime * 0.010, 0.0));          // gusts darken the water as they cross it
  const mat2 R2 = mat2(0.970, 0.242, -0.242, 0.970);
  vec4 ta = texture(uTA, p / uTile.x), tb = texture(uTA, (R2 * p) / (uTile.x * 1.37) + 0.31);
  vec2 q0 = p + (ta.yz + transpose(R2) * tb.yz) * 0.16; vec4 tc = texture(uTB, q0 / uTile.y), td = texture(uTB, (R2 * q0) / (uTile.y * 1.29) + 0.17);
  float am = mix(0.72, 1.22, clamp(gustP - 0.55, 0.0, 1.0)) * smoothstep(0.0, 0.5, depth) * (1.0 - 0.5 * vI.x);
  vec2 g = ((ta.yz + transpose(R2) * tb.yz * 0.85) * 0.66 + (tc.yz + transpose(R2) * td.yz * 0.9) * 0.72 * (0.4 + n2(p * 0.19 - w * uTime * 0.05))) * am * 1.7;
  vec3 N = normalize(vec3(vN.x * 4.0, vN.y, vN.z * 4.0) + vec3(-g.x, 0.0, -g.y));
  // seen from low down, the faces that lean toward the eye fill most of the view
  vec3 toEye = normalize(vec3(V.x, 0.0, V.z));
  float lean = dot(N, toEye);                                                           // a face turned to the eye shows the water, a back the sky
  N = normalize(N + toEye * (0.035 + 0.10 * rough * gustP) * mix(1.0, 0.75, near));
  if (dot(N, V) < 0.03) N = normalize(N + V * (0.04 - dot(N, V)));
  float nv = clamp(dot(N, V), 0.0, 1.0);
  float sg = sqrt(uMss) * am * mix(0.40, 0.62, smoothstep(30.0, 250.0, dist)), fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * sg)) / (1.0 + 22.7 * pow(sg, 1.5));
  vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.05 + 0.9 * sg;
  float lod = mix(5.2, 3.2, near);
  vec3 sky = plate(plateUv(R), lod); sky *= mix(vec3(0.60, 0.92, 1.10), vec3(1.05), uGrey);   // haze and unseen cloud take the blue down

  // real glitter and streaks from the photo, scaled with distance as they are there, and always changing
  vec3 fw = vec3(sin(uShot.x), 0.0, -cos(uShot.x)); vec3 rt = vec3(-fw.z, 0.0, fw.x);
  float az = dot(-V, rt) / max(dot(-V, fw), 0.1), lr = log(dist);
  float real = 0.0;
  for (int k = 0; k < 2; k++) {
    float t = uTime / 2.4 + float(k) * 0.5, n = floor(t), f = t - n, ww = 1.0 - abs(2.0 * f - 1.0);
    vec2 P = p - uEye.xz - w * (f - 0.5) * 2.2 * min(uWind / 6.0, 1.3); float rr = length(P), vv = (3.2 / rr * 1500.0 - 2.0) / 432.0;
    real += ww * (min(texture(uReal, vec2(dot(P, rt.xz) / max(dot(P, fw.xz), 1.0) * 1.12 + fract(n * 0.754 + float(k) * 0.37), 1.0 - vv)).r, 0.50) - 0.425) * smoothstep(1.0, 0.75, vv);
  }
  real *= 1.35 * clamp(0.35 + 0.8 * rough, 0.3, 1.15) * mix(0.55, 1.0, smoothstep(0.02, 0.22, young + 0.35 * vI.w));

  float light = dot(uAmb, vec3(0.3333)) * mix(1.0, 0.82, uGrey);
  vec3 deep = mix(vec3(0.022, 0.050, 0.082), vec3(0.100, 0.112, 0.094), smoothstep(9.0, 0.8, vI.z));   // greener and sandier in the shallows
  float crest = clamp((vW.y - uTide) / max(vI.w, 0.25), 0.0, 1.0);
  deep += vec3(0.050, 0.060, 0.030) * crest * crest * smoothstep(0.10, 0.5, vI.w);
  deep = mix(deep, vec3(0.20, 0.185, 0.16), exp(-depth * 3.0) * 0.75);
  vec3 c = mix(deep * light, sky, clamp(fr, 0.0, 0.88));
  c *= mix(1.0, 0.87, clamp((gustP - 0.8) * rough * 1.6, 0.0, 1.0));
  c *= exp(real * smoothstep(0.5, 3.5, uWind) * mix(2.2, 1.4, near) * smoothstep(0.007, 0.030, (uEye.y - uTide) / dist) - 0.03);

  c *= exp(clamp(-lean * 2.3, -0.42, 0.55) * vec3(0.85, 0.92, 1.12) * smoothstep(900.0, 120.0, dist));

  // the surf
  vec2 fu = (p - uBoxF.xy) / (2.0 * uBoxF.z) + 0.5, ed = abs(fu - 0.5);
  float inF = smoothstep(0.5, 0.47, max(ed.x, ed.y));
  vec4 fm = texture(uFoam, fu);
  float psi = vI.y, along = az * dist;
  // a line of white water from the photo: laid along the crest, and through the wave from its toe to the foam behind it
  float skew = n2(vec2(along * 0.055, uTime * 0.03)) - 0.5, jag = n2(vec2(along * 0.21, uTime * 0.11 + 0.4)) - 0.5;
  float ll = texture(uLine, vec2(along / 19.0 + uTime * 0.021, clamp(0.60 - psi * 0.17, 0.02, 0.98))).r;
  float crumb = texture(uFroth, vec2(along / 5.5, psi * 0.35 + uTime * 0.10)).r * 0.6 + n2(vec2(along * 0.47, psi * 0.30 + uTime * 0.23)) * 0.6 - 0.1;
  float patchy = n2(vec2(along * 0.010, uTime * 0.013) + p * 0.003) + 0.45 * skew + 0.30 * jag;
  // Spilling waves crumble from the top. Wind behind them (uAgainst below 0) knocks them over early and all along;
  // wind in their face holds them up, so fewer break at a time and the white stays near the crest.
  float wide = mix(1.05, 0.50, clamp(uAgainst, 0.0, 1.0)) + 0.7 * jag + 0.5 * skew;
  float some = smoothstep(0.0, 0.20, patchy + 0.10 * vI.x - mix(0.20, 0.42, clamp(uAgainst * 0.5 + 0.5, 0.0, 1.0)));
  // tumbling water is lumps the size of a fist to a football, lit on top and dark beneath
  // (sizes are as seen: two scales, blended by distance, so that none is stretched along the line of sight)
  float high = vW.y - uTide, up = high + (uEye.y - uTide) * lr, oct = lr * 2.0, o0 = floor(oct), mixO = smoothstep(0.25, 0.75, oct - o0);
  vec4 l0 = lumps(vec2(az * exp(o0 * 0.5), up)), l1 = lumps(vec2(az * exp((o0 + 1.0) * 0.5), up)), lm = mix(l0, l1, mixO);
  float rough3 = lm.x;
  float front = vI.x * smoothstep(-wide - 0.10, -wide + 0.12, psi + 0.9 * (rough3 - 0.5)) * smoothstep(0.75, 0.15, psi + 1.3 * (rough3 - 0.5)) * some;
  float back = vI.x * smoothstep(-3.1, -0.6, psi) * step(psi, 0.6);
  float old = mix(back * 0.5, fm.g, inF);
  float lace = texture(uFroth, p / 11.0 + n2(p * 0.031) * 0.06).r * 0.5 + texture(uFroth, p / 4.3 + 0.2).r * 0.5;
  float f = smoothstep(0.22, 0.52, front * (0.45 + 1.10 * rough3 + 0.25 * ll));
  // what a broken wave leaves behind it: a net of foam that opens and goes
  float left = clamp(old * (0.7 + 0.9 * smoothstep(0.15, 0.6, vI.w)), 0.0, 1.0);
  f = max(f, smoothstep(0.98 - 0.62 * left, 1.12 - 0.55 * left, 0.25 + lace) * 0.70 * smoothstep(0.02, 0.15, left));
  // the last run up the sand: a thin broken line, and lace left behind it
  float wob = n2(vec2(along * 0.021, uTime * 0.02)) - 0.5, fine = n2(vec2(along * 0.33, uTime * 0.09)) * 0.6 + n2(vec2(along * 0.95, uTime * 0.13)) * 0.4;
  float lip = smoothstep(0.050 + 0.05 * wob, 0.012, depth - 0.02 * fine) * smoothstep(0.30, 0.60, fine + 0.55 * wob);
  float trail = smoothstep(0.24, 0.05, depth) * smoothstep(0.46, 0.78, lace + 0.5 * wob);
  f = max(f, max(lip * 0.85, trail * 0.5) * smoothstep(0.02, 0.12, vI.w + 0.03));
  float shade = clamp(0.66 + 2.6 * (rough3 - 0.5) + 4.2 * lm.y, 0.0, 1.0);
  vec3 white = mix(vec3(0.13, 0.15, 0.16), vec3(0.92, 0.91, 0.89) * mix(1.0, 0.86, uGrey), shade) * light;
  c = mix(c, white, clamp(f, 0.0, 0.96));
  // the air between
  vec3 air = plate(vec2(plateUv(-V).x, 0.306), 4.0);
  c = mix(c, air, 1.0 - exp(-dist * mix(0.000018, 0.0005, uHaze * uHaze)));
  o = vec4(graded(c), clamp(max(smoothstep(0.0, 0.06, depth) * 0.92 + 0.08 * smoothstep(0.06, 0.4, depth), f * 0.9), 0.0, 1.0));
}`;

const FOAM_F = /* glsl */ `
in vec2 vUv; uniform sampler2D uPrev; uniform vec4 uBoxF; uniform float uDt; out vec4 o;
void main(){
  vec2 p = uBoxF.xy + (vUv - 0.5) * 2.0 * uBoxF.z;
  Sea s = seaAt(p, 30.0);
  vec2 was = texture(uPrev, vUv).rg;
  float front = s.brk * smoothstep(-0.75, -0.1, s.psi) * smoothstep(1.05, 0.45, s.psi) * smoothstep(0.10, 0.40, s.env);
  front *= 0.62 + 0.75 * n2(p * 0.011 + uTime * 0.004);
  float fresh = max(front, was.r * exp(-uDt / 1.3));
  float old = max(fresh * 0.95, was.g * exp(-uDt / 10.0));
  if (s.depth < -1.2) { fresh = 0.0; old = 0.0; }
  o = vec4(fresh, old, 0.0, 1.0);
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
  float U = mix(uWind, uGust, 0.6) * mix(0.85, 1.15, gust - 0.5);
  float size = (0.35 + 1.15 * s3 * s3 * s3) * clamp(uWind / 9.0, 0.5, 1.7) * mix(0.45, 1.0, smoothstep(0.08, 0.5, young)) ;
  float each = max(size * 2.2 * size * 0.9, 0.05);                                     // square metres of white in one
  float share = clamp(3.84e-6 * pow(U, 3.41), 0.0, 0.12) * smoothstep(0.05, 0.18, young);
  float q = pow(s1, 1.75), dens = uCapN / (0.5 * uFan.y * (R1 * R1 - R0 * R0)) * (1.0 / (1.75 * pow(max(s1, 1e-4), 0.75)));   // how thickly they are sown here
  float want = share / each / dens;
  float on = step(s4, want) * step(0.7, depth);
  float grow = smoothstep(0.0, 0.18, a) * smoothstep(1.0, 0.45, a);
  Sea s = seaAt(p, max(r * 0.02, 1.0));
  vec3 view = normalize(vec3(p.x - uEye.x, 0.0, p.y - uEye.z)), side = vec3(-view.z, 0.0, view.x);
  float px = r * uPix.y;                                                                // metres in one line of the picture
  float hgt = size * 0.36 * grow, wide = size * (1.0 + 0.8 * a) * (0.75 + 0.5 * abs(dot(side.xz, vec2(-uWindDir.y, uWindDir.x))));
  float show = min(1.0, hgt / (0.9 * px)) * min(1.0, 2.0 * wide / (1.2 * px));           // too small to fill a line: fainter instead
  hgt = max(hgt, 0.9 * px); wide = max(wide, 0.6 * px);
  vec3 W = vec3(p.x, uTide + s.d.y + 0.02, p.y) + side * position.x * wide + vec3(0.0, (position.y - 0.25) * hgt, 0.0);
  vQ = vec2(position.x, position.y); vL = vec4(show * on * smoothstep(0.0, 0.12, a), s3, a, s1); vD = r;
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
  if (v.y < -0.003) {
    // The sand that the photo's tide covered: the photo's tone, with ripples, pools and the sheen of water just gone.
    vec2 p = uEye.xz; float h = uTide, t = 0.0;
    for (int k = 0; k < 4; k++) { t = (uEye.y - h) / -v.y; p = uEye.xz + v.xz * t; h = mix(h, clamp(bedAt(p), uTide - 0.5, uTide + 4.0), 0.8); }
    float seen = smoothstep(0.0, 0.10, (u.x - 0.50) * 0.42 + (0.215 - u.y));       // where the photo shows the sand itself
    float up = max(h - uTide, 0.0), px = t * t / uEye.y * 0.0009;                    // metres down the beach in one line of the picture
    float broad = n2(p * vec2(0.0016, 0.0022) + 0.3), some = n2(p * 0.0061 + 0.1), rib = n2(vec2(dot(p, vec2(0.423, 0.906)) * 0.012, dot(p, vec2(0.906, -0.423)) * 0.11));
    float wet = exp(-up * 1.6), pool = smoothstep(0.56, 0.70, broad * 0.55 + some * 0.45 + 0.10 * wet) * smoothstep(2.6, 0.5, up);
    vec3 sand = plate(u, 5.5) * vec3(0.90, 0.84, 0.76), sheen = plate(vec2(u.x, 0.40), 4.5) * vec3(0.52, 0.60, 0.70);
    sand *= 0.86 + 0.34 * (some - 0.5) + 0.42 * (rib - 0.5) * exp(-px * 0.35);
    sand = mix(sand, sheen, clamp(0.20 * wet + 0.42 * pool * (0.7 + 0.6 * rib), 0.0, 0.8));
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

// What a cheap outdoor camera does to the picture.
const POST_F = /* glsl */ `
precision highp float; in vec2 vUv; uniform sampler2D uPic, uNoise; uniform vec2 uPx; uniform float uT, uGain, uWet, uNight, uRainy; out vec4 o;
float h1(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 tone(vec3 c){ return pow(clamp(c * uGain, 0.0, 1.0), vec3(1.0 / 2.2)); }
vec3 pic(vec2 u){ return tone(texture(uPic, u).rgb); }
void main(){
  vec2 u = vUv, c = u - 0.5;
 
  // salt and rain on the glass
  float blur = 0.0;
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    vec2 q = vec2(h1(vec2(fi, 3.1)), h1(vec2(fi, 7.7)));
    float r = 0.010 + 0.022 * h1(vec2(fi, 1.3));
    float on = step(fi, uWet * 9.0 - 0.5);
    vec2 dv = (vUv - q) * vec2(uPx.y / uPx.x, 1.0); float l = length(dv) / r;
    if (l < 1.0) { u -= dv * on * (1.0 - l * l) * 1.3; blur = max(blur, on * smoothstep(1.0, 0.5, l)); }
  }
  vec2 px = uPx;
  vec3 a = pic(u);
  vec3 s = (pic(u + vec2(px.x, 0)) + pic(u - vec2(px.x, 0)) + pic(u + vec2(0, px.y)) + pic(u - vec2(0, px.y))) * 0.25;
  if (blur > 0.0) { vec3 b = vec3(0); for (int k = 0; k < 8; k++) { float t = float(k) * 0.785; b += pic(u + vec2(cos(t), sin(t)) * px * 5.0); } a = mix(a, b / 8.0 * 1.04, blur * 0.85); s = a; }
  float y = dot(a, vec3(0.299,0.587,0.114)), ys = dot(s, vec3(0.299,0.587,0.114));
  y = y + (y - ys) * 0.35;                                  // sharpened in the camera
  vec2 cu = (floor(u / (px * 4.0)) + 0.5) * px * 4.0;       // colour kept at a quarter of the detail
  vec3 cc = mix(pic(cu), s, 0.45); vec3 chroma = (cc - dot(cc, vec3(0.299,0.587,0.114)));
  chroma = floor(chroma * 140.0 + 0.5) / 140.0 * mix(0.90, 0.25, uNight);
  vec2 bl = floor(vUv / (px * 8.0));                        // compression blocks, changing now and then
  float key = floor(uT / 2.0);
  float flat_ = 1.0 - smoothstep(0.0, 0.03, abs(y - ys));
  y += (h1(bl + key * 0.37) - 0.5) * 0.007 * flat_;
  y = mix(y, floor(y * 48.0 + 0.5) / 48.0, 0.15 * flat_);
  y += (h1(vUv * 913.0 + fract(uT) * 7.0) - 0.5) * mix(0.016, 0.10, uNight);
  vec3 r = vec3(y) + chroma;
  if (uRainy > 0.02) { vec2 q = vUv * vec2(640.0, 9.0) + vec2(vUv.y * 9.0, uT * 23.0); float d = h1(floor(q)); r += step(1.0 - 0.035 * uRainy, d) * 0.035 * (1.0 - abs(fract(q.x) - 0.5) * 2.0); }
  r *= 1.0 - 0.22 * pow(length(c) * 1.25, 3.2); r = r * 0.985 + 0.006;
  o = vec4(r, 1.0);
}`;
const floatTex = (d: Float32Array, n: number) => {
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
};
const box = (g: Box) => new THREE.Vector4(g.x, -g.y, g.half, g.n);

export async function beach({
  canvas,
  still,
  onReady,
}: SceneOptions): Promise<Scene> {
  const loader = new THREE.TextureLoader();
  const [[hn, hb], [clear, dull, line, real, frontTex]] = await Promise.all([
    Promise.all([bedNear, bedBay].map(heights)),
    Promise.all(
      [back, dullSky, foamLine, chopPhoto, front].map((url) =>
        loader.loadAsync(url),
      ),
    ),
  ]);
  clear.anisotropy = dull.anisotropy = 4;
  line.wrapS = THREE.RepeatWrapping;
  real.wrapS = THREE.RepeatWrapping;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "low-power",
  });
  renderer.autoClear = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const soft = noise(),
    water = tiles(renderer),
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
    uSea: { value: heightTex(new Float32Array(4), 2) },
    uSwellW: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uChop: {
      value: Array.from({ length: 8 }, () => new THREE.Vector4(1, 0, 0, 0)),
    },
    uBoxN: { value: box(SPOT.near) },
    uBoxB: { value: box(SPOT.bay) },
    uTide: { value: 2.8 },
    uSwell: { value: 1 },
    uTime: { value: 0 },
    uChopScale: { value: 1 },
    uWind: { value: 5 },
    uGust: { value: 6 },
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
    uFoam: { value: null as THREE.Texture | null },
    uFroth: { value: froth() },
    uBoxF: {
      value: new THREE.Vector4(SPOT.foam.x, -SPOT.foam.y, SPOT.foam.half, 1024),
    },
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
    uAgainst: { value: 0 },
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
  const foamRT = [0, 1].map(
    () =>
      new THREE.WebGLRenderTarget(1024, 1024, {
        type: THREE.UnsignedByteType,
        depthBuffer: false,
      }),
  );
  const uPrev = { value: null as THREE.Texture | null },
    uDt = { value: 0.05 };
  const foamMat = mat(
    QUAD_V,
    FOAM_F,
    { uPrev, uDt },
    { depthTest: false, depthWrite: false },
  );
  let pic: THREE.WebGLRenderTarget | null = null,
    frame = { l: -1, r: 1, up: 1 };
  const P = {
    uPic: { value: null as THREE.Texture | null },
    uNoise: { value: soft },
    uPx: { value: new THREE.Vector2() },
    uT: { value: 0 },
    uGain: { value: 1 },
    uWet: { value: 0 },
    uNight: { value: 0 },
    uRainy: { value: 0 },
  };
  const post = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: QUAD_V,
    fragmentShader: POST_F,
    uniforms: P,
    depthTest: false,
    depthWrite: false,
  });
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
    P.uPic.value = pic.texture;
    P.uPx.value.set(1 / W, 1 / H);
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
  const grids = { near: small(SPOT.near, hn, 2), bay: small(SPOT.bay, hb, 2) };
  worker.postMessage({ grids });
  let job = 0,
    trains: Train[] = [],
    chops: Chop[] = [],
    cond: Sea | null = null,
    solved: Solved["out"] | null = null,
    waiting: { c: Sea; trains: Train[]; chops: Chop[] } | null = null,
    ripples: Ripples | null = null;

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
                (hash(i * 7 + k * 31 + 5) - 0.5) * (24 + 56 * wild),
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
  function chopOf(c: Sea) {
    const U0 = c.wind,
      out: Chop[] = [],
      x = Math.min((9.81 * c.fetch) / (U0 * U0 + 0.01), 2.2e4);
    const T = clamp(c.chop?.t ?? (0.286 * Math.cbrt(x) * U0) / 9.81, 1.4, 4),
      from = c.chop?.from ?? c.from;
    let e = 0;
    for (let i = 0; i < 8; i++) {
      const t = T * [1.12, 1, 0.9, 0.78, 0.66, 0.55, 0.45, 0.36][i],
        w = (2 * Math.PI) / t,
        k = (w * w) / 9.81;
      const a = [0.7, 1, 0.9, 0.62, 0.45, 0.32, 0.22, 0.14][i],
        way = rad(from + 180 + (i % 2 ? -1 : 1) * (8 + 34 * hash(i + 40)));
      e += (a * a) / 2;
      out.push({
        kx: k * Math.sin(way),
        kz: -k * Math.cos(way),
        w,
        a,
        ph: hash(i + 9) * 6.283,
      });
    }
    out.forEach((o) => {
      o.a /= 4 * Math.sqrt(e);
    });
    return out;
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
    put(U.uSea, heightTex(data.sea, m));
    trains = waiting.trains;
    chops = waiting.chops;
    solved = data.out;
    cond = waiting.c;
    ripples = waves(
      cond.wind * 0.75 + cond.gust * 0.25,
      clamp(cond.fetch, 500, 1500),
      rad(cond.from),
      4,
    );
    U.uTile.value.set(ripples.LA, ripples.LB);
    U.uMss.value = ripples.mss;
    // the tiles are read with x the other way round here
    for (const o of [...ripples.A, ...ripples.B]) o.kx = -o.kx;
    match(cond);
    light(cond);
    if (still) settle();
    frames.draw();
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
   * Scale the solved swell and the chop to the forecast off this beach. The
   * page's own height is the whole sea; the parts say how it divides.
   */
  function match(c: Sea) {
    const { swell, chop } = measure(),
      sq = (v: number) => v * v,
      swells = Math.sqrt(c.swells.reduce((v, s) => v + sq(s.h), 0)),
      wind = c.chop?.h ?? chop,
      all = Math.hypot(swells, wind) || 1,
      beach = c.beach ?? all;
    U.uSwell.value = clamp(
      (beach * (swells / all)) / Math.max(swell, 0.01),
      0,
      14,
    );
    U.uChopScale.value = clamp(
      (beach * (wind / all)) / Math.max(chop, 0.02),
      0,
      3,
    );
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
      against = clamp((toSea * c.wind) / 11, -1, 1),
      H0 = Math.max(0.1, c.beach ?? c.hs * 0.5),
      Tp = Math.max(2.5, c.tp);
    const wa = 43.75 * (1 - Math.exp(-19 * SPOT.slope)),
      wb = 1.56 / (1 + Math.exp(-19.5 * SPOT.slope));
    U.uStand.value =
      clamp(wb - (wa * H0) / (9.81 * Tp * Tp), 0.7, 1.4) * (1 + 0.15 * against);
    U.uAgainst.value = against;
    const w = rad(c.from + 180);
    U.uWindDir.value.set(Math.sin(w), -Math.cos(w));
    // the camera opens up in poor light, as far as it can
    P.uGain.value = 1 + 5 * clamp(1 - day * 2.5, 0, 1);
    P.uNight.value = clamp(1 - day * 3.2, 0, 1);
    P.uRainy.value = U.uRain.value;
    P.uWet.value = U.uRain.value * 0.6;
  }
  /** What the simulated water does off the beach, from the solved fields. */
  function measure() {
    if (!solved || !cond) return { swell: 1, chop: 0 };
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
    return {
      swell: e / n,
      chop: Math.min(
        0.45,
        (0.0016 *
          Math.sqrt(
            Math.min((9.81 * cond.fetch) / (cond.wind ** 2 + 0.01), 2.2e4),
          ) *
          cond.wind ** 2) /
          9.81,
      ),
    };
  }

  // ------------------------------------------------------------ each frame
  let T = 100,
    fi = 0,
    first = true;
  function foam(dt: number) {
    T += dt;
    U.uTime.value = T;
    P.uT.value = T;
    trains.forEach((w, i) =>
      U.uSwellW.value[i >> 2].setComponent(
        i & 3,
        (w.w * T + w.ph) % (2 * Math.PI),
      ),
    );
    chops.forEach((o, i) =>
      U.uChop.value[i].set(o.kx, o.kz, (o.w * T + o.ph) % (2 * Math.PI), o.a),
    );
    uDt.value = dt;
    uPrev.value = foamRT[fi].texture;
    fi ^= 1;
    pass(foamMat, foamRT[fi]);
    U.uFoam.value = foamRT[fi].texture;
  }
  /** The foam that the waves have left, for a picture that does not move. */
  function settle() {
    for (let i = 0; i < 40; i++) foam(0.2);
  }
  function step(dt: number) {
    if (!cond || !ripples || !pic) return;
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
    U.uPix.value.setScalar(frame.up / pic.height);
    foam(dt);
    U.uShot.value.z = 0.012 * Math.sin(T * 0.004);
    water.draw(ripples, T, pass);
    renderer.setRenderTarget(pic);
    renderer.clear();
    renderer.render(scene, camera);
    pass(post, null);
    if (first) {
      first = false;
      onReady();
    }
  }
  const frames = clock({
    canvas,
    still,
    every: 62,
    ready: () => cond !== null,
    size,
    step,
  }); // a webcam's fifteen or so frames a second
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
      waiting = { c, trains: trainsOf(c), chops: chopOf(c) };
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
      worker.terminate();
      water.dispose();
      pic?.dispose();
      foamRT.forEach((t) => t.dispose());
      for (const u of Object.values(U))
        if (u.value instanceof THREE.Texture) u.value.dispose();
      renderer.dispose();
    },
  };
}
