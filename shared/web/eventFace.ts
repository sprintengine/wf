/** The circle an event has on the map (src/MapEvents.tsx) and in a spot's list. */
import type { ItemFace } from "../../force5/src/mapItems";
import type { MapEvent } from "../../events/shared/types";
import { EVENT_KIND_ICONS } from "./eventKindIcons";
import { faceColours } from "../../ui/Avatar";

/**
 * A brand or club's name as a circle has room for it: a short one whole, a
 * longer one's initials ("Copper Coast Foilers" is CCF).
 */
export function shortName(name: string): string {
  const words = name
    .split(/[\s-]+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word));
  const whole = words.join(" ");
  if ([...whole].length <= 4) return whole;
  return words
    .slice(0, 3)
    .map((word) => [...word][0].toUpperCase())
    .join("");
}

export function eventFace({
  photoUrl,
  by,
  kind,
}: Pick<MapEvent, "photoUrl" | "by" | "kind">): ItemFace {
  if (photoUrl) return { picture: photoUrl };
  const letters = by && shortName(by);
  return letters
    ? { letters, ...faceColours(by) }
    : { icon: EVENT_KIND_ICONS[kind], ...faceColours(kind) };
}
