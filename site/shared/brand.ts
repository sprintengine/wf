/**
 * The names this one site goes by. wingfoil.ie and wingfoiler.co.uk are the
 * same build, the same deployment and the same data; the address a reader came
 * to picks the wordmark, the name in the titles and where the words place it.
 * Adding a brand is one entry in BRANDS.
 *
 * The Pages worker reads the brand of each request (mcp/pages/worker.ts) for
 * the HTML and the files a crawler reads; the app reads its own address
 * (`BRAND`). Any other host (staging, a preview, localhost) is wingfoil.ie,
 * and there `?brand=uk` shows another and keeps it for the tab. A preview whose
 * host begins with a brand's id (`uk.<project>.pages.dev`,
 * .github/workflows/uk-preview.yml) is that brand.
 */
export type BrandId = "ie" | "uk";

export interface Brand {
  id: BrandId;
  /** The site's name, as it is written: its address. */
  name: string;
  /**
   * The name in the wordmark's two parts: the word, and the ending in the
   * accent, where it is set in words. The mark itself is drawn (ui/Wordmark.tsx),
   * and wingfoiler's has no ending.
   */
  mark: readonly [string, string];
  host: string;
  origin: string;
  /** Hosts that are only sent on to `host`. */
  aliases: readonly string[];
  /** The page's language, `en-IE`, and what search is told each page is for. */
  lang: string;
  /** Where the site is about, in a sentence: "in Ireland". */
  place: string;
  /** The same in a title or a heading, where "the" is dropped. */
  placeTitle: string;
  /** What the maps open on: west-south, east-north. */
  view: readonly [readonly [number, number], readonly [number, number]];
  /** Where the finder looks for spots with nothing else to go on. */
  centre: { readonly lat: number; readonly lon: number };
  /** The picture a link shows (public/, scripts/share-pictures.ts). */
  shareImage: string;
  /** The folder its icons are in, under public/ and as an address: "/". */
  icons: string;
}

export const BRANDS: Readonly<Record<BrandId, Brand>> = {
  ie: {
    id: "ie",
    name: "wingfoil.ie",
    mark: ["wingfoil", ".ie"],
    host: "wingfoil.ie",
    origin: "https://wingfoil.ie",
    aliases: ["www.wingfoil.ie", "wingfoiler.ie", "www.wingfoiler.ie"],
    lang: "en-IE",
    place: "Ireland",
    placeTitle: "Ireland",
    view: [
      [-10.75, 51.38],
      [-5.42, 55.42],
    ],
    centre: { lat: 53.4, lon: -7.9 },
    shareImage: "og.png",
    icons: "/",
  },
  uk: {
    id: "uk",
    name: "wingfoiler.co.uk",
    mark: ["wingfoiler", ""],
    host: "wingfoiler.co.uk",
    origin: "https://wingfoiler.co.uk",
    aliases: ["www.wingfoiler.co.uk"],
    lang: "en-GB",
    place: "the UK and Ireland",
    placeTitle: "UK and Ireland",
    view: [
      [-10.75, 49.9],
      [1.9, 59],
    ],
    // The Solent: the middle of Britain is a long way from any water.
    centre: { lat: 50.75, lon: -1.2 },
    shareImage: "og-uk.png",
    icons: "/uk/",
  },
};

export const HOME_BRAND = BRANDS.ie;

const all = Object.values(BRANDS);

/** Britain's riding places are on both sites once they are switched on. */
const isBritish = (spot: { id: string }) => spot.id.startsWith("gb-");

/**
 * How many of `spots` are in the place a brand's own words name: wingfoil.ie's
 * "Ireland: 149 spots" counts Ireland's, though Britain's are on it too.
 */
export const spotsAtHome = (
  spots: Iterable<{ id: string }>,
  brand: Brand,
): number =>
  [...spots].filter((spot) => brand.id !== "ie" || !isBritish(spot)).length;

/** The same brand, its `place` stretched to take in every one of `spots`. */
export const brandFor = (
  spots: Iterable<{ id: string }>,
  brand: Brand = BRAND,
): Brand =>
  brand.id === "ie" && [...spots].some(isBritish)
    ? { ...brand, place: "Ireland and the UK" }
    : brand;

/** The brand whose own address `hostname` is, or null on any other host. */
export const brandOfHost = (hostname: string): Brand | null =>
  all.find((b) => b.host === hostname) ?? null;

/** The brand `hostname` is another name for, to be sent on to its address. */
export const brandOfAlias = (hostname: string): Brand | null =>
  all.find((b) => b.aliases.includes(hostname)) ?? null;

/** The brand a preview was asked for, by `?brand=`. Never read on a brand's own address. */
export const brandAsked = (search: string): Brand | null => {
  const id = new URLSearchParams(search).get("brand");
  return all.find((b) => b.id === id) ?? null;
};

/** The brand a preview's host is named for, or null. */
const brandOfPreview = (hostname: string): Brand | null =>
  all.find((b) => hostname.startsWith(`${b.id}.`)) ?? null;

/** The brand a request is for: its host's, else the one asked for, else wingfoil.ie. */
export const brandOf = (url: URL): Brand =>
  brandOfHost(url.hostname) ??
  brandAsked(url.search) ??
  brandOfPreview(url.hostname) ??
  HOME_BRAND;

const KEPT = "wingfoil.brand";

/** The page's own brand. Outside a browser (the worker, the tests), wingfoil.ie. */
function pageBrand(): Brand {
  const at = (globalThis as { location?: { hostname: string; search: string } })
    .location;
  if (!at?.hostname) return HOME_BRAND;
  const own = brandOfHost(at.hostname);
  if (own) return own;
  try {
    const asked = brandAsked(at.search);
    if (asked) sessionStorage.setItem(KEPT, asked.id);
    const kept = sessionStorage.getItem(KEPT);
    return (
      all.find((b) => b.id === (asked?.id ?? kept)) ??
      brandOfPreview(at.hostname) ??
      HOME_BRAND
    );
  } catch {
    return brandAsked(at.search) ?? brandOfPreview(at.hostname) ?? HOME_BRAND;
  }
}

export const BRAND: Brand = pageBrand();

/**
 * A file or page written for wingfoil.ie, in `brand`'s name and at its
 * address: the sitemap, robots.txt, llms.txt and the web manifest.
 */
export function inBrand(text: string, brand: Brand): string {
  if (brand.id === HOME_BRAND.id) return text;
  // Not data.wingfoil.ie, the data host both read.
  return text
    .replace(/(?<![\w.-])wingfoil\.ie(?![\w-])/g, brand.host)
    .replaceAll(`/${HOME_BRAND.shareImage}`, `/${brand.shareImage}`)
    .replace(
      /(?<=")\/(?=(?:favicon\.ico|apple-touch-icon\.png|icon-(?:maskable-)?\d+\.png)")/g,
      brand.icons,
    );
}
