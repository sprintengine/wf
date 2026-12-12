import { describe, expect, it } from "vitest";
import { placePeek, type Box, type PeekRoom } from "./SpotPeek";

/** A phone's screen, under its top controls and over its dock. */
const room: PeekRoom = { left: 8, right: 352, top: 62, bottom: 740, avoid: [] };
const pill = (x: number, y: number): Box => ({
  left: x - 29,
  right: x + 29,
  top: y - 11,
  bottom: y + 11,
});

describe("placePeek", () => {
  it("stands to the pill's right, level with it, growing out of its side", () => {
    expect(placePeek(pill(80, 300), 120, 60, room)).toEqual({
      left: 115,
      top: 270,
      origin: "0 30px",
    });
  });

  it("goes to the left where the right has no room", () => {
    expect(placePeek(pill(300, 300), 120, 60, room)).toEqual({
      left: 145,
      top: 270,
      origin: "100% 30px",
    });
  });

  it("goes below where neither side has room, held inside the screen", () => {
    expect(placePeek(pill(180, 300), 200, 60, room)).toEqual({
      left: 80,
      top: 317,
      origin: "100px 0",
    });
  });

  it("keeps above the dock, and clear of the buttons over it", () => {
    const low = placePeek(pill(80, 720), 120, 60, room)!;
    expect(low.top + 60).toBeLessThanOrEqual(room.bottom);
    const buttons = { left: 308, right: 352, top: 644, bottom: 740 };
    expect(
      placePeek(pill(150, 700), 150, 60, { ...room, avoid: [buttons] }),
    ).toEqual({ left: 75, top: 623, origin: "75px 100%" });
  });

  it("stands aside while the pill is off the screen", () => {
    expect(placePeek(pill(80, 20), 120, 60, room)).toBeNull();
  });
});
