import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  forgetRemembered,
  remember,
  remembered,
  REMEMBERED_LIMIT,
  REMEMBERED_MAX_AGE_MS,
  REMEMBERED_MAX_LENGTH,
  unremember,
} from "./remembered";
import { setSignedInHint } from "./signedIn";

const ana = { loaded: true, signedIn: true, userId: "u_ana" };
const ben = { loaded: true, signedIn: true, userId: "u_ben" };
const nobody = { loaded: true, signedIn: false, userId: null };
const notYet = { loaded: false, signedIn: false, userId: null };

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    get length() {
      return kept.size;
    },
    key: (i: number) => [...kept.keys()][i] ?? null,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  });
});

describe("what a section last answered", () => {
  it("is drawn again for the same reader, and for nobody else", () => {
    remember("feed", ana, [1, 2]);
    expect(remembered("feed", ana)).toEqual([1, 2]);
    expect(remembered("feed", ben)).toBeNull();
    expect(remembered("feed", nobody)).toBeNull();
  });

  it("is drawn before the sign-in has loaded where it is whoever was here", () => {
    remember("feed", ana, [1]);
    setSignedInHint(true);
    expect(remembered("feed", notYet)).toEqual([1]);
    setSignedInHint(false);
    expect(remembered("feed", notYet)).toBeNull();
    remember("feed", nobody, [2]);
    expect(remembered("feed", notYet)).toEqual([2]);
  });

  it("goes when somebody else reads, and when they sign out", () => {
    remember("feed", ana, [1]);
    remember("other", ben, [2]);
    expect(remembered("feed", ana)).toBeNull();
    expect(remembered("feed", ben)).toBeNull();
    forgetRemembered();
    expect(localStorage.length).toBe(0);
  });

  it("is not kept before it is known who asked, past three days, or too long", () => {
    remember("feed", notYet, [1]);
    expect(localStorage.length).toBe(0);
    remember("feed", nobody, [1], 1000);
    expect(remembered("feed", nobody, 1000 + REMEMBERED_MAX_AGE_MS)).toBeNull();
    remember("feed", nobody, "x".repeat(REMEMBERED_MAX_LENGTH));
    expect(remembered("feed", nobody)).toBeNull();
  });

  it("keeps the newest, and lets one be taken out", () => {
    for (let i = 0; i <= REMEMBERED_LIMIT; i++)
      remember(`t${i}`, nobody, i, 1000 + i);
    expect(remembered("t0", nobody, 2000)).toBeNull();
    expect(remembered("t1", nobody, 2000)).toBe(1);
    unremember("t1");
    expect(remembered("t1", nobody, 2000)).toBeNull();
  });
});
