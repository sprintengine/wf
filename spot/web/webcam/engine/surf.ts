/**
 * The water off a beach, worked out as it moves. The waves come in over the
 * seaward edge and the shallow water does the rest: they slow, steepen, crash,
 * catch each other up and run up the sand. The scheme is Stelling and
 * Duinmeijer's (2003) for shallow water, with Peregrine's (1967) term that keeps
 * a wave from steepening before it is ready to break, dropped where one is
 * breaking as Tonelli and Petti (2009) do, so that it falls into a rolling bore.
 */
import * as THREE from "three";
import { QUAD_V, type Pass } from "./sea";

/** World axes in the shaders: x east, z south. The sea is to the right of the grid and the sand to its left. */
export interface SurfBox {
  /** Where the grid's two axes meet, and the way out to sea, degrees. */
  x: number;
  y: number;
  facing: number;
  /** Cells and their size in metres, out to sea and along the beach. */
  n: readonly [number, number];
  cell: readonly [number, number];
}

const STEP = 0.04;

/** For any shader that draws the water: the surface, its flow and the foam at a place. */
export const SURF = /* glsl */ `
uniform sampler2D uSurf, uSurfFoam;  // height, flow out to sea, flow along, breaking; new white, old foam
uniform vec4 uSurfAt, uSurfSize;     // origin and the way out to sea; size in metres and one cell
vec2 surfUv(vec2 p){ p -= uSurfAt.xy; vec2 a = uSurfAt.zw; return vec2(dot(p, a), dot(p, vec2(-a.y, a.x))) / uSurfSize.xy; }
vec2 surfPlace(vec2 u){ u *= uSurfSize.xy; vec2 a = uSurfAt.zw; return uSurfAt.xy + a * u.x + vec2(-a.y, a.x) * u.y; }
float inSurf(vec2 u){
  vec2 far = (1.0 - u) * uSurfSize.xy;
  return step(0.0, u.x) * smoothstep(8.0, 60.0, far.x) * smoothstep(8.0, 90.0, far.y) * smoothstep(4.0, 30.0, u.y * uSurfSize.y);
}`;

const GRID = /* glsl */ `
uniform sampler2D uWas, uFloor; in vec2 vUv; out vec4 o;
const float G = 9.81, DT = ${STEP.toFixed(3)};
ivec2 size; ivec2 me;
ivec2 cl(ivec2 i){ return clamp(i, ivec2(0), size - 1); }
vec4 S(int x, int y){ return texelFetch(uWas, cl(me + ivec2(x, y)), 0); }
float D(int x, int y){ return uTide - texelFetch(uFloor, cl(me + ivec2(x, y)), 0).r; }
// The depth that flows through the side between two cells: the level upstream over the higher bed.
float through(float v, float e0, float d0, float e1, float d1){
  return max((v > 1e-4 ? e0 : v < -1e-4 ? e1 : max(e0, e1)) + min(d0, d1), 0.0);
}
`;

const START_F = /* glsl */ `
void main(){
  vec2 p = surfPlace(vUv); float d = uTide - texture(uFloor, vUv).r;
  float e = d > 0.0 ? clamp(swellAt(p), -0.3 * d, 0.3 * d) : -d;
  o = vec4(e, d > 0.05 ? -e * sqrt(9.81 / max(d, 0.3)) : 0.0, 0.0, 0.0);
}`;

// What pushes the water on this step.
const PUSH_F = /* glsl */ `
void main(){
  size = textureSize(uWas, 0); me = ivec2(gl_FragCoord.xy);
  vec4 c = S(0, 0), l = S(-1, 0), ll = S(-2, 0), r = S(1, 0), b = S(0, -1), t = S(0, 1), bb = S(0, -2), lt = S(-1, 1), rb = S(1, -1);
  float dc = D(0, 0), dl = D(-1, 0), dll = D(-2, 0), dr = D(1, 0), db = D(0, -1), dbb = D(0, -2), dt = D(0, 1);
  float hc = max(c.x + dc, 0.0), hl = max(l.x + dl, 0.0), hb = max(b.x + db, 0.0);
  vec2 cell = uSurfSize.zw * uSurfSize.xy;
  // out to sea
  float u = c.y, q0 = l.y * through(l.y, ll.x, dll, l.x, dl), q1 = u * through(u, l.x, dl, c.x, dc), q2 = r.y * through(r.y, c.x, dc, r.x, dr);
  float ql = 0.5 * (q0 + q1), qr = 0.5 * (q1 + q2), ul = ql > 0.0 ? l.y : u, ur = qr > 0.0 ? u : r.y;
  float deep = max(0.5 * (hc + hl), 0.04), across = 0.25 * (c.z + l.z + t.z + lt.z);
  float a = ((qr * ur - ql * ul) - u * (qr - ql)) / cell.x / deep + across * (across > 0.0 ? u - b.y : t.y - u) / cell.y;
  float du = -DT * (a + G * (c.x - l.x) / cell.x);
  // along the beach
  float v = c.z, p0 = b.z * through(b.z, bb.x, dbb, b.x, db), p1 = v * through(v, b.x, db, c.x, dc), p2 = t.z * through(t.z, c.x, dc, t.x, dt);
  float pl = 0.5 * (p0 + p1), pr = 0.5 * (p1 + p2), vl = pl > 0.0 ? b.z : v, vr = pr > 0.0 ? v : t.z;
  float deepB = max(0.5 * (hc + hb), 0.04), over = 0.25 * (c.y + r.y + b.y + rb.y);
  float e = ((pr * vr - pl * vl) - v * (pr - pl)) / cell.y / deepB + over * (over > 0.0 ? v - l.z : r.z - v) / cell.x;
  float dv = -DT * (e + G * (c.x - b.x) / cell.y);
  float slack = pow(min(deep, 2.5), 2.0) / 3.0 / (cell.x * cell.x) * (1.0 - clamp(2.0 * max(c.w, l.w), 0.0, 1.0)) * smoothstep(0.12, 0.45, deep);
  o = vec4(du, dv, slack, 0.0);
}`;

const FLOW_F = /* glsl */ `
uniform sampler2D uPush;
void main(){
  size = textureSize(uWas, 0); me = ivec2(gl_FragCoord.xy);
  vec4 c = S(0, 0), l = S(-1, 0), b = S(0, -1); float dc = D(0, 0), dl = D(-1, 0), db = D(0, -1);
  vec3 push = texelFetch(uPush, me, 0).xyz;
  float du = push.x;
  if (push.z > 0.01) {                                   // Peregrine's term, solved exactly for an even depth
    float r = 1.0 + 0.5 / push.z - sqrt(1.0 / push.z + 0.25 / (push.z * push.z)), g = (1.0 - r) / (1.0 + r), all = g;
    du *= g;
    for (int i = 1; i < 6; i++) { g *= r; du += g * (texelFetch(uPush, cl(me + ivec2(i, 0)), 0).x + texelFetch(uPush, cl(me - ivec2(i, 0)), 0).x); all += 2.0 * g; }
    du *= mix(1.0, 1.0 / all, 0.5);
  }
  float hc = max(c.x + dc, 0.0), hl = max(l.x + dl, 0.0), hb = max(b.x + db, 0.0);
  float u = c.y + du, v = c.z + push.y, fast = length(vec2(u, v));
  u /= 1.0 + DT * 0.005 * fast / max(0.5 * (hc + hl), 0.03); v /= 1.0 + DT * 0.005 * fast / max(0.5 * (hc + hb), 0.03);
  if (through(u, l.x, dl, c.x, dc) < 0.006) u = 0.0;
  if (through(v, b.x, db, c.x, dc) < 0.006) v = 0.0;
  if (me.x == size.x - 1) {                              // the waves come in here, and what the beach sends back goes out
    u = -sqrt(G / max(dc, 0.5)) * (2.0 * swellAt(surfPlace(vUv)) - c.x); v = 0.0;
  }
  if (me.x == 0) u = 0.0;
  if (me.y == 0) v = min(v, 0.0);
  o = vec4(c.x, clamp(u, -9.0, 9.0), clamp(v, -6.0, 6.0), c.w);
}`;

const LEVEL_F = /* glsl */ `
void main(){
  size = textureSize(uWas, 0); me = ivec2(gl_FragCoord.xy);
  vec4 c = S(0, 0), l = S(-1, 0), r = S(1, 0), b = S(0, -1), t = S(0, 1);
  float dc = D(0, 0), dl = D(-1, 0), dr = D(1, 0), db = D(0, -1), dt = D(0, 1);
  vec2 cell = uSurfSize.zw * uSurfSize.xy;
  float q1 = c.y * through(c.y, l.x, dl, c.x, dc), q2 = r.y * through(r.y, c.x, dc, r.x, dr);
  float p1 = c.z * through(c.z, b.x, db, c.x, dc), p2 = t.z * through(t.z, c.x, dc, t.x, dt);
  if (me.x == size.x - 1) q2 = q1;
  if (me.y == size.y - 1) p2 = p1;
  float e = max(c.x - DT * ((q2 - q1) / cell.x + (p2 - p1) / cell.y), -dc), h = max(e + dc, 0.05), fast = sqrt(G * h);
  // A wave breaks where its front rises too fast (Kennedy and others, 2000), and goes on breaking until it is much gentler.
  // The breaking travels with the wave.
  vec2 way = vec2(0.5 * (c.y + r.y), 0.5 * (c.z + t.z)); way = way.x < -0.02 ? normalize(way) : vec2(-1.0, 0.0);
  float was = texture(uWas, vUv - way * fast * DT / uSurfSize.xy).w * ${Math.exp(-STEP / 0.6).toFixed(4)};
  vec2 pl = surfPlace(vUv); float uneven = clamp(0.5 + 1.5 * (0.45 * n2(pl * 0.0061 + uTime * vec2(0.0031, 0.0023)) + 0.55 * n2(pl.yx * 0.024 + uTime * vec2(-0.0027, 0.0041)) - 0.5), 0.0, 1.0);
  float from = mix(uBreak * mix(0.70, 1.65, uneven), 0.42 * uBreak, smoothstep(0.1, 0.35, was));
  float rise = (e - c.x) / DT / fast;
  float now = max(smoothstep(from, from * 1.25, rise), smoothstep(0.03, 0.07, rise) * smoothstep(0.24, 0.36, e / max(dc, 0.10) * mix(1.15, 0.8, uneven)) * step(dc, 1.4)) * step(0.05, e + dc) * smoothstep(1.0, 0.94, vUv.x);
  o = vec4(e, c.y, c.z, max(now, was) * step(0.02, e + dc));
  if (!(abs(o.x) < 50.0 && abs(o.y) < 50.0 && abs(o.z) < 50.0)) o = vec4(max(0.0, -dc), 0.0, 0.0, 0.0);
}`;

// The foam a broken wave leaves: it goes where the water goes, and slowly dies.
const FOAM_F = /* glsl */ `
uniform sampler2D uOld; uniform float uDt;
void main(){
  vec4 s = texture(uWas, vUv); vec2 back = vUv - s.yz * uDt / uSurfSize.xy, was = texture(uOld, back).rg;
  float h = s.x + uTide - texture(uFloor, vUv).r, fresh = max(s.w, was.r * exp(-uDt / 0.9));
  o = vec4(fresh, max(fresh, was.g * exp(-uDt / mix(5.0, 11.0, smoothstep(0.2, 1.5, h)))) * smoothstep(0.0, 0.03, h), 0.0, 1.0);
}`;

/** `common` is the scene's shared shader code, with SURF in it, and `uniforms` what that reads. */
export function surf(
  box: SurfBox,
  pass: Pass,
  common: string,
  uniforms: Record<string, THREE.IUniform>,
  bed: (x: number, y: number) => number,
) {
  const [nx, ny] = box.n,
    [dx, dy] = box.cell,
    way = (box.facing * Math.PI) / 180,
    out = [Math.sin(way), -Math.cos(way)],
    floor = new Uint16Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const s = (i + 0.5) * dx,
        t = (j + 0.5) * dy;
      floor[j * nx + i] = THREE.DataUtils.toHalfFloat(
        bed(box.x + out[0] * s - out[1] * t, box.y - out[1] * s - out[0] * t),
      );
    }
  const uFloor = {
    value: new THREE.DataTexture(
      floor,
      nx,
      ny,
      THREE.RedFormat,
      THREE.HalfFloatType,
    ),
  };
  uFloor.value.minFilter = uFloor.value.magFilter = THREE.LinearFilter;
  uFloor.value.needsUpdate = true;
  const target = (type: THREE.TextureDataType) =>
    new THREE.WebGLRenderTarget(nx, ny, { type, depthBuffer: false });
  let [a, b] = [0, 1].map(() => target(THREE.HalfFloatType)),
    [f, g] = [0, 1].map(() => target(THREE.UnsignedByteType));
  const push = target(THREE.HalfFloatType),
    uWas = { value: a.texture },
    uOld = { value: f.texture },
    uDt = { value: 0.06 };
  const all = {
    ...uniforms,
    uFloor,
    uWas,
    uOld,
    uDt,
    uPush: { value: push.texture },
  };
  uniforms.uSurfAt.value.set(box.x, -box.y, out[0], out[1]);
  uniforms.uSurfSize.value.set(nx * dx, ny * dy, 1 / nx, 1 / ny);
  const mat = (fragment: string) =>
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: QUAD_V,
      fragmentShader: common + GRID + fragment,
      uniforms: all,
      depthTest: false,
      depthWrite: false,
    });
  const start = mat(START_F),
    pushed = mat(PUSH_F),
    flow = mat(FLOW_F),
    level = mat(LEVEL_F),
    foam = mat(FOAM_F);
  const swap = () => {
    [a, b] = [b, a];
    uWas.value = a.texture;
  };
  let owed = 0;
  return {
    /** Begin again from the swell as it would be in deeper water. */
    start() {
      pass(start, b);
      swap();
      owed = 0;
    },
    /** Move the water on; `at` sets the scene's clock for each small step. */
    run(dt: number, at: (ago: number) => void) {
      owed = Math.min(owed + dt, 1);
      while (owed >= STEP) {
        owed -= STEP;
        at(owed);
        pass(pushed, push);
        pass(flow, b);
        swap();
        pass(level, b);
        swap();
      }
      uDt.value = dt;
      pass(foam, g);
      [f, g] = [g, f];
      uOld.value = f.texture;
      uniforms.uSurf.value = a.texture;
      uniforms.uSurfFoam.value = f.texture;
    },
    stop() {
      for (const t of [a, b, f, g, push]) t.dispose();
      uFloor.value.dispose();
    },
  };
}
