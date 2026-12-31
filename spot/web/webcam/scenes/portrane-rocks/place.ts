/** Portrane, over the rocks to Rush. */
import type { Place } from "../../engine/lagoon";
import back from "./back.jpg";
import dull from "./dull.jpg";
import front from "./front.webp";

export const place: Place = {
  lat: 53.492925,
  lon: -6.100237,
  yaw: 9.7,
  back,
  dull,
  front,
  photo: { w: 1920, h: 1080, focal: 2002, horizon: 416, back: 470, front: 690 },
  frame: { x: 960, x0: 0, x1: 1920, y0: 0, y1: 1080 },
  eye: 8.5,
  fetch: [
    1218, 1610, 2492, 5026, 5684, 6762, 8694, 9002, 9002, 4354, 4732, 9002,
    9002, 9002, 9002, 9002, 476, 462, 308, 280, 336, 364, 434, 476, 616, 728,
    784, 840, 910, 1008, 1078, 840, 868, 952, 1022, 1092,
  ],
  near: [
    1428, 1876, 2870, 5334, 6034, 7196, 9002, 9002, 9002, 4522, 100, 100, 100,
    100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 616,
    714, 840, 966, 1246, 1064, 1008, 1162, 1288,
  ],
  depth: 3,
  reach: [20, 6000],
  shore: 8,
};
