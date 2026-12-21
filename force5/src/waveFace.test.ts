import { describe, expect, it } from "vitest";
import {
  breakerHeight,
  faceFeet,
  faceFigure,
  faceHeight,
  faceText,
  reachShare,
  seaFace,
  swellText,
  FACE_SHELTER_FLOOR,
} from "./waveFace";

const FT = 3.28084;

describe("the breaker height (Komar and Gaughan, 1972)", () => {
  it("stands 2 ft of sea at 10 s up to about 3.4 ft", () => {
    const hb = breakerHeight(0.61, 10);
    expect(hb).toBeCloseTo(1.04, 2);
    expect(hb * FT).toBeCloseTo(3.4, 1);
  });

  it("stands a longer period up taller, the same sea", () => {
    const [six, ten, fourteen] = [6, 10, 14].map((t) => breakerHeight(1, t));
    expect(six).toBeLessThan(ten);
    expect(ten).toBeLessThan(fourteen);
    // A metre at 6 s breaks at about 1.26 m; at 14 s about 1.77 m.
    expect(six).toBeCloseTo(1.26, 2);
    expect(fourteen).toBeCloseTo(1.77, 2);
  });

  it("lifts a small long swell most and a big one least, as shoaling does", () => {
    expect(breakerHeight(0.3, 12) / 0.3).toBeGreaterThan(
      breakerHeight(3, 12) / 3,
    );
  });

  it("gives a tiny long swell a small face on its own height, not the chop's", () => {
    // 1.5 m of chop's height with a 13 s swell's period stands up to over
    // 7 ft; the swell's own 10 cm at 13 s, to about a foot.
    expect(breakerHeight(1.5, 13) * FT).toBeGreaterThan(7);
    expect(faceFeet(faceHeight(0.1, 13))).toBe(1);
  });

  it("is the sea's own height with no period, and nothing of no sea", () => {
    expect(breakerHeight(0.8, null)).toBe(0.8);
    expect(breakerHeight(0, 10)).toBe(0);
    expect(breakerHeight(Number.NaN, 10)).toBe(0);
  });
});

describe("the face", () => {
  it("is a range either side of the breaker height: the owner's 2 ft at 10 s reads 3–4 ft", () => {
    const face = faceHeight(0.61, 10);
    expect(face.low).toBeCloseTo(face.height * 0.85, 6);
    expect(face.high).toBeCloseTo(face.height * 1.15, 6);
    expect(face.shoaled).toBe(true);
    expect(faceFeet(face)).toBe(3);
    expect(faceText(face, "ft")).toBe("3–4 ft face");
    expect(faceText(face, "m")).toBe("0.9–1.2 m face");
  });

  it("falls back on the sea's own height with no period, and says so", () => {
    const face = faceHeight(0.61, null);
    expect(face.height).toBeCloseTo(0.61, 6);
    expect(face.shoaled).toBe(false);
  });

  it("is lower for a swell at a slant to the beach, and never past the floor", () => {
    expect(reachShare(null)).toBe(1);
    expect(reachShare(0)).toBe(1);
    expect(reachShare(45)).toBeCloseTo(0.87, 2);
    expect(reachShare(70)).toBeCloseTo(0.65, 2);
    expect(reachShare(89)).toBe(FACE_SHELTER_FLOOR);
    expect(reachShare(150)).toBe(FACE_SHELTER_FLOOR);
    const straight = faceHeight(1, 10, 0).height;
    expect(faceHeight(1, 10, 60).height).toBeLessThan(straight);
  });

  it("takes the angle from the sea's way and the beach's facing", () => {
    const sea = { height: 1, period: 10, direction: 270 };
    expect(seaFace(sea, 270).height).toBeCloseTo(breakerHeight(1, 10), 6);
    expect(seaFace(sea, 90).height).toBeCloseTo(
      breakerHeight(1, 10) * FACE_SHELTER_FLOOR,
      6,
    );
    // No facing, or no way: taken as straight in.
    expect(seaFace(sea, null).height).toBeCloseTo(breakerHeight(1, 10), 6);
    expect(seaFace({ ...sea, direction: null }, 90).height).toBeCloseTo(
      breakerHeight(1, 10),
      6,
    );
  });
});

describe("the face's words", () => {
  const face = (low: number, high: number) => ({
    low,
    high,
    height: (low + high) / 2,
    shoaled: true,
  });

  it("gives one figure where the range rounds to one", () => {
    expect(faceFigure(face(0.9, 1.0), "ft")).toBe("3");
    expect(faceFigure(face(0.9, 0.94), "m")).toBe("0.9");
  });

  it("says under a foot, not none", () => {
    expect(faceFigure(face(0.1, 0.18), "ft")).toBe("<1");
    expect(faceText(face(0.1, 0.18), "ft")).toBe("under 1 ft face");
  });

  it("writes the sea out at sea with its period", () => {
    expect(swellText(0.61, 10, "ft")).toBe("2 ft @ 10 s swell");
    expect(swellText(0.61, 9.6, "m")).toBe("0.6 m @ 10 s swell");
    expect(swellText(0.61, null, "ft")).toBe("2 ft swell");
    expect(swellText(0.1, 8, "ft")).toBe("under 1 ft @ 8 s swell");
  });
});
