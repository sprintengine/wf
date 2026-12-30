import { describe, expect, it } from "vitest";
import { eventDay } from "../events/shared/words";
import { eventFace, eventLine, hoursOn, shortName } from "./mapEvents";

describe("an event's circle", () => {
  it("is its picture, else its brand's name, else its kind's mark", () => {
    const none = { photoUrl: null, by: null, kind: "cleanup" as const };
    expect(eventFace({ ...none, photoUrl: "/a.jpg", by: "Halo" })).toEqual({
      picture: "/a.jpg",
    });
    expect(eventFace({ ...none, by: "Halo" })).toEqual({ letters: "Halo" });
    expect(eventFace(none)).toHaveProperty("icon");
    // Nothing in it to stand for it.
    expect(eventFace({ ...none, by: "?!" })).toHaveProperty("icon");
  });

  it("holds a short name whole and a longer one's initials", () => {
    expect(shortName("Halo")).toBe("Halo");
    expect(shortName("Copper Coast Foilers")).toBe("CCF");
    expect(shortName("the sailing & rowing club of Bray")).toBe("TSR");
    expect(shortName("Slipstream")).toBe("S");
    expect(shortName("Éire Foil")).toBe("ÉF");
  });
});

describe("an event in words", () => {
  it("says its kind, its hours and its day", () => {
    const at = { from: "10:00", to: "12:00" };
    expect(eventLine({ kind: "cleanup", ...at })).toBe(
      "Beach clean, 10:00 to 12:00",
    );
    expect(eventLine({ kind: "other", ...at })).toBe("10:00 to 12:00");
    expect(eventDay("2026-06-13", "2026-06-10")).toBe("Sat 13 June");
    expect(eventDay("2027-01-02", "2026-12-30")).toBe("Sat 2 January 2027");
  });

  it("offers an end on the same day", () => {
    expect(hoursOn("09:30", 2)).toBe("11:30");
    expect(hoursOn("22:00", 2)).toBe("23:59");
  });
});
