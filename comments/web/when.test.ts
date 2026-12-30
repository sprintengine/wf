import { describe, expect, it } from "vitest";
import { commentWhen } from "./when";

const when = (at: string, now: string) =>
  commentWhen(Date.parse(at), Date.parse(now));

describe("when a comment was left", () => {
  it("is said on Irish days", () => {
    // Half past midnight on the 2nd in Ireland, still the 1st in UTC.
    const now = "2026-07-01T23:30:00Z";
    expect(when("2026-07-01T23:05:00Z", now)).toBe("Today, 00:05");
    expect(when("2026-07-01T13:05:00Z", now)).toBe("Yesterday, 14:05");
    expect(when("2026-06-12T13:05:00Z", now)).toBe("12 June");
    expect(when("2025-05-03T13:05:00Z", now)).toBe("3 May 2025");
  });

  it("knows yesterday across a clock change", () => {
    expect(when("2026-10-25T00:30:00Z", "2026-10-26T00:10:00Z")).toBe(
      "Yesterday, 01:30",
    );
  });
});
