import { expect, it } from "vitest";
import { APART, marksOf } from "./sessionMarks";

const beach = [
  { id: "a", x: 100, y: 100 },
  { id: "b", x: 110, y: 95 },
  { id: "c", x: 400, y: 100 },
  { id: "d", x: 104, y: 120 },
];

it("counts riders who would cover one another as one mark", () => {
  expect(marksOf(beach, false)).toEqual([
    { ids: ["a", "b", "d"], shift: 0 },
    { ids: ["c"], shift: 0 },
  ]);
});

it("stands them in a row, none over another, once zoomed in", () => {
  const marks = marksOf(beach, true);
  expect(marks.map((m) => m.ids)).toEqual([["a"], ["b"], ["d"], ["c"]]);
  const x = marks
    .slice(0, 3)
    .map((m) => beach.find((b) => b.id === m.ids[0])!.x + m.shift);
  expect(x).toEqual([100 - APART, 100, 100 + APART]);
  expect(marks[3].shift).toBe(0);
});
