/** What the land takes from the wind before it reaches the water. */

/**
 * How much of the wind's push is lost at a distance behind something this tall.
 * The lee of trees or a bluff reaches some fifty times their height out over
 * the water (Markfort and others, 2010).
 */
export const lost = (away: number, tall: number) =>
  tall > 0 ? 0.85 * Math.exp((-3 * away) / (50 * tall)) : 0;
/** Air that has crossed any land arrives slowed, and takes some hundreds of metres of water to pick up again. */
export const slowed = (fetch: number) => 0.45 * Math.exp(-fetch / 400);
/** The share of the wind that is left this far from a shore with trees or high ground this tall. */
export const reaches = (fetch: number, tall: number) =>
  Math.sqrt((1 - lost(fetch, tall)) * (1 - slowed(fetch)));
