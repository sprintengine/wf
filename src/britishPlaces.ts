import type { Spot } from "../force5/src/weather";
import { shoreFacing } from "../force5/src/shoreFacing";
import { FEATURES } from "../shared/web/features";

/**
 * Britain's riding places, for the map and the finder, or none while they are
 * switched off (VITE_FEATURE_BRITAIN). They are read from the site's own
 * riding-locations.json, which scripts/british-places.mjs gives them to when
 * the site is built, so the bundle never carries them.
 */
export async function britishPlaces(signal?: AbortSignal): Promise<Spot[]> {
  if (!FEATURES.britain) return [];
  const res = await fetch(`${import.meta.env.BASE_URL}riding-locations.json`, {
    signal,
    cache: "no-cache",
  });
  if (!res.ok) throw new Error("The spots could not be loaded.");
  return ((await res.json()) as (Spot & { id: string })[])
    .filter((place) => place.id.startsWith("gb-"))
    .map((place) => ({
      ...place,
      kind: "spot",
      facing: shoreFacing(place.id),
    }));
}
