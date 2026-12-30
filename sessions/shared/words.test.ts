import { expect, it } from "vitest";
import { sessionDay, sessionFigures, timeLeft } from "./words";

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
    ["Time", "1 h 23", "min"],
  ]);
});
