import type { Spot } from "../force5/src/weather";
import { readPlaces } from "../force5/src/lastRead";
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
  const places = await readPlaces<(Spot & { id: string })[]>(
    `${import.meta.env.BASE_URL}riding-locations.json`,
    signal,
  );
  return places
    .filter((place) => place.id.startsWith("gb-"))
    .map((place) => ({
      ...place,
      kind: "spot",
      facing: shoreFacing(place.id),
    }));
}
