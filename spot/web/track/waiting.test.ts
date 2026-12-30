import { afterEach, describe, expect, it, vi } from "vitest";
import { sessionOf } from "../../../sessions/shared/track";
import { forgetWaiting, keepWaiting, takeWaiting } from "./waiting";

/** Ten minutes due north off Dollymount, a point a second. */
const session = sessionOf(
  Array.from({ length: 600 }, (_, i) => ({
    lat: 53.36 + i * 0.00005,
    lon: -6.14,
    time: Date.parse("2026-09-13T13:00:00Z") + i * 1000,
  })),
)!;

describe("a session kept while its rider signs in", () => {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
  afterEach(() => {
    kept.clear();
    vi.unstubAllGlobals();
  });

  it("comes back once, with the distance they chose to hide", () => {
    vi.stubGlobal("sessionStorage", storage);
    keepWaiting(session, 1000);
    const back = takeWaiting();
    expect(back?.hide).toBe(1000);
    expect(back?.session.runs.flat()).toEqual(session.runs.flat());
    expect(takeWaiting()).toBeNull();
  });

  it("is forgotten when they cancel, and is nothing when it can't be read", () => {
    vi.stubGlobal("sessionStorage", storage);
    keepWaiting(session, 200);
    forgetWaiting();
    expect(takeWaiting()).toBeNull();
    keepWaiting(session, 200);
    for (const key of kept.keys()) kept.set(key, "{");
    expect(takeWaiting()).toBeNull();
  });

  it("is not kept where storage is off", () => {
    vi.stubGlobal("sessionStorage", undefined);
    expect(() => keepWaiting(session, 200)).not.toThrow();
    expect(takeWaiting()).toBeNull();
  });
});
