import { expect, it } from "vitest";
import type { Mentionable } from "../shared/types";
import { matchesFor } from "./matches";

const make = (
  kind: Mentionable["kind"],
  id: string,
  name: string,
  detail?: string,
): Mentionable => ({ kind, id, name, detail });
const ITEMS = [
  ...[1, 2, 3, 4].map((n) =>
    make("activities", `a${n}`, `Dollymount, Fri ${n} Sept`),
  ),
  make("events", "e1", "Beach clean", "Brandon Bay, Sun 14 September"),
  make("riders", "aoife", "Aoife"),
  make("spots", "brandon", "Brandon Bay"),
  make("spots", "inch", "Inch"),
];
const ids = (query: string, starred: string[] = []) =>
  matchesFor(ITEMS, query, starred).map((i) => i.id);

it("offers their own things, and starred spots, before anything is typed", () => {
  expect(ids("", ["inch"])).toEqual(["a1", "a2", "a3", "e1", "inch", "aoife"]);
});

it("puts friends before everything else, and before others as well named", () => {
  const friend = {
    ...make("riders", "brid", "Bríd", "Friend"),
    friend: true as const,
  };
  const items = [...ITEMS, make("riders", "brian", "Brian"), friend];
  const found = (query: string) =>
    matchesFor(items, query, []).map((i) => i.id);
  expect(found("").slice(0, 2)).toEqual(["brid", "a1"]);
  expect(found("").filter((id) => id === "brid")).toHaveLength(1);
  expect(found("br").slice(0, 2)).toEqual(["brid", "brandon"]);
});

it("finds by name first, then by kind and by detail", () => {
  expect(ids("bra")).toEqual(["brandon", "e1"]);
  expect(ids("clean")).toEqual(["e1"]);
  expect(ids("event")).toEqual(["e1"]);
  expect(ids("AOÍ")).toEqual(["aoife"]);
  expect(ids("nothing")).toEqual([]);
});
