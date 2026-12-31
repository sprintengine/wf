/** Portrane, from the cliff over the small beach. */
import type { Place } from "../../engine/lagoon";
import back from "./back.jpg";
import dull from "./dull.jpg";
import front from "./front.webp";

export const place: Place = {
  lat: 53.489255,
  lon: -6.098371,
  yaw: 123.9,
  back,
  dull,
  front,
  photo: { w: 1920, h: 1080, focal: 2002, horizon: 118, back: 170, front: 190 },
  frame: { x: 960, x0: 0, x1: 1480, y0: 0, y1: 1000, off: 0.1 },
  eye: 15,
  fetch: [
    2828, 3500, 9002, 9002, 9002, 9002, 9002, 4466, 4088, 4564, 9002, 9002,
    9002, 9002, 9002, 9002, 9002, 9002, 9002, 8092, 5348, 5166, 3290, 1554,
    1498, 784, 588, 490, 504, 462, 434, 434, 364, 420, 350, 2268,
  ],
  near: [
    112, 196, 9002, 210, 9002, 9002, 9002, 9002, 4410, 4592, 9002, 9002, 9002,
    9002, 9002, 9002, 9002, 9002, 9002, 7644, 5026, 4116, 1442, 420, 252, 252,
    182, 154, 126, 140, 140, 168, 140, 126, 112, 112,
  ],
  depth: 4,
  reach: [25, 9000],
  shore: 3,
};
