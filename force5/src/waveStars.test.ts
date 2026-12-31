import { describe, expect, it } from "vitest";
import { faceFeet, faceText, seaFace } from "./waveFace";
import { periodStars, waveStars, type WaveHour } from "./waveStars";

/** Feet to the metres a model gives, a touch over so they round back. */
const ft = (feet: number) => (feet + 0.1) / 3.28084;

/**
 * A west-facing beach, the swell straight in from the west, and a 10 kn wind
 * from no given direction, which moves nothing.
 */
const hour = (over: Partial<WaveHour> = {}): WaveHour => ({
  height: ft(4),
  period: 10,
  direction: 270,
  windFrom: null,
  windKn: 10,
  facing: 270,
  ...over,
});

describe("the period", () => {
  it("starts the stars: chop none, longer better, 12 s and over five", () => {
    expect([5, 6, 7, 8, 9, 10, 11, 12, 16].map(periodStars)).toEqual([
      0, 1, 1, 2, 3, 4, 4, 5, 5,
    ]);
  });

  it("is read on the whole seconds the pill shows", () => {
    expect(periodStars(5.6)).toBe(1);
    expect(periodStars(11.4)).toBe(4);
  });
});

describe("the owner's examples (2026-11-15)", () => {
  it("2 ft at 5 s is nothing", () => {
    expect(waveStars(hour({ height: ft(2), period: 5 }))?.stars).toBe(0);
  });

  it("3 to 5 ft at 6 s with an offshore wind is a star or two", () => {
    for (const feet of [3, 4, 5])
      expect(
        waveStars(hour({ height: ft(feet), period: 6, windFrom: 90 }))?.stars,
      ).toBe(2);
  });

  it("a metre of 11 s swell onto a west-facing beach, cross-offshore, is five", () => {
    const r = waveStars(hour({ height: 1, period: 11, windFrom: 130 }));
    expect(r).toMatchObject({ stars: 5, potential: 4 });
    expect(r?.reasons).toContain("clean");
  });

  it("8 ft at 13 s, cross-shore, is five: no size is too big", () => {
    expect(
      waveStars(hour({ height: ft(8), period: 13, windFrom: 0 }))?.stars,
    ).toBe(5);
    expect(waveStars(hour({ height: ft(20), period: 16 }))?.stars).toBe(5);
  });
});

describe("the owner's example (2026-11-28)", () => {
  it("2 ft at 10 s straight in, offshore, is a 3–4 ft face, and five", () => {
    const sea = { height: 0.6, period: 10, direction: 270 };
    expect(faceText(seaFace(sea, 270), "ft")).toBe("3–4 ft face");
    // Rated on the sea's own 2 ft it had three stars at most; on its face, five.
    expect(waveStars(hour({ ...sea, windFrom: 90 }))).toMatchObject({
      stars: 5,
      potential: 4,
    });
  });
});

describe("the size, on the face", () => {
  it("under a 1 ft face is too small, whatever the period", () => {
    // 5 cm of sea at 10 s stands up to well under a foot.
    const r = waveStars(hour({ height: 0.05, period: 10, windFrom: 90 }));
    expect(r).toMatchObject({ stars: 0, potential: 0 });
    expect(r?.reasons).toContain("too-small");
  });

  it("a 1 ft face has one star at most, the wind's star too", () => {
    // Half a foot of sea at 14 s stands up to a 1 ft face.
    const r = waveStars(hour({ height: 0.15, period: 14 }));
    expect(r).toMatchObject({ stars: 1, potential: 1 });
    expect(r?.reasons).toContain("small");
    expect(
      waveStars(hour({ height: 0.15, period: 14, windFrom: 90 }))?.stars,
    ).toBe(1);
    // A foot at 6 s, the same.
    expect(waveStars(hour({ height: 0.3, period: 6 }))?.stars).toBe(1);
  });

  it("a 2 ft face has three stars at most, the wind's star too", () => {
    // A foot of sea at 14 s stands up to a 2 ft face.
    expect(waveStars(hour({ height: 0.3, period: 14 }))).toMatchObject({
      stars: 3,
      potential: 3,
    });
    const clean = waveStars(hour({ height: 0.3, period: 14, windFrom: 90 }));
    expect(clean?.stars).toBe(3);
    expect(clean?.reasons).toContain("small");
  });

  it("from a 3 ft face any size may have five", () => {
    // 0.6 m at 12 s, a 3–4 ft face.
    expect(waveStars(hour({ height: 0.6, period: 12 }))?.potential).toBe(5);
  });

  it("stands a longer period up taller: the same sea is small at 9 s and not at 12 s", () => {
    expect(
      waveStars(hour({ height: 0.5, period: 9, windFrom: 90 })),
    ).toMatchObject({ stars: 3, potential: 3 });
    expect(waveStars(hour({ height: 0.5, period: 12 }))?.reasons).not.toContain(
      "small",
    );
  });

  it("lowers the face of a swell at a slant to the beach", () => {
    // 0.6 m at 12 s, 60° off straight in: a 2–3 ft face, for three at most.
    const r = waveStars(hour({ height: 0.6, period: 12, direction: 330 }));
    expect(r).toMatchObject({ stars: 3, potential: 3 });
    expect(r?.reasons).toContain("small");
  });
});

describe("the reach", () => {
  it("takes no star off a swell at an angle, which can peel along a point", () => {
    for (const direction of [270, 300, 330, 340])
      expect(waveStars(hour({ direction }))).toMatchObject({
        stars: 4,
        potential: 4,
        reasons: [],
      });
  });

  it("gives a swell at an angle fewer only once its face is small", () => {
    // 0.6 m at 12 s: a 3 ft face straight in, a 2 ft one at 60°.
    const sea = { height: 0.6, period: 12 };
    expect(waveStars(hour(sea))?.stars).toBe(5);
    expect(waveStars(hour({ ...sea, direction: 330 }))?.stars).toBe(3);
  });

  it("takes every star off a swell running past the beach", () => {
    const past = waveStars(hour({ direction: 90 }));
    expect(past).toMatchObject({ stars: 0, potential: 0 });
    expect(past?.reasons).toContain("sheltered");
  });

  it("is not judged where the beach's facing or the swell's way is unknown", () => {
    expect(waveStars(hour({ facing: null, direction: 90 }))?.stars).toBe(4);
    expect(waveStars(hour({ direction: null }))?.stars).toBe(4);
  });
});

describe("the wind", () => {
  it("offshore and cross-offshore lift a star, onshore and cross-onshore take one", () => {
    expect(waveStars(hour({ windFrom: 90 }))?.stars).toBe(5);
    expect(waveStars(hour({ windFrom: 130 }))?.stars).toBe(5);
    expect(waveStars(hour({ windFrom: 0 }))?.stars).toBe(4);
    expect(waveStars(hour({ windFrom: 230 }))?.stars).toBe(3);
    expect(waveStars(hour({ windFrom: 270 }))).toMatchObject({
      stars: 3,
      potential: 4,
    });
  });

  it("is glassy at 5 kn or less, a star on whatever its direction", () => {
    for (const windFrom of [90, 0, 270, null]) {
      const r = waveStars(hour({ windKn: 3, windFrom }));
      expect(r).toMatchObject({ stars: 5, potential: 4 });
      expect(r?.reasons).toContain("glassy");
    }
    expect(waveStars(hour({ windKn: 5, windFrom: 270 }))?.stars).toBe(5);
    // With the beach's facing unknown, too.
    expect(waveStars(hour({ windKn: 0, facing: null }))?.stars).toBe(5);
  });

  it("cleans the faces offshore at 12 kn, a star on", () => {
    const r = waveStars(hour({ windKn: 12, windFrom: 90 }));
    expect(r).toMatchObject({ stars: 5, potential: 4 });
    expect(r?.reasons).toContain("clean");
    expect(waveStars(hour({ windKn: 15, windFrom: 130 }))?.stars).toBe(5);
  });

  it("adds nothing offshore over 15 kn", () => {
    const r = waveStars(hour({ windKn: 25, windFrom: 90 }));
    expect(r).toMatchObject({ stars: 4, potential: 4 });
    expect(r?.reasons).toContain("strong-offshore");
    expect(r?.reasons).not.toContain("clean");
    expect(waveStars(hour({ windKn: 15.5, windFrom: 130 }))?.stars).toBe(4);
  });

  it("takes a star off onshore only over 5 kn", () => {
    expect(waveStars(hour({ windKn: 6, windFrom: 270 }))?.stars).toBe(3);
    expect(waveStars(hour({ windKn: 30, windFrom: 270 }))?.stars).toBe(3);
  });

  it("moves nothing with no wind reading", () => {
    expect(waveStars(hour({ windKn: null, windFrom: 270 }))?.stars).toBe(4);
    expect(waveStars(hour({ windKn: null, windFrom: 90 }))?.stars).toBe(4);
  });

  it("never lifts chop, nor a swell running past the beach", () => {
    expect(waveStars(hour({ period: 5, windFrom: 90 }))?.stars).toBe(0);
    expect(waveStars(hour({ period: 5, windKn: 2 }))?.stars).toBe(0);
    expect(waveStars(hour({ direction: 90, windFrom: 90 }))?.stars).toBe(0);
  });

  it("never goes past five", () => {
    expect(waveStars(hour({ period: 14, windFrom: 90 }))?.stars).toBe(5);
  });
});

describe("each swell on its own", () => {
  it("rates a 2 ft swell at 12 s under bigger short chop by the swell", () => {
    const chop = { height: 1.2, period: 4, direction: 270 };
    const swell = { height: ft(2), period: 12, direction: 270 };
    // The whole sea alone is chop, and has no stars.
    expect(waveStars(hour(chop))?.stars).toBe(0);
    const r = waveStars(hour({ ...chop, parts: [chop, swell] }));
    expect(r).toMatchObject({ stars: 5, potential: 5, sea: swell });
    // The face is the swell's own: a 3–4 ft face.
    expect(faceText(seaFace(r!.sea, 270), "ft")).toBe("3–4 ft face");
  });

  it("rates a tiny long swell on its own height, not the chop's", () => {
    const chop = { height: 1.5, period: 4, direction: 270 };
    const swell = { height: 0.1, period: 13, direction: 270 };
    const r = waveStars(hour({ ...chop, parts: [chop, swell] }));
    // A 1 ft face, where 1.5 m at 13 s would stand up to over 7 ft.
    expect(r).toMatchObject({ stars: 1, potential: 1, sea: swell });
    expect(r?.reasons).toContain("small");
    expect(faceText(seaFace(r!.sea, 270), "ft")).toBe("1 ft face");
  });

  it("no longer gives a big face or full stars to a tiny long swell under big chop", () => {
    // The whole sea mixes the chop's height with the swell's peak period.
    const whole = { height: 1.5, period: 13, direction: 270 };
    expect(waveStars(hour({ ...whole, windFrom: 90 }))?.stars).toBe(5);
    expect(faceFeet(seaFace(whole, 270))).toBeGreaterThanOrEqual(6);
    // Its parts: the chop, and 10 cm of swell at 13 s.
    const chop = { height: 1.5, period: 4, direction: 270 };
    const swell = { height: 0.1, period: 13, direction: 270 };
    const r = waveStars(hour({ ...whole, windFrom: 90, parts: [chop, swell] }));
    expect(r).toMatchObject({ stars: 1, potential: 1, sea: swell });
    expect(faceFeet(seaFace(r!.sea, 270))).toBe(1);
  });

  it("gives a tie to the taller face, whichever comes first", () => {
    // Lahinch, 26 December 2026: both have five stars by their period.
    const big = { height: 2.52, period: 11.9, direction: 270 };
    const small = { height: 0.66, period: 11.9, direction: 270 };
    for (const parts of [
      [small, big],
      [big, small],
    ])
      expect(waveStars(hour({ height: 2.6, parts }))?.sea).toEqual(big);
  });

  it("leaves the whole sea out wherever a part can be rated", () => {
    const whole = { height: 1, period: 11, direction: 270 };
    const part = { height: 0.3, period: 11, direction: 270 };
    expect(waveStars(hour({ ...whole, parts: [part] }))?.sea).toEqual(part);
  });

  it("falls back on the whole sea where no part can be rated", () => {
    const whole = { height: 1, period: 11, direction: 270 };
    const r = waveStars(
      hour({
        ...whole,
        parts: [{ height: 0.5, period: null, direction: 270 }],
      }),
    );
    expect(r?.sea).toEqual(whole);
    expect(waveStars(hour({ ...whole, parts: [] }))?.sea).toEqual(whole);
  });

  it("rates the hour by a part where the whole sea has no period", () => {
    const swell = { height: 1, period: 11, direction: 270 };
    expect(waveStars(hour({ period: null, parts: [swell] }))?.sea).toEqual(
      swell,
    );
    expect(waveStars(hour({ period: null, parts: [] }))).toBeNull();
  });

  it("judges each part's own reach against the beach", () => {
    // A swell running past the beach is no help, however long.
    const past = { height: 1, period: 14, direction: 90 };
    const straight = { height: 1, period: 8, direction: 270 };
    const r = waveStars(hour({ ...straight, parts: [past, straight] }));
    expect(r).toMatchObject({ stars: 2, sea: straight });
    expect(waveStars(hour({ ...straight, parts: [past] }))?.stars).toBe(0);
  });
});

it("does not call a five-star sea small for the star that the wind could not add", () => {
  const r = waveStars(
    hour({ height: 2, period: 14, windFrom: 90, windKn: 10 }),
  );
  expect(r).toMatchObject({ stars: 5, reasons: ["clean"] });
});

it("has no rating with no period", () => {
  expect(waveStars(hour({ period: null }))).toBeNull();
});
