import { expect, it } from "vitest";
import {
  allFigures,
  bandSpeeds,
  sessionDay,
  sessionFigures,
  sessionLine,
  timeLeft,
} from "./words";

it("says how long is left, in whole hours and then minutes", () => {
  const now = Date.parse("2026-12-30T12:00:00Z");
  const left = (minutes: number) =>
    timeLeft(new Date(now + minutes * 60_000).toISOString(), now);
  expect(left(24 * 60)).toBe("24 hours left");
  expect(left(23 * 60 + 40)).toBe("24 hours left");
  expect(left(60)).toBe("1 hour left");
  expect(left(59)).toBe("59 minutes left");
  expect(left(0.2)).toBe("1 minute left");
});

it("writes a session's day and figures", () => {
  expect(sessionDay("2026-12-29")).toBe("Tue 29 Dec");
  expect(sessionFigures({ km: 14.25, minutes: 83, topKnots: null })).toEqual([
    ["Distance", "14.3", "km"],
    ["On the water", "1 h 23", "min"],
  ]);
});

it("adds the average speed for the map, and names each colour's speeds", () => {
  const figures = allFigures({ km: 18.52, minutes: 60, topKnots: 21 });
  expect(figures.at(-1)).toEqual(["Average speed", "10.0", "kn"]);
  expect(allFigures({ km: 0, minutes: 0, topKnots: null })).toHaveLength(2);
  expect(bandSpeeds(21)).toEqual(["0–7", "7–14", "14–21 kn"]);
});

it("says a session in a line", () => {
  expect(sessionLine({ minutes: 59, topKnots: 20.44 })).toBe(
    "59 min, top 20.4 kn",
  );
  expect(sessionLine({ minutes: 83, topKnots: null })).toBe("1 h 23 min");
});
