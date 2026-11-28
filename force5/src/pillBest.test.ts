import { describe, expect, it } from "vitest";
import {
  bestPills,
  byBest,
  type BestCandidate,
  type BestOptions,
} from "./pillBest";

const spot = (
  id: string,
  x: number,
  y: number,
  more: Partial<BestCandidate> = {},
): BestCandidate => ({
  id,
  x,
  y,
  w: 60,
  h: 26,
  stars: 3,
  favourite: false,
  figure: 15,
  says: `${id} says`,
  name: id,
  ...more,
});

const options = (more: Partial<BestOptions> = {}): BestOptions => ({
  most: 5,
  gap: 90,
  room: { l: 4, t: 4, r: 396, b: 700 },
  walls: [],
  ...more,
});

describe("byBest", () => {
  it("puts stars first, then favourites, then the figure, then the name", () => {
    const list = [
      spot("b", 0, 0, { stars: 2, figure: 30 }),
      spot("a", 0, 0, { stars: 4 }),
      spot("d", 0, 0, { stars: 2, favourite: true, figure: 5 }),
      spot("c", 0, 0, { stars: 2, figure: 31 }),
      spot("e", 0, 0, { stars: null, figure: 40 }),
      spot("aa", 0, 0, { stars: 2, figure: 30 }),
    ].sort(byBest);
    expect(list.map((s) => s.id)).toEqual(["a", "d", "c", "aa", "b", "e"]);
  });
});

describe("bestPills", () => {
  it("gives at most five pills, the best first", () => {
    const many = Array.from({ length: 9 }, (_, i) =>
      spot(`s${i}`, 40 + (i % 3) * 120, 60 + Math.floor(i / 3) * 120, {
        stars: i % 5,
      }),
    );
    const out = bestPills(many, options());
    expect(out).toHaveLength(5);
    expect(out.slice(0, 2)).toEqual(["s4", "s3"]);
  });

  it("keeps the spacing: a spot too close to a better one is a bead", () => {
    const out = bestPills(
      [
        spot("best", 100, 100, { stars: 5 }),
        spot("close", 160, 120, { stars: 4 }),
        spot("far", 300, 100, { stars: 1 }),
      ],
      options(),
    );
    expect(out).toEqual(["best", "far"]);
    // Spread first: the better spots further apart are chosen before a
    // closer one that would fit, which only fills a place left over.
    expect(
      bestPills(
        [
          spot("best", 100, 100, { stars: 5 }),
          spot("near", 200, 100, { stars: 4 }),
          spot("far", 300, 300, { stars: 3 }),
        ],
        options({ gap: 140, most: 2 }),
      ),
    ).toEqual(["best", "far"]);
  });

  it("spreads neighbours that say the same, then gives the twin the place left", () => {
    const same = { says: "↗ 13 kn" };
    const out = bestPills(
      [
        spot("a", 50, 100, { stars: 5, ...same }),
        spot("twin", 150, 100, { stars: 4, ...same }),
        spot("other", 150, 250, { stars: 3 }),
        spot("far twin", 300, 400, { stars: 2, ...same }),
      ],
      options(),
    );
    expect(out).toEqual(["a", "other", "far twin", "twin"]);
    // With room for three, the twin is the one left a bead.
    expect(
      bestPills(
        [
          spot("a", 50, 100, { stars: 5, ...same }),
          spot("twin", 150, 100, { stars: 4, ...same }),
          spot("other", 150, 250, { stars: 3 }),
          spot("far twin", 300, 400, { stars: 2, ...same }),
        ],
        options({ most: 3 }),
      ),
    ).toEqual(["a", "other", "far twin"]);
  });

  describe("zoomed in, a few spots filling the screen", () => {
    // Round an estuary near the city, as a phone saw it: every spot says the
    // same, each within the spread's reach of another, yet no two pills
    // (79 × 26) on their spots would touch.
    const pill = { w: 79, h: 26, says: "17 kn", stars: 3 };
    const estuary = [
      spot("north-shore", 221, 318, pill),
      spot("estuary", 237, 380, pill),
      spot("south-shore", 175, 427, pill),
      spot("inlet", 275, 461, pill),
    ];

    it("gives every spot with room for its pill a pill", () => {
      const out = bestPills(estuary, options());
      expect([...out].sort()).toEqual(
        ["estuary", "inlet", "north-shore", "south-shore"].sort(),
      );
    });

    it("never more than five, and none overlapping", () => {
      const bay = [
        ...estuary,
        spot("strand", 120, 200, pill),
        spot("harbour", 300, 560, pill),
        spot("point", 90, 600, pill),
        // On top of the estuary's: no room for both.
        spot("slip", 245, 386, pill),
      ];
      const out = bestPills(bay, options());
      expect(out).toHaveLength(5);
      expect(out).not.toEqual(expect.arrayContaining(["estuary", "slip"]));
      const boxes = out.map((id) => {
        const c = bay.find((b) => b.id === id)!;
        return { l: c.x - 39.5, r: c.x + 39.5, t: c.y - 13, b: c.y + 13 };
      });
      for (const [i, a] of boxes.entries())
        for (const b of boxes.slice(i + 1))
          expect(
            a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b,
            `${JSON.stringify(a)} on ${JSON.stringify(b)}`,
          ).toBe(false);
    });

    it("leaves a bead only where its pill would stand on another", () => {
      const out = bestPills(
        [
          spot("one", 200, 300, { ...pill, stars: 5 }),
          // Straight under it, its pill a few pixels clear: a pill.
          spot("under", 200, 335, { ...pill, stars: 4 }),
          // Beside it, the pills touching: a bead.
          spot("beside", 270, 305, { ...pill, stars: 3 }),
        ],
        options(),
      );
      expect(out).toEqual(["one", "under"]);
    });
  });

  it("leaves off a pill whose spot is off the map, or a control stands on", () => {
    const out = bestPills(
      [
        spot("off", 2, 100, { stars: 5 }),
        spot("dock", 200, 710, { stars: 5 }),
        spot("walled", 200, 300, { stars: 5 }),
        // Moved in off the edge, onto the control by it.
        spot("cornered", 390, 420, { stars: 5 }),
        spot("fine", 200, 100, { stars: 1 }),
      ],
      options({
        walls: [
          { l: 180, t: 280, r: 240, b: 320 },
          { l: 350, t: 400, r: 396, b: 440 },
        ],
      }),
    );
    expect(out).toEqual(["fine"]);
  });

  it("gives a spot by the map's edge its pill, moved in off it", () => {
    const out = bestPills(
      [
        spot("west", 10, 100, { stars: 5 }),
        spot("above the dock", 200, 695, { stars: 4 }),
      ],
      options(),
    );
    expect(out).toEqual(["west", "above the dock"]);
  });

  it("always keeps the spot the rider is at, first", () => {
    const out = bestPills(
      [
        spot("best", 100, 100, { stars: 5 }),
        spot("mine", 130, 110, { stars: 0 }),
      ],
      options({ keep: "mine" }),
    );
    expect(out).toEqual(["mine"]);
  });

  it("gives a spot with nothing to say no pill", () => {
    expect(
      bestPills([spot("inland", 100, 100, { says: "" })], options()),
    ).toEqual([]);
  });

  it("answers the same question the same way", () => {
    const list = Array.from({ length: 20 }, (_, i) =>
      spot(`s${i}`, (i * 37) % 380, (i * 53) % 680, { stars: i % 3 }),
    );
    expect(bestPills(list, options())).toEqual(
      bestPills([...list].reverse(), options()),
    );
  });
});
