/**
 * Real water, from the photo of the estuary: its light and shade, laid over the
 * drawn waves of any scene and turned to the wind of the hour.
 */
import * as THREE from "three";
import above from "../scenes/malahide-north/above.webp";
import water from "../scenes/malahide-north/water.webp";
import { rad } from "./sea";

const PHOTO = {
  yaw: 166.5, // where it looks, degrees from true north
  wind: 242, // the bearing the wind came from
  above: 228, // the way the waves in above.webp seem to run, clockwise from up
};
const glsl = (v: number) => v.toFixed(5);

/**
 * `photoWater` gives the light and shade at a point, in metres right of and
 * ahead of a camera 3.2 m above the water, with the way the wind blows in the
 * same axes. Needs `uTime` and `n2`, a soft noise.
 */
export const PHOTO_WATER = /* glsl */ `
uniform sampler2D uWater, uAbove;
const float THEN = ${glsl(rad(PHOTO.wind + 180 - PHOTO.yaw))}, SEEN = ${glsl(rad(PHOTO.above))}, PI = 3.14159265;
float turned(float a){ return a - PI * floor(a / PI + 0.5); }     // crests look the same from the front and the back
// How well the photo's water fits, seen this many radians from the middle of it and this far away.
float fits(float a, float r){ return smoothstep(-0.56, -0.40, a) * smoothstep(0.62, 0.46, a) * smoothstep(11.0, 12.3, r * cos(a)); }
vec3 look(float a, float r, float jog){
  float c = max(cos(a), 0.3); vec2 u = vec2((tan(clamp(a, -1.2, 1.2)) + 0.4333 + jog) / 0.9333, (3.2 / (r * c) * 1500.0 - 2.0) / 436.0); u.y = 1.0 - abs(1.0 - u.y);
  return texture(uWater, u).rgb - 0.463;
}
// A piece of it goes along with the waves for a moment, then gives way to the next. bend: how far the drawn waves push it
// about; pace: metres a second; every: seconds that a piece lasts.
vec3 photoWater(vec2 p, vec2 wind, vec2 bend, float pace, float every, float patches, out float like){
  // Waves show their crests by the angle between the wind and the line of sight. The photo has them at every angle that
  // is seen across it, so each point takes the part of the photo with its own angle, the right way round or mirrored.
  float r0 = length(p), sight = atan(p.x, max(p.y, 0.01)), blow = atan(wind.x, wind.y), plain = turned(THEN - blow + sight), flip = turned(THEN + blow - sight);
  float side = smoothstep(-0.10, 0.10, abs(plain) - abs(flip) + 0.5 * (n2(p * 0.05) - 0.5)); vec2 cw = vec2(cos(SEEN - blow), sin(SEEN - blow));
  like = max(fits(plain, r0), fits(flip, r0));
  float turn = smoothstep(0.40, 0.60, 1.0 - abs(2.0 * fract(uTime / every) - 1.0) + 0.9 * (n2(p * patches) - 0.5));      // patch by patch, so that it is seldom two at once
  vec3 real = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float q = uTime / every + float(k) * 0.5, n = floor(q), f = q - n, w = k == 0 ? turn : 1.0 - turn; vec2 P = p - wind * (f - 0.5) * every * pace - bend;
    float r = length(P), a = atan(P.x, max(P.y, 0.5)) - sight, jog = 0.16 * (fract(n * 0.754 + float(k) * 0.37) - 0.5);
    vec3 x = (look(plain + a, r, jog) * (1.0 - side) + look(flip - a, r, 0.1 - jog) * side) / sqrt(side * side + (1.0 - side) * (1.0 - side));
    // and where the photo has no such angle, its water seen from above, turned to the wind
    vec3 y = texture(uAbove, vec2(P.x * cw.x + P.y * cw.y, P.x * cw.y - P.y * cw.x) / 11.0 + vec2(fract(n * 0.61), fract(n * 0.37 + float(k) * 0.5))).rgb - 0.463;
    real += w / sqrt(w * w + (1.0 - w) * (1.0 - w)) * mix(y, x, like) / sqrt(like * like + (1.0 - like) * (1.0 - like));
  }
  return real;
}
`;

/** The pictures that `photoWater` reads, as its uniforms. */
export async function photoWater() {
  const loader = new THREE.TextureLoader();
  const [uWater, uAbove] = await Promise.all(
    [water, above].map(async (url) => {
      const t = await loader.loadAsync(url);
      t.flipY = false;
      t.wrapS = THREE.RepeatWrapping;
      t.needsUpdate = true;
      return t;
    }),
  );
  uAbove.wrapT = THREE.RepeatWrapping;
  uAbove.anisotropy = 8;
  return {
    uniforms: { uWater: { value: uWater }, uAbove: { value: uAbove } },
    dispose() {
      uWater.dispose();
      uAbove.dispose();
    },
  };
}
