import { expect, it } from "vitest";
import { goingWords } from "./words";

it("names two friends who are going, and counts the rest", () => {
  const words = (going: number, friends?: string[], over?: boolean) =>
    goingWords({ going, friends }, over).replace("\u00a0", " ");
  expect(words(3)).toBe("3 going");
  expect(words(3, undefined, true)).toBe("3 there");
  expect(words(1, ["Oisín"])).toBe("Oisín going");
  expect(words(2, ["Niamh", "Oisín"])).toBe("Niamh and Oisín going");
  expect(words(2, ["Oisín"])).toBe("Oisín and 1 more going");
  expect(words(4, ["Niamh", "Oisín", "Tadhg"])).toBe(
    "Niamh, Oisín and 2 more going",
  );
});
