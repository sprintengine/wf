import { describe, expect, it, vi } from "vitest";
import { tilesOf, waterIn } from "./coast";

/** Off Dollymount, a few kilometres each way. */
const BOX = [-6.17, 53.32, -6.08, 53.38] as const;

describe("the water round an activity", () => {
  it("is read from a few tiles, however large the box", () => {
    for (const wide of [0.002, 0.03, 0.4, 5]) {
      const tiles = tilesOf([-6.17, 53.32, -6.17 + wide, 53.32 + wide / 2]);
      expect(tiles.length).toBeGreaterThan(0);
      expect(tiles.length).toBeLessThanOrEqual(4);
    }
    // The tile that Dollymount is in.
    expect(tilesOf(BOX)).toContainEqual({ z: 11, x: 988, y: 663 });
  });

  it("is none where the tiles cannot be read, for a picture without it", async () => {
    const get = vi.fn(async () => new Response("busy", { status: 503 }));
    expect(await waterIn(BOX, get)).toBeNull();
    expect(get).toHaveBeenCalledOnce();
  });
});
