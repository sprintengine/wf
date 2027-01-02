import { expect, it } from "vitest";
import { follow, saidAt, tourSteps } from "./tourSteps";

it("goes on as the rider gets to the next step's place by themselves", () => {
  const steps = tourSteps(true);
  steps
    .slice(1)
    .forEach((next, i) => expect(follow(steps[i], saidAt(next))).toBe(next));
});

it("stays at its step anywhere else, and never goes back", () => {
  expect(follow("wind", null)).toBe("wind");
  expect(follow("spot", "wind")).toBe("spot");
  expect(follow("social", "forecast")).toBe("social");
  expect(follow("layers", "chart")).toBe("layers");
});

it("leaves the offer to be answered", () => {
  expect(follow("offer", "wind")).toBe("offer");
});

it("has no step for a Social tab that is not there", () => {
  expect(tourSteps(false)).not.toContain("social");
  expect(tourSteps(true)).toHaveLength(7);
});
