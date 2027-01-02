import {
  createReadStream,
  existsSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Connect, type Plugin, type Rollup } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { redirectFor, renderMissing, renderPath } from "./mcp/pages/document";
import { dirSource } from "./mcp/api/source";
import { brandOf } from "./site/shared/brand";
import { isPicturePath, pictureResponse, shareHead } from "./share/api/share";
import type { HeadSpot } from "./mcp/pages/head";
import { STANDALONE_QUERY } from "./shared/web/install";
import { OPENFREEMAP } from "./force5/src/chartStyle";
import { FORECAST_BASE_META } from "./force5/src/urls";
import { OLDER_KEYS, VISITED_KEY, WELCOME_PARAM } from "./landing/web/visitor";

/**
 * The e2e build is a site of its own, served from a scratch tree.
 *
 * `public/weather` is ingest output and in a working checkout it holds the
 * owner's real forecast runs. The e2e suite must neither read nor write it, so
 * when E2E_SITE is set the public directory is `.e2e/public` — staged by
 * scripts/e2e-site.mjs from the committed files in `public/` plus freshly
 * generated synthetic weather — and the bundle is written to `.e2e/dist`.
 * Nothing in that build path opens `public/weather` at all, so real data can
 * neither leak into the served site nor be overwritten by the sample generator.
 */
// Declared here rather than pulling @types/node in for one lookup; the config
// runs in Node, and nothing else in the typed sources touches `process`.
declare const process: { env: Record<string, string | undefined> };
const e2e = Boolean(process.env.E2E_SITE);
// `npm run screens` reads which components a page drew from the browser's
// coverage, so its build keeps every function whole and says where it came from.
const screens = Boolean(process.env.SCREENS);

// In development the marketplace API runs as its own process (npm run
// market:api); proxying /api keeps the browser on one origin so no CORS or
// VITE_MARKET_API_URL is needed locally.
const marketApi = process.env.MARKET_API_PROXY ?? "http://127.0.0.1:8787";

/**
 * Ask for the map's chunk as the page opens, on the map's paths only.
 *
 * src/main.tsx imports the map (src/App.tsx) dynamically, so that a spot page,
 * /stars or /ai never downloads it. Left at that, the map's paths would fetch
 * the entry, run it, and only then ask for the map: one more round trip than
 * the single bundle it replaced, ~90 ms on a slow 4G profile. So the page's
 * head gets a few lines that, on the root and nowhere else, preload the map's
 * chunk, the chunks it imports and its stylesheet, beside
 * the entry. They are the same URLs, with the same `crossorigin`, that Vite's
 * own preload asks for when the import runs, so nothing is fetched twice.
 * The map's own first requests start from the entry (force5/src/boot.ts).
 *
 * A spot's page has its own list, for the same reason.
 *
 * The chart itself (force5/src/WindMap.tsx and MapLibre) is a chunk of its
 * own that the home page's list does not wait for: it is preloaded too, but
 * only on an address that opens on the full chart (`/?map`, the old
 * `/?chart`), where it is wanted at once.
 */
function preloadTheMap(): Plugin {
  let base = "/";
  let publicDir = "public";
  return {
    name: "wingfoil:preload-the-map",
    apply: "build",
    configResolved(config) {
      base = config.base;
      publicDir = config.publicDir;
    },
    transformIndexHtml: {
      order: "post",
      handler(_html, { bundle }) {
        if (!bundle) return;
        const chunks = Object.values(bundle).filter(
          (c): c is Rollup.OutputChunk => c.type === "chunk",
        );
        // Rollup leaves this chunk's facadeModuleId null, so it is found by
        // what it holds.
        const app = chunks.find(
          (c) =>
            c.isDynamicEntry &&
            c.moduleIds.some((id) => id.endsWith("/src/App.tsx")),
        );
        const entry = chunks.find((c) => c.isEntry);
        if (!app || !entry) throw new Error("preloadTheMap: no map chunk");
        // What the entry already brings in statically is not the map's to ask for.
        const byName = new Map(chunks.map((c) => [c.fileName, c]));
        const reach = (from: Rollup.OutputChunk, into: Set<string>) => {
          if (into.has(from.fileName)) return;
          into.add(from.fileName);
          for (const name of from.imports) {
            const next = byName.get(name);
            if (next) reach(next, into);
          }
        };
        const loaded = new Set<string>();
        reach(entry, loaded);
        const wanted = new Set<string>();
        reach(app, wanted);
        const files = [...wanted].filter((name) => !loaded.has(name));
        const urlsOf = (names: string[]) =>
          [
            ...names,
            ...names.flatMap((name) => [
              ...(byName.get(name)?.viteMetadata?.importedCss ?? []),
            ]),
          ].map((name) => `${base}${name}`);
        const urls = urlsOf(files);
        const chart = chunks.find(
          (c) =>
            c.isDynamicEntry &&
            c.moduleIds.some((id) => id.endsWith("/force5/src/WindMap.tsx")),
        );
        const chartFiles: string[] = [];
        if (chart) {
          const drawn = new Set<string>();
          reach(chart, drawn);
          for (const name of drawn)
            if (!loaded.has(name) && !wanted.has(name)) chartFiles.push(name);
        }
        // A spot's page (/spot/<id>): its code beside the entry, not after it.
        const spot = chunks.find(
          (c) =>
            c.isDynamicEntry &&
            c.moduleIds.some((id) => id.endsWith("/spot/web/SpotApp.tsx")),
        );
        if (!spot) throw new Error("preloadTheMap: no spot chunk");
        const spotDrawn = new Set<string>();
        reach(spot, spotDrawn);
        const spotUrls = urlsOf(
          [...spotDrawn].filter((name) => !loaded.has(name)),
        );
        const preload =
          `function(u){` +
          `var l=document.createElement("link");` +
          `l.crossOrigin="";l.href=u;` +
          `if(/\\.css$/.test(u)){l.rel="preload";l.as="style"}else l.rel="modulepreload";` +
          `document.head.appendChild(l)}`;
        // The landing page (landing/web/LandingApp.tsx) stands at the root
        // for a first-time visitor, and the map is not under it. There its
        // own chunk, its stylesheet and its first picture are preloaded
        // and the map is left alone. The test is landing/web/visitor.ts's
        // `opensLanding`, restated for the head, with the same keys.
        const landing = chunks.find(
          (c) =>
            c.isDynamicEntry &&
            c.moduleIds.some((id) =>
              id.endsWith("/landing/web/LandingApp.tsx"),
            ),
        );
        if (!landing) throw new Error("preloadTheMap: no landing chunk");
        const shown = new Set<string>();
        reach(landing, shown);
        const landingUrls = urlsOf(
          [...shown].filter((name) => !loaded.has(name)),
        );
        const firstVisit = process.env.VITE_LANDING_FIRST_VISIT !== "0";
        const isLanding =
          `location.pathname==="/"&&(/[?&]${WELCOME_PARAM}(=|&|$)/.test(location.search)||` +
          `${firstVisit}&&!matchMedia(${JSON.stringify(STANDALONE_QUERY)}).matches&&/^\\??$/.test(location.search)&&!function(){` +
          `try{return ${JSON.stringify([VISITED_KEY, ...OLDER_KEYS])}.some(function(k){return localStorage.getItem(k)!==null})}` +
          `catch(e){return true}}())`;
        // The phone's first screen (landing/web/live.ts, `opensOnMap`).
        const screen = "landing/phone-map.webp";
        if (!existsSync(join(publicDir, screen)))
          throw new Error(`preloadTheMap: no ${screen}`);
        const picture =
          `var p=document.createElement("link");p.rel="preload";p.as="image";` +
          `p.href=${JSON.stringify(`${base}${screen}`)};p.fetchPriority="high";` +
          `document.head.appendChild(p)`;
        // The hosts a page's first requests go to, met while its code is on its
        // way: the forecast's, named in the page as it is released
        // (scripts/release/release.mjs), and the map's tiles and lettering
        // (force5/src/chartStyle.ts). Not on the landing page, which has neither.
        const meet =
          `var meet=function(u){var l=document.createElement("link");` +
          `l.rel="preconnect";l.crossOrigin="";l.href=u;document.head.appendChild(l)};` +
          `var data=document.querySelector('meta[name="${FORECAST_BASE_META}"]');` +
          `if(!${isLanding}){` +
          `if(data&&/^https?:/.test(data.content))meet(new URL(data.content).origin);` +
          `if(location.pathname==="/"||location.pathname==="/index.html")meet(${JSON.stringify(OPENFREEMAP)})}`;
        return [
          { tag: "script", injectTo: "head", children: `(function(){${meet}})()` },
          {
            tag: "script",
            injectTo: "head",
            children:
              `if(/^\\/spot\\/[^/]+\\/?$/.test(location.pathname))${JSON.stringify(spotUrls)}.forEach(${preload});` +
              `else if(${isLanding}){${JSON.stringify(landingUrls)}.forEach(${preload});${picture}}` +
              `else if(location.pathname==="/"||location.pathname==="/index.html"){` +
              `${JSON.stringify(urls)}.forEach(${preload});` +
              `if(location.pathname==="/"&&/[?&](map|chart)(=|&|$)/.test(location.search))` +
              `${JSON.stringify(urlsOf(chartFiles))}.forEach(${preload})}`,
          },
        ];
      },
    },
  };
}

/**
 * The chart's static archives, which deployments read from the data host
 * (scripts/foildepth/publish.py: bathy/v…/, foildepth/v…/;
 * scripts/satellite/publish.py: satellite/v…/, intertidal/v…/), served by the
 * dev and preview servers at the same paths from `public-data/`, by range, so
 * the map works offline. They are not in `public/`, so no build ships them to
 * Pages. An archive that is not on disk (the national foilable-depth regions,
 * the satellite imagery and the intertidal heights, too large to commit) is
 * fetched from the data host in dev, range and all, when it is reachable; the
 * e2e site stages its own (scripts/e2e-site.mjs). The LiDAR layer's lidar/v…/
 * is not among them: the layer is off since 2026-10-24 (scripts/lidar/README.md).
 */
function staticData(): Plugin {
  const root = fileURLToPath(new URL("./public-data/", import.meta.url));
  const upstream =
    process.env.STATIC_DATA_UPSTREAM ?? "https://data.wingfoil.ie/";
  const middleware =
    (proxy: boolean): Connect.NextHandleFunction =>
    (req, res, next) => {
      const path = decodeURIComponent((req.url ?? "").split("?")[0]);
      const match =
        /^\/((?:foildepth|bathy|satellite|intertidal)\/v[0-9a-f]+\/[\w.-]+)$/.exec(
          path,
        );
      if (!match || (req.method !== "GET" && req.method !== "HEAD"))
        return next();
      const file = join(root, match[1]);
      if (!existsSync(file)) {
        if (!proxy || e2e) return next();
        const range = req.headers.range;
        fetch(upstream + match[1], { headers: range ? { range } : {} })
          .then(async (r) => {
            res.statusCode = r.status;
            for (const h of ["content-type", "content-range", "etag"]) {
              const v = r.headers.get(h);
              if (v) res.setHeader(h, v);
            }
            res.end(Buffer.from(await r.arrayBuffer()));
          })
          .catch(() => {
            res.statusCode = 504;
            res.end();
          });
        return;
      }
      const size = statSync(file).size;
      const ranged = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
      const start = ranged ? Number(ranged[1]) : 0;
      const end = ranged?.[2]
        ? Math.min(Number(ranged[2]), size - 1)
        : size - 1;
      if (start > end) {
        res.statusCode = 416;
        res.setHeader("content-range", `bytes */${size}`);
        return res.end();
      }
      res.statusCode = ranged ? 206 : 200;
      res.setHeader(
        "content-type",
        file.endsWith(".json")
          ? "application/json"
          : "application/octet-stream",
      );
      res.setHeader("accept-ranges", "bytes");
      res.setHeader("content-length", String(end - start + 1));
      if (ranged)
        res.setHeader("content-range", `bytes ${start}-${end}/${size}`);
      if (req.method === "HEAD") return res.end();
      createReadStream(file, { start, end }).pipe(res);
    };
  return {
    name: "wingfoil:static-data",
    configureServer(server) {
      server.middlewares.use(middleware(true));
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware(false));
    },
  };
}

/**
 * The pages the Pages worker answers itself (mcp/pages/worker.ts), answered
 * the same way by the preview server, so a crawler and the e2e suite see the
 * status, the title and the crawlable text production sends. Vite's own
 * single-page fallback would answer a missing spot 200 and leave every path
 * with the map's head. `/spots` redirects to `/`, as the worker does. A
 * forecast file that is not published is a 404, as on the data host.
 */
const shareDeps = (root: string) => ({
  source: dirSource(root),
  api: marketApi,
});

/** The pictures of shared pages (share/api/share.ts), from the files in `root`. */
const pictures =
  (root: string): Connect.NextHandleFunction =>
  (req, res, next) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (req.method !== "GET" || !isPicturePath(url.pathname)) return next();
    pictureResponse(url, shareDeps(root)).then(async (answer) => {
      res.statusCode = answer.status;
      answer.headers.forEach((value, name) => res.setHeader(name, value));
      res.end(Buffer.from(await answer.arrayBuffer()));
    }, next);
  };

function servedPages(): Plugin {
  let outDir = "dist";
  return {
    name: "wingfoil:served-pages",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use(pictures(server.config.publicDir));
    },
    configurePreviewServer(server) {
      server.middlewares.use(pictures(outDir));
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") return next();
        const requestUrl = new URL(
          req.url ?? "/",
          `http://${req.headers.host ?? "localhost"}`,
        );
        const { pathname } = requestUrl;
        if (
          /^\/(weather|marine)\/[\w./-]+$/.test(pathname) &&
          !existsSync(join(outDir, pathname))
        ) {
          res.statusCode = 404;
          return res.end();
        }
        const dest = redirectFor(requestUrl);
        if (
          dest &&
          (dest.pathname !== requestUrl.pathname ||
            dest.search !== requestUrl.search)
        ) {
          res.statusCode = 301;
          res.setHeader("location", `${dest.pathname}${dest.search}`);
          return res.end();
        }
        let spots: Map<string, HeadSpot>;
        let template: string;
        try {
          const list = JSON.parse(
            readFileSync(join(outDir, "riding-locations.json"), "utf8"),
          ) as HeadSpot[];
          spots = new Map(list.map((spot) => [spot.id, spot]));
          template = readFileSync(join(outDir, "index.html"), "utf8");
        } catch {
          return next();
        }
        const rendered = renderPath(
          template,
          requestUrl.pathname,
          spots,
          await shareHead(requestUrl, shareDeps(outDir)),
          {
            brand: brandOf(requestUrl),
            ukOpen: process.env.VITE_SITE_UK === "1",
          },
        );
        if (!rendered) return next();
        res.statusCode = rendered.status;
        res.setHeader("content-type", "text/html; charset=utf-8");
        if (rendered.noindex) res.setHeader("x-robots-tag", "noindex");
        if (req.method === "HEAD") return res.end();
        res.end(rendered.html);
      });
    },
  };
}

/**
 * The page every unknown address gets: the app itself, which draws the site's
 * missing page in the usual top bar, light or dark (src/main.tsx,
 * `isMissingPath`). Written beside index.html, so a host that answers unknown
 * paths with 404.html answers them with the right status too, and Pages keeps
 * its single-page fallback off, which would answer each of them 200.
 */
function missingPage(): Plugin {
  let outDir = "dist";
  return {
    name: "wingfoil:missing-page",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const html = renderMissing(
        readFileSync(join(outDir, "index.html"), "utf8"),
      );
      writeFileSync(join(outDir, "404.html"), html);
    },
  };
}

// Tailwind is configured in CSS, not here: ui/theme.css is the theme and the
// list of directories scanned for class names. There is no tailwind.config.js.
/**
 * How a place was researched (when, and how sure of it we are) is kept with
 * the place in data/locations and checked by the tests. No page reads it, so
 * it is not sent to one: some 15 kB of every rider's first download.
 */
const RESEARCH_ONLY = new Set([
  "retrievedAt",
  "verificationStatus",
  "launchVerified",
]);

function placesWithoutResearch(): Plugin {
  return {
    name: "places-without-research",
    enforce: "pre",
    transform(code, id) {
      if (!/\/data\/locations\/[^/]+\.json$/.test(id)) return null;
      const kept = JSON.parse(code, (key, value: unknown) =>
        RESEARCH_ONLY.has(key) ? undefined : value,
      ) as unknown;
      return { code: JSON.stringify(kept), map: null };
    },
  };
}

export default defineConfig({
  plugins: [
    placesWithoutResearch(),
    react(),
    tailwindcss(),
    preloadTheMap(),
    staticData(),
    servedPages(),
    missingPage(),
  ],
  publicDir: e2e ? ".e2e/public" : "public",
  build: {
    outDir: e2e ? ".e2e/dist" : "dist",
    ...(screens ? { minify: false, sourcemap: true } : {}),
    rollupOptions: {
      output: {
        // MapLibre and React change far less often than the site: in chunks of
        // their own they stay in the browser's cache across a deploy, instead
        // of being downloaded again inside a map chunk whose hash moved.
        manualChunks(id) {
          // Code only: a stylesheet placed in a chunk is loaded with it.
          if (id.endsWith(".css")) return;
          if (id.includes("/node_modules/maplibre-gl/")) return "maplibre";
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id))
            return "react";
        },
      },
    },
  },
  server: { proxy: { "/api": { target: marketApi, changeOrigin: true } } },
  preview: { proxy: { "/api": { target: marketApi, changeOrigin: true } } },
});
