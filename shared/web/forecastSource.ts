/**
 * The published forecast, read by the browser through the MCP server's own
 * reader (mcp/api/httpSource.ts), so a page that reduces the bundles with
 * mcp/api/forecast.ts reads them exactly as an agent does.
 *
 * Paths go where the map sends them: the ingest output under `weather/` and
 * `marine/` to the forecast base (force5/src/urls.ts, which may be a CDN), and
 * the site's own files — `riding-locations.json` — to the site. Every read
 * revalidates, as the map's do: a pointer manifest is replaced in place when a
 * run publishes.
 *
 * The models' pointers are read through the map's own cache
 * (force5/src/manifests.ts), so a spot opened over the map does not ask again
 * for what the map has, nor the map for what the spot's page read.
 */
import { takeEarly } from "../../force5/src/boot";
import { MODEL_CATALOG } from "../../force5/src/catalog";
import {
  ManifestUnavailableError,
  expireManifest,
  loadAnyManifest,
} from "../../force5/src/manifests";
import { forecastUrl } from "../../force5/src/urls";
import {
  RUN_FILE,
  SOURCE_TTL_MS,
  cached,
  fetchJson,
  type ForecastSource,
} from "../../mcp/api/httpSource";

/** Where one published path is fetched from, absolute. */
export function publishedUrl(
  path: string,
  site = import.meta.env.BASE_URL,
  forecast: (path: string) => string = forecastUrl,
  origin = globalThis.location?.href ?? "http://localhost/",
): string {
  const url = /^(weather|marine)\//.test(path)
    ? forecast(path)
    : `${site.replace(/\/?$/, "/")}${path}`;
  return new URL(url, origin).href;
}

/** A request that the entry made already (force5/src/boot.ts), or a new one. */
const early: typeof fetch = (url, init) =>
  takeEarly(String(url)) ?? fetch(url, init);

/** The model whose pointer each published path is. */
const POINTERS = new Map(
  MODEL_CATALOG.map((entry) => [entry.manifestUrl, entry.id]),
);

/**
 * A model's pointer from the map's cache: null when it is not published. The
 * map asks more of a pointer than a spot's page does (its tiles, say), so one
 * the map refuses is read again here, by `own`, for the page to judge.
 */
const readPointer = (
  id: string,
  own: () => Promise<unknown | null>,
): Promise<unknown | null> =>
  loadAnyManifest(id).catch((reason: unknown) => {
    if (!(reason instanceof ManifestUnavailableError)) return own();
    if (reason.status === 404) return null;
    throw reason;
  });

export function siteSource(): ForecastSource {
  const files = cached(
    (path) =>
      fetchJson(publishedUrl(path), path, early, {
        // A run's own files never change (their directory is named for what is
        // in it), so the browser's copy is as good as asking.
        cache: RUN_FILE.test(path) ? "default" : "no-cache",
      }),
    SOURCE_TTL_MS,
    Date.now,
  );
  return {
    json(path) {
      const model = POINTERS.get(path);
      return model
        ? readPointer(model, () => files.json(path))
        : files.json(path);
    },
    forget(path) {
      const model = POINTERS.get(path);
      if (model) expireManifest(model);
      files.forget?.(path);
    },
    part: (path, start, length) => readPart(publishedUrl(path), start, length),
  };
}

/**
 * Some bytes of a file, unzipped and parsed. A host that answers no ranges
 * sends the whole file, and the part is cut from it here.
 */
export async function readPart(
  url: string,
  start: number,
  length: number,
  get: typeof fetch = fetch,
): Promise<unknown> {
  const response = await get(url, {
    headers: { Range: `bytes=${start}-${start + length - 1}` },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`A part answered ${response.status}.`);
  const body = await response.arrayBuffer();
  const part =
    response.status === 206 ? body : body.slice(start, start + length);
  if (part.byteLength !== length)
    throw new Error("A part is not the length that was asked for.");
  return new Response(
    new Blob([part]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).json();
}
