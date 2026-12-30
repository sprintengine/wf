/**
 * Whether a lost report and a found one may be the same thing: the same sort
 * of thing, found no earlier than it was lost, at the same spot or one near
 * enough for it to have drifted or been carried to.
 */
import type { Item, Kind } from "./types.js";

export const NEAR_KM = 25;

export interface Matchable {
  kind: Kind;
  item: Item;
  from: string;
  place: { lat: number; lon: number };
}

export function kmBetween(a: Matchable["place"], b: Matchable["place"]) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function mayMatch(a: Matchable, b: Matchable): boolean {
  if (a.kind === b.kind) return false;
  const [lost, found] = a.kind === "lost" ? [a, b] : [b, a];
  return (
    (lost.item === found.item ||
      lost.item === "other" ||
      found.item === "other") &&
    found.from >= lost.from &&
    kmBetween(lost.place, found.place) <= NEAR_KM
  );
}
