const POINTS = [
  "north",
  "north-east",
  "east",
  "south-east",
  "south",
  "south-west",
  "west",
  "north-west",
];
/** A bearing in words, for a rider to walk or face. */
export const compassWords = (degrees: number) =>
  POINTS[((Math.round(degrees / 45) % 8) + 8) % 8];
