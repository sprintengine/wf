/**
 * The webcam itself: what a cheap camera, left outdoors by the sea and watched
 * over the internet, does to the picture. The lens carries dried salt that
 * glows where light falls on it; the sensor adds grain; the camera sharpens
 * too much. Then the picture is really compressed the way video is: cut into
 * blocks of 16 by 16, each sent as rounded waves (a cosine transform) of only
 * what changed since the last frame. So the sky goes flat and patchy, still
 * things hold still, and moving water smears a little where it is faint.
 */
import * as THREE from "three";
import { QUAD_V, type Painter, type Pass } from "./sea";

const BLOCK = 16;
/** Seconds between pictures that are sent whole. */
const WHOLE = 8;
/** Seconds between looks at whether there is a picture at all, and the points looked at each way. */
const LOOK = 4;
const POINTS = 8;

const HEAD = /* glsl */ `precision highp float; precision highp int; in vec2 vUv; out vec4 o; uniform vec2 uPx;
`;

// The scene with any point that is not a number left out. The camera blurs the
// whole view into its glare, so one such point would turn all of it black.
const CLEAN_F = /* glsl */ `
uniform sampler2D uRaw;
float ok(float v){ return v >= 0.0 && v <= 100.0 ? v : v > 100.0 ? 100.0 : 0.0; }
void main(){ vec3 c = texelFetch(uRaw, ivec2(gl_FragCoord.xy), 0).rgb; o = vec4(ok(c.r), ok(c.g), ok(c.b), 1.0); }`;

// Is there a picture? Red where the scene has any light, which it has even at
// night; green where what is sent agrees with it.
const LOOK_F = /* glsl */ `
uniform sampler2D uPic, uSent;
void main(){
  vec3 c = textureLod(uPic, vUv, 0.0).rgb; float s = texture(uSent, vUv).r, light = max(c.r, max(c.g, c.b));
  o = vec4(light > 2e-6 ? 1.0 : 0.0, s > -10.0 && s < 10.0 && !(light > 0.05 && s < 0.02) ? 1.0 : 0.0, 0.0, 1.0);
}`;

const SHOOT_F = /* glsl */ `
uniform sampler2D uPic, uNoise; uniform float uT, uNight, uRainy, uSalt; uniform vec2 uGlare;
float h1(vec2 p){ vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 tone(vec3 c){ return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
vec3 pic(vec2 u){ return tone(textureLod(uPic, u, 0.0).rgb); }
float n2(vec2 p){ return texture(uNoise, p).r; }
void main(){
  vec2 u = vUv, wide = vec2(uPx.y / uPx.x, 1.0);
  // rain and spray on the glass
  float wet = 0.0;
  for (int i = 0; i < 9; i++) {
    float fi = float(i), r = 0.006 + 0.012 * h1(vec2(fi, 1.3)); if (fi > uRainy * 5.4 - 0.5) break;
    vec2 dv = (vUv - vec2(h1(vec2(fi, 3.1)), h1(vec2(fi, 7.7)))) * wide; float l = length(dv) / r;
    if (l < 1.0) { u -= dv / wide * (1.0 - l * l) * 1.3; wet = max(wet, smoothstep(1.0, 0.5, l)); }
  }
  vec2 px = uPx; vec3 a = pic(u);
  vec3 s = (pic(u + vec2(px.x, 0)) + pic(u - vec2(px.x, 0)) + pic(u + vec2(0, px.y)) + pic(u - vec2(0, px.y))) * 0.25;
  vec3 s2 = (pic(u + px * vec2(2.0, 1.0)) + pic(u - px * vec2(2.0, 1.0)) + pic(u + px * vec2(-1.0, 2.0)) + pic(u - px * vec2(-1.0, 2.0))) * 0.25;
  vec3 c = mix(a, s, 0.35); const vec3 Y = vec3(0.299, 0.587, 0.114);
  // Dried salt: wiped smears and dried drops. It softens what is behind it and spreads the light of the whole view over it.
  vec2 q = vUv * wide, d = mat2(0.94, 0.34, -0.34, 0.94) * q;
  float smear = smoothstep(0.42, 0.80, 0.62 * n2(d * vec2(0.055, 0.15) + 0.13) + 0.38 * n2(d * vec2(0.10, 0.62) + 0.47));
  float spots = smoothstep(0.70, 0.86, n2(q * 0.83 + 0.21)) * smoothstep(0.35, 0.7, n2(q * 0.11 + 0.6));
  float low = smoothstep(0.9, 0.0, length((vUv - vec2(0.22, 0.12)) * vec2(1.0, 1.2)));      // drops run down and dry at the bottom
  float salt = uSalt * (0.12 + 0.70 * smear + 0.22 * spots + 0.22 * low * smear), sun = exp(-3.0 * length((vUv - uGlare) * wide));
  vec3 glow = tone(mix(textureLod(uPic, u, 6.0).rgb, textureLod(uPic, vec2(0.5, 0.6), 9.0).rgb, 0.55));
  c = mix(c, s2, clamp(salt * 1.3 + wet, 0.0, 1.0));
  // sharpened in the camera, with a pale and a dark line at each edge
  c += (dot(a, Y) * 0.5 + dot(s, Y) * 0.5 - dot(s2, Y)) * 0.85 * (1.0 - clamp(salt * 1.6 + wet, 0.0, 1.0));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.22 * (1.0 - uNight));                              // and given more contrast than there was
  c += (glow * 1.05 - c * 0.55) * salt * (0.34 + 0.75 * sun);
  // grain, coarser than a point of the picture, and more of it in the dark
  vec2 g = gl_FragCoord.xy; float f = floor(uT * 15.0), y = dot(c, Y);
  float n = (h1(g + f * 17.7) + h1(floor(g * 0.5) + f * 31.1 + 91.0) + h1(floor(g * vec2(0.34, 0.5)) + f * 11.3 + 47.0) - 1.5) * mix(0.055, 0.024, sqrt(clamp(y, 0.0, 1.0)));
  vec2 nc = vec2(h1(floor(g / 3.0) + f * 7.1), h1(floor(g / 3.0) + f * 5.3 + 77.0)) - 0.5;
  if (uRainy > 0.02) { vec2 r = vUv * vec2(640.0, 9.0) + vec2(vUv.y * 9.0, uT * 23.0); c += step(1.0 - 0.035 * uRainy, h1(floor(r) + 3.0)) * 0.035 * (1.0 - abs(fract(r.x) - 0.5) * 2.0); }
  vec2 e = vUv - 0.5; c *= 1.0 - 0.18 * pow(length(e) * 1.25, 3.0); y = dot(c, Y);
  vec2 k = vec2(c.b - y, c.r - y) * vec2(0.564, 0.713) * mix(1.0, 0.35, uNight);
  o = vec4(y + n * mix(1.0, 0.55, uNight), k + nc * mix(0.030, 0.014, uNight), 1.0);
}`;

const WAVES = /* glsl */ `
const float PI = 3.14159265;
float basis(int k, int f){ return cos((float(k) + 0.5) * float(f) * PI / ${BLOCK}.0) * (f == 0 ? ${Math.sqrt(1 / BLOCK).toFixed(6)} : ${Math.sqrt(2 / BLOCK).toFixed(6)}); }
`;
const ROW_F = /* glsl */ `
uniform sampler2D uShot, uSent; uniform float uKeep;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), s = textureSize(uShot, 0) - 1; int f = p.x & ${BLOCK - 1}, x = p.x - f; vec3 a = vec3(0.0);
  for (int k = 0; k < ${BLOCK}; k++) { ivec2 q = min(ivec2(x + k, p.y), s); a += (texelFetch(uShot, q, 0).rgb - (uKeep > 0.5 ? texelFetch(uSent, q, 0).rgb : vec3(0.0))) * basis(k, f); }
  o = vec4(a, 1.0);
}`;
const ROUND_F = /* glsl */ `
uniform sampler2D uRows; uniform float uKeep, uStep;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); int f = p.y & ${BLOCK - 1}, y = p.y - f, h = textureSize(uRows, 0).y - 1; vec3 a = vec3(0.0);
  for (int k = 0; k < ${BLOCK}; k++) a += texelFetch(uRows, ivec2(p.x, min(y + k, h)), 0).rgb * basis(k, f);
  float high = float((p.x & ${BLOCK - 1}) + f) / ${BLOCK * 2 - 2}.0;                         // fine detail is rounded more, and colour most
  vec3 q = uStep * vec3(1.0 + 1.6 * high, vec2(0.9 + 7.0 * high));
  a = sign(a) * floor(abs(a) / q + mix(0.36, 0.24, uKeep)) * q;
  o = vec4(a, 1.0);
}`;
const COLUMN_F = /* glsl */ `
uniform sampler2D uRows;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); int f = p.y & ${BLOCK - 1}, y = p.y - f; vec3 a = vec3(0.0);
  for (int k = 0; k < ${BLOCK}; k++) a += texelFetch(uRows, ivec2(p.x, y + k), 0).rgb * basis(f, k);
  o = vec4(a, 1.0);
}`;
const SEND_F = /* glsl */ `
uniform sampler2D uRows, uSent; uniform float uKeep;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); int f = p.x & ${BLOCK - 1}, x = p.x - f; vec3 a = vec3(0.0);
  for (int k = 0; k < ${BLOCK}; k++) a += texelFetch(uRows, ivec2(x + k, p.y), 0).rgb * basis(f, k);
  o = vec4(a + (uKeep > 0.5 ? texelFetch(uSent, p, 0).rgb : vec3(0.0)), 1.0);
}`;
// What the browser shows: the joins between blocks smoothed where they are faint, as every video player does.
const SHOW_F = /* glsl */ `
uniform sampler2D uSent;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), s = textureSize(uSent, 0) - 1, m = p & ${BLOCK - 1}; vec3 a = texelFetch(uSent, p, 0).rgb;
  ivec2 to = ivec2(m.x == 0 ? -1 : m.x == ${BLOCK - 1} ? 1 : 0, m.y == 0 ? -1 : m.y == ${BLOCK - 1} ? 1 : 0);
  for (int i = 0; i < 2; i++) { vec3 b = texelFetch(uSent, clamp(p + (i == 0 ? ivec2(to.x, 0) : ivec2(0, to.y)), ivec2(0), s), 0).rgb; a = mix(a, b, 0.33 * smoothstep(0.05, 0.02, abs(a.x - b.x))); }
  o = vec4(a.x + 1.402 * a.z, a.x - 0.344 * a.y - 0.714 * a.z, a.x + 1.772 * a.y, 1.0);
}`;

/** How many samples a point of the scene can have: not every card smooths edges in this format. */
function samples(renderer: THREE.WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext,
    most: Int32Array | null = gl.getInternalformatParameter(
      gl.RENDERBUFFER,
      gl.RGBA16F,
      gl.SAMPLES,
    );
  return Math.min(4, most?.[0] ?? 0);
}

export function webcam({ renderer, fail }: Painter, noise: THREE.Texture) {
  const val = <T>(value: T) => ({ value }),
    none = val<THREE.Texture | null>(null),
    U = {
      uRaw: { ...none },
      uPic: { ...none },
      uShot: { ...none },
      uSent: { ...none },
      uRows: { ...none },
      uNoise: val(noise),
      uPx: val(new THREE.Vector2(1, 1)),
      uGlare: val(new THREE.Vector2(0.5, 1.2)),
      uT: val(0),
      uNight: val(0),
      uRainy: val(0),
      uSalt: val(0.5),
      uKeep: val(0),
      uStep: val(0.085),
    },
    mat = (fragment: string) =>
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: QUAD_V,
        fragmentShader: HEAD + fragment,
        uniforms: U,
        depthTest: false,
        depthWrite: false,
      }),
    clean = mat(CLEAN_F),
    look = mat(LOOK_F),
    shoot = mat(SHOOT_F),
    row = mat(WAVES + ROW_F),
    round = mat(WAVES + ROUND_F),
    column = mat(WAVES + COLUMN_F),
    send = mat(WAVES + SEND_F),
    show = mat(SHOW_F);
  let pic: THREE.WebGLRenderTarget | null = null,
    cleaned: THREE.WebGLRenderTarget | null = null,
    own: THREE.WebGLRenderTarget[] = [],
    whole = -1,
    looked = -Infinity,
    smooth = samples(renderer);
  const drop = () => {
    for (const t of [pic, cleaned, ...own]) t?.dispose();
    pic = cleaned = null;
    own = [];
  };
  const seen = new THREE.WebGLRenderTarget(POINTS, POINTS, {
      depthBuffer: false,
    }),
    points = new Uint8Array(POINTS * POINTS * 4);
  /** Whether what was just drawn is a picture and not a black frame. */
  function pictured(pass: Pass) {
    pass(look, seen);
    renderer.readRenderTargetPixels(seen, 0, 0, POINTS, POINTS, points);
    let light = 0,
      sent = 0;
    for (let i = 0; i < points.length; i += 4) {
      if (points[i] > 127) light++;
      if (points[i + 1] > 127) sent++;
    }
    return light > (POINTS * POINTS) / 4 && sent > (POINTS * POINTS) / 2;
  }
  return {
    /** What the scene tells the camera: the time, how dark and wet it is, the salt on the lens and where the sun is in the picture. */
    U,
    /** Where the scene is drawn. */
    get pic() {
      return pic;
    },
    size(W: number, H: number) {
      if (pic?.width === W && pic.height === H) return false;
      drop();
      pic = new THREE.WebGLRenderTarget(W, H, {
        type: THREE.HalfFloatType,
        samples: smooth,
      });
      cleaned = new THREE.WebGLRenderTarget(W, H, {
        type: THREE.HalfFloatType,
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      });
      // whole blocks, so that those at the edges can be put together again
      const up = (n: number) => Math.ceil(n / BLOCK) * BLOCK;
      own = [0, 1, 2, 3, 4].map(
        (i) =>
          new THREE.WebGLRenderTarget(i ? up(W) : W, i ? up(H) : H, {
            type: THREE.HalfFloatType,
            depthBuffer: false,
            minFilter: THREE.NearestFilter,
            magFilter: THREE.NearestFilter,
          }),
      );
      renderer.setSize(W, H, false);
      U.uRaw.value = pic.texture;
      U.uPic.value = cleaned.texture;
      U.uPx.value.set(1 / W, 1 / H);
      whole = -1;
      looked = -Infinity;
      return true;
    },
    /** Send the next picture whole: the view has jumped to another hour. */
    cut() {
      whole = -1;
    },
    /** Send the scene. False when no picture came of it. */
    draw(pass: Pass) {
      const [shot, a, b] = own,
        n = Math.floor(U.uT.value / WHOLE);
      U.uKeep.value = n === whole ? 1 : 0;
      whole = n;
      pass(clean, cleaned);
      pass(shoot, shot);
      U.uShot.value = shot.texture;
      U.uSent.value = own[3].texture;
      pass(row, a);
      U.uRows.value = a.texture;
      pass(round, b);
      U.uRows.value = b.texture;
      pass(column, a);
      U.uRows.value = a.texture;
      pass(send, own[4]);
      own = [shot, a, b, own[4], own[3]];
      U.uSent.value = own[3].texture;
      pass(show, null);
      if (U.uT.value - looked < LOOK) return true;
      looked = U.uT.value;
      if (renderer.getContext().isContextLost()) return false;
      if (pictured(pass)) return true;
      // Once more without the smoothed edges, the part that a card is likeliest to lack.
      if (smooth) {
        smooth = 0;
        drop();
      } else fail("blank");
      return false;
    },
    dispose() {
      drop();
      seen.dispose();
    },
  };
}
