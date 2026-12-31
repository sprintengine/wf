/**
 * The site's own /api/mcp, on Cloudflare Pages: the MCP server of
 * mcp/api/server.ts, bundled into the built site as `_worker.js` by
 * scripts/build-pages-worker.mjs.
 *
 * Production has no API server, only the static site, so without this every
 * client the /ai page sends to https://wingfoil.ie/api/mcp got Pages' 404 page
 * for a GET and an empty 405 for a POST. `_routes.json` (public/) runs this
 * worker for the paths it names; every other path is a static file, with
 * `_redirects` and `_headers` applied as before, and costs no invocation.
 *
 * Files are read where the map reads them: the ingest output (`weather/`,
 * `marine/`) from the base `configure-site` writes into index.html at deploy
 * (scripts/release/release.mjs, force5/src/urls.ts), so one build serves
 * staging's data on staging and production's in production; everything else
 * (`riding-locations.json`) from the site's own files. A site with no such tag
 * (a development build) reads both from itself.
 *
 * It answers the watch app's short forecast under /api/watch too
 * (mcp/api/watch.ts), from the same files.
 *
 * It also answers the map, the spot index, the spot pages, /stars and /ai
 * with index.html under their own title, description and a short document a
 * crawler can read without running the app (head.ts, document.ts).
 * `_routes.json` names those paths too, and /market, /community (the same
 * HTML as the map, kept out of search) and /spots (the finder's old address,
 * redirected to /). A spot page for a place that does not exist is index.html
 * too, for the app to say so, but answered 404: `_redirects` alone would
 * have answered it 200.
 *
 * The site has a second name, wingfoiler.co.uk (site/shared/brand.ts): the same
 * files, with each page, and the files a crawler reads, sent in the name of the
 * host that was asked.
 *
 * A shared spot, day, event, activity, or lost or found thing is sent with what a chat
 * shows of its link, and /share/… is the picture in it (share/api/share.ts).
 */
import { Hono } from "hono";
import type { RidingSpot } from "../api/forecast.js";
import {
  deployedSource,
  httpSource,
  type ForecastSource,
} from "../api/httpSource.js";
import { createMcpRouter } from "../api/server.js";
import {
  UK_WARNINGS_FEED,
  UK_WARNINGS_PATH,
  readMetOfficeFeed,
} from "../../force5/src/ukWarnings.js";
import { spotIdFromPath } from "../../force5/src/siteNav.js";
import {
  isPicturePath,
  pictureResponse,
  shareHead,
  type ShareDeps,
} from "../../share/api/share.js";
import { createWatchRouter } from "../api/watch.js";
import { brandOf, inBrand } from "../../site/shared/brand.js";
import { redirectFor, renderPath } from "./document.js";
import {
  isMissingSpot,
  isPagePath,
  isSharedPath,
  isStubPath,
  pageHead,
  type HeadSpot,
} from "./head.js";

/** The binding Pages gives an advanced-mode worker for the static files. */
interface Env {
  ASSETS: { fetch: typeof fetch };
}

/**
 * The API's address, written in by scripts/build-pages-worker.mjs from the one
 * the site is built with; not there where the site has no API.
 */
declare const SHARE_API: string | null | undefined;

/** VITE_SITE_UK: wingfoiler.co.uk is open to the public (document.ts `BrandedFor`). */
declare const SITE_UK: boolean | undefined;
const ukOpen = typeof SITE_UK !== "undefined" && SITE_UK;

/** The files a crawler or a phone reads by the site's name, sent in each brand's. */
const NAMED_FILES = new Set([
  "/robots.txt",
  "/sitemap.xml",
  "/llms.txt",
  "/manifest.webmanifest",
]);

/** A named file for another brand than wingfoil.ie, whose own it is as it stands. */
async function namedFile(request: Request, env: Env): Promise<Response> {
  const file = await env.ASSETS.fetch(request);
  const brand = brandOf(new URL(request.url));
  if (brand.id === "ie" || !file.ok || request.method !== "GET") return file;
  const headers = new Headers(file.headers);
  headers.delete("content-length");
  headers.delete("etag");
  const text = inBrand(await file.text(), brand).replace(
    "spot in Ireland",
    `spot in ${brand.place}`,
  );
  return new Response(text, { status: file.status, headers });
}

/**
 * The Met Office's warnings, read from its feed when they are asked for and
 * kept a minute (force5/src/ukWarnings.ts says why not by an hourly job).
 */
async function ukWarnings(origin: string): Promise<Response> {
  const kept = keptAnswers();
  const key = `${origin}/${UK_WARNINGS_PATH}`;
  const had = await kept?.match(key);
  if (had) return had;
  try {
    const feed = await fetch(UK_WARNINGS_FEED, {
      headers: { Accept: "application/rss+xml, application/xml" },
      signal: AbortSignal.timeout(10000),
    });
    if (!feed.ok) throw new Error(`The feed answered ${feed.status}`);
    const answer = Response.json(
      readMetOfficeFeed(await feed.text(), Date.now()),
      { headers: { "Cache-Control": "public, max-age=60" } },
    );
    await kept?.put(key, answer.clone());
    return answer;
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}

const FORECAST_BASE = /<meta name="wingfoil:forecast-base" content="([^"]+)"/;

/** The forecast base index.html names, or this origin's root when it names none. */
export function forecastBase(html: string, origin: string): string {
  const named = FORECAST_BASE.exec(html)?.[1]?.replace(/&amp;/g, "&");
  return new URL(named ?? "/", origin).href;
}

/**
 * One source per isolate, so its read cache (five minutes for the pointer
 * manifests) is shared by the requests the isolate answers. A failed
 * read of index.html is not kept: the next request tries again.
 */
let reading: Promise<{ source: ForecastSource; dataBase: string }> | undefined;

function sourceFor(origin: string, env: Env) {
  reading ??= (async () => {
    const index = await env.ASSETS.fetch(new URL("/", origin).href);
    if (!index.ok) throw new Error(`index.html answered ${index.status}`);
    const dataBase = forecastBase(await index.text(), origin);
    const data = httpSource(dataBase);
    const site = httpSource(origin, {
      fetch: (url, init) =>
        new URL(String(url)).pathname === `/${UK_WARNINGS_PATH}`
          ? ukWarnings(origin)
          : env.ASSETS.fetch(url, init),
    });
    return { source: deployedSource(data, site), dataBase };
  })().catch((error) => {
    reading = undefined;
    throw error;
  });
  return reading;
}

let app: Promise<Hono> | undefined;

function appFor(request: Request, env: Env): Promise<Hono> {
  app ??= (async () => {
    const origin = new URL(request.url).origin;
    const { source, dataBase } = await sourceFor(origin, env);
    return new Hono()
      .route(
        "/api/mcp",
        // The spot card links to this site, and loads its pictures from the
        // data host the map reads.
        createMcpRouter({ source, site: origin, dataBase }),
      )
      .route("/api/watch", createWatchRouter({ source }));
  })().catch((error) => {
    app = undefined;
    throw error;
  });
  return app;
}

/**
 * The riding places, by id, for their pages' heads: the site's own
 * riding-locations.json, read once per isolate as the MCP server reads it. A
 * failed read is not kept.
 */
let spots: Promise<ReadonlyMap<string, HeadSpot>> | undefined;

function spotsFor(origin: string, env: Env) {
  spots ??= (async () => {
    const res = await env.ASSETS.fetch(
      new URL("/riding-locations.json", origin).href,
    );
    if (!res.ok)
      throw new Error(`riding-locations.json answered ${res.status}`);
    const list = (await res.json()) as HeadSpot[];
    return new Map(list.map((spot) => [spot.id, spot] as const));
  })().catch((error) => {
    spots = undefined;
    throw error;
  });
  return spots;
}

/** What a chat is told of a page (share/api/share.ts) is read with. */
const shareDeps = async (origin: string, env: Env): Promise<ShareDeps> => ({
  source: (await sourceFor(origin, env)).source,
  api: typeof SHARE_API === "undefined" ? null : SHARE_API,
});

/** As much of Cloudflare's own cache as this uses. */
interface KeptAnswers {
  match(url: string): Promise<Response | undefined>;
  put(url: string, answer: Response): Promise<void>;
}

/** Cloudflare's own cache, which no other runtime has. */
const keptAnswers = () =>
  (globalThis as { caches?: { default?: KeptAnswers } }).caches?.default;

/** The picture of a shared page, kept where it was drawn for as long as it says. */
async function picture(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const kept = keptAnswers();
  const had = await kept?.match(url.href);
  if (had) return had;
  const drawn = await pictureResponse(url, await shareDeps(url.origin, env));
  if (drawn.ok && drawn.headers.get("Cache-Control") !== "no-store")
    await kept?.put(url.href, drawn.clone());
  return drawn;
}

/**
 * A page this worker answers itself: index.html, as `_redirects` would have
 * served it, with that path's head and crawlable body. Its status and headers
 * are index.html's, less a length the rewrite has changed; a spot no place
 * has is a 404, and a stub, a shared event or a point on the water is kept out
 * of search.
 */
async function withPage(request: Request, env: Env): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  const shared = isSharedPath(url.pathname);
  if (!isPagePath(url.pathname) && !isStubPath(url.pathname) && !shared)
    return null;
  const spots = await spotsFor(url.origin, env).catch(
    () => new Map<string, HeadSpot>(),
  );
  // A spot page whose places could not be read stays the static file, and
  // the next request reads them again. Home and the index do not need a list.
  if (
    !isStubPath(url.pathname) &&
    !shared &&
    !isMissingSpot(url.pathname, spots) &&
    !pageHead(url.pathname, spots)
  )
    return null;
  const index = await env.ASSETS.fetch(new URL("/", url.origin).href);
  if (!index.ok) return null;
  const share =
    shared || spotIdFromPath(url.pathname) !== null
      ? await shareDeps(url.origin, env)
          .then((deps) =>
            shareHead(url, {
              ...deps,
              spots: spots as ReadonlyMap<string, RidingSpot>,
            }),
          )
          .catch(() => null)
      : null;
  const rendered = renderPath(await index.text(), url.pathname, spots, share, {
    brand: brandOf(url),
    ukOpen,
  });
  if (!rendered) return null;
  const headers = new Headers(index.headers);
  headers.delete("content-length");
  headers.delete("etag");
  if (rendered.noindex) headers.set("X-Robots-Tag", "noindex");
  return new Response(request.method === "HEAD" ? null : rendered.html, {
    status: rendered.status,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/mcp" || url.pathname === "/api/mcp/") {
      const mcp = await appFor(request, env);
      // Hono's routes have no trailing slash; a client given one still reaches it.
      url.pathname = "/api/mcp";
      return mcp.fetch(new Request(url, request));
    }
    if (url.pathname === `/${UK_WARNINGS_PATH}`) return ukWarnings(url.origin);
    if (url.pathname.startsWith("/api/watch/"))
      return (await appFor(request, env)).fetch(request);
    if (
      isPicturePath(url.pathname) &&
      (request.method === "GET" || request.method === "HEAD")
    )
      return picture(request, env);
    if (NAMED_FILES.has(url.pathname)) return namedFile(request, env);
    const dest = redirectFor(url);
    if (dest) return Response.redirect(dest.toString(), 301);
    return (await withPage(request, env)) ?? env.ASSETS.fetch(request);
  },
};
