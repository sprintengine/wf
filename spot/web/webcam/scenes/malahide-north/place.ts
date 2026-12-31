/** Malahide Estuary from its north shore. */
import type { Place } from "../../engine/lagoon";
import back from "./back.jpg";
import dull from "./dull.jpg";
import front from "./front.webp";

export const place: Place = {
  lat: 53.46953,
  lon: -6.17258,
  yaw: 166.5,
  back,
  dull,
  front,
  photo: {
    w: 2000,
    h: 1500,
    focal: 1500,
    horizon: 688.6,
    back: 728,
    front: 1100,
  },
  frame: { x: 1168, x0: 345, x1: 1996, y0: 400, y1: 1328 },
  eye: 3.2,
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
  reach: [5, 1400],
  shore: 3.4,
};
