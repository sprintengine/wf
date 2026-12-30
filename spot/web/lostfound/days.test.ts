import { describe, expect, it } from "vitest";
import { reportDays } from "./days";

describe("reportDays", () => {
  const said = (from: string, to: string, today = "2026-06-10") =>
    reportDays({ from, to }, today);
  it("says a day once and a month once", () => {
    expect(said("2026-06-07", "2026-06-07")).toBe("7 June");
    expect(said("2026-06-06", "2026-06-08")).toBe("6 to 8 June");
    expect(said("2026-05-30", "2026-06-02")).toBe("30 May to 2 June");
  });
  it("names a year that is not this one", () => {
    expect(said("2025-12-30", "2025-12-30", "2026-01-02")).toBe(
      "30 December 2025",
    );
    expect(said("2025-12-30", "2026-01-01", "2026-01-02")).toBe(
      "30 December 2025 to 1 January",
    );
  });
});
