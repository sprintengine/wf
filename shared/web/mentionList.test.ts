import { beforeEach, expect, it, vi } from "vitest";
import type { Mentionable } from "../../comments/shared/types";
import {
  MISSED_FRESH_MS,
  dropMentions,
  forgetMention,
  keptMentions,
  mentionList,
  rememberMention,
  staleMentions,
} from "./mentionList";

const A: Mentionable = { kind: "events", id: "a", name: "Beach clean" };
const B: Mentionable = { kind: "events", id: "b", name: "Race" };
const HOUR = 3600 * 1000;
const NOW = 1e12;

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  });
  dropMentions();
});

it("asks once an hour, and once for two at a time", async () => {
  const ask = vi.fn(async () => ({ items: [A] }));
  await Promise.all([mentionList("me", ask, NOW), mentionList("me", ask, NOW)]);
  expect(await mentionList("me", ask, NOW + HOUR - 1)).toEqual([A]);
  expect(ask).toHaveBeenCalledTimes(1);
  await mentionList("me", ask, NOW + HOUR);
  expect(ask).toHaveBeenCalledTimes(2);
});

it("asks again after a minute for a name that is not in it", async () => {
  const ask = vi.fn(async () => ({ items: [A] }));
  await mentionList("me", ask, NOW);
  await mentionList("me", ask, NOW + MISSED_FRESH_MS - 1, MISSED_FRESH_MS);
  expect(ask).toHaveBeenCalledTimes(1);
  await mentionList("me", ask, NOW + MISSED_FRESH_MS, MISSED_FRESH_MS);
  expect(ask).toHaveBeenCalledTimes(2);
});

it("takes what is added, changed and removed here without asking", async () => {
  const ask = vi.fn(async () => ({ items: [A] }));
  rememberMention(B);
  expect(keptMentions("me")).toBeNull();
  await mentionList("me", ask, NOW);
  rememberMention(B);
  rememberMention({ ...A, name: "Beach clean 2" });
  expect(keptMentions("me")?.map((i) => i.name)).toEqual([
    "Race",
    "Beach clean 2",
  ]);
  forgetMention("events", "a");
  expect(await mentionList("me", ask, NOW + 1)).toEqual([B]);
  expect(ask).toHaveBeenCalledTimes(1);
  staleMentions();
  expect(keptMentions("me")).toEqual([B]);
  await mentionList("me", ask, NOW + 2);
  expect(ask).toHaveBeenCalledTimes(2);
});

it("is one person's, and asks again after a failure", async () => {
  await mentionList("me", async () => ({ items: [A] }), NOW);
  expect(keptMentions("you")).toBeNull();
  await expect(
    mentionList("you", () => Promise.reject(new Error("offline")), NOW),
  ).rejects.toThrow("offline");
  expect(await mentionList("you", async () => ({ items: [B] }), NOW)).toEqual([
    B,
  ]);
  expect(keptMentions("me")).toBeNull();
});
