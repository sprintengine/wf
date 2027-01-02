import React, { Suspense } from "react";
import ReactDOM from "react-dom/client";
// The base every section stands on. The map's own stylesheets (MapLibre's,
// map.css, dock.css, panels.css) are imported by src/App.tsx and travel in
// its chunk.
import "./styles.css";
import "../ui/fonts.css";
import "../ui/theme.css";
import {
  mapFirstRequests,
  openingMapModel,
  spotFirstRequests,
  startEarly,
} from "../force5/src/boot";
import { FEATURES } from "../shared/web/features";
import { FailedPage, PageBoundary } from "../ui/Failed";
import { latePage } from "./latePage";
import PagesOverMap, { isOverPath } from "./PagesOverMap";
import {
  isHelpPath,
  isMissingPath,
  isSettingsPath,
  isSwitchedOffPath,
  spotIdFromPath,
  asksChart,
} from "../force5/src/siteNav";
import { PREFS_KEY } from "../force5/src/prefs";
import { openingPath } from "./lastView";
import { hasVisited, markVisited, opensLanding } from "../landing/web/visitor";
import { readSignInRequest } from "../shared/web/signedIn";
import { applyTheme, watchTheme } from "../shared/web/theme";
import { onFirstVisit } from "../shared/web/firstVisit";
import { startShell } from "../shared/web/shell";
import { isStandalone, startInstall } from "../shared/web/install";

// Light or dark, following the system until the rider picks (the head has
// already painted the first frame in it: index.html).
//
// Not in the landing page's own frames (landing/web/live.ts): there the site is
// a picture of itself, always dark, and keeps nothing on the reader's device.
if (window.self === window.top) watchTheme();
else {
  Storage.prototype.setItem = () => {};
  // The page may bring the settings that the picture is taken with, as the
  // frame's name.
  const { getItem } = Storage.prototype;
  Storage.prototype.getItem = function (key) {
    return (key === PREFS_KEY && window.name) || getItem.call(this, key);
  };
  applyTheme("dark");
}

// A section switched off in this build (shared/web/features.ts) is not there.
// The host answers its paths with the app all the same (public/_redirects), so
// the reader is sent on to the map at its own address, `/`, rather than shown
// the map under one that names a page that does not exist. Replaced, not
// pushed, so Back does not return to it; and before anything reads the URL.
if (isSwitchedOffPath(window.location.pathname, FEATURES))
  window.history.replaceState(
    null,
    "",
    "/" + window.location.search + window.location.hash,
  );

// The site's root is the spot finder, and the full chart is the root with
// `?map` or a spot. The finder's old address, /spots, and the chart's old
// word, `?chart`, are put right before the map reads them (src/lastView.ts).
const opening = openingPath(window.location.pathname, window.location.search);
if (opening)
  window.history.replaceState(null, "", opening + window.location.hash);

// The landing page, for a first-time visitor to the root, and for anybody at
// `/?welcome` (landing/web/visitor.ts): a bundle of its own, so the map is
// not fetched under it. Every other page leaves its mark on the device, and
// the root is the Spot finder there from then on. The end-to-end build keeps
// the bare root for the Spot finder (`VITE_LANDING_FIRST_VISIT=0`), since
// every one of its tests starts as a first-time visitor.
const LandingApp = React.lazy(() => import("../landing/web/LandingApp"));
const returning = hasVisited();
// The installed site opens on the forecast, whatever its own storage says.
const firstVisits =
  import.meta.env.VITE_LANDING_FIRST_VISIT !== "0" && !isStandalone();
const isLanding = opensLanding(window.location, returning, firstVisits);
// Sent from the site's other address to sign in, which opens once it has loaded.
readSignInRequest();
// Installing it, on a phone. Not in the landing page's frames, and not while
// the first visit lasts: the tour is offered on that one (src/Tour.tsx).
if (window.self === window.top) startInstall(returning && !onFirstVisit());
if (!isLanding) markVisited(undefined, firstVisits);
// The page kept on the device, for the next time there is no signal.
if (window.self === window.top && !isLanding) startShell();

// Every other page (the marketplace, the community, a spot's page, the account
// and the rest: src/PagesOverMap.tsx lists them) is a bundle of its own, drawn
// alone at its own address, and the map is not loaded until a link asks for it.
// A spot's first requests go out beside its code (force5/src/boot.ts).
if (spotIdFromPath(window.location.pathname)) startEarly(spotFirstRequests());

// An address nothing answers: the site's missing page, in the usual top bar.
// It stands in the spot bundle, which holds that bar without the map.
const MissingPage = React.lazy(() => import("../spot/web/MissingPage"));
// The kit gallery, at /ui, under the dev server only. The mode is a constant in
// a build, and `vite build` is "production" whatever the shell says, so the
// import it guards is dropped there and no gallery chunk is written: in
// production /ui is the missing page, as any other unknown path is. `import.meta.env.DEV` would
// not do: it follows NODE_ENV, and a shell that exports NODE_ENV=development
// makes `npm run build` a development build that ships the gallery.
const Gallery =
  import.meta.env.MODE === "development"
    ? React.lazy(() => import("../ui/Gallery"))
    : null;
const isGallery = /^\/ui\/?$/.test(window.location.pathname);
const isMissing = isMissingPath(window.location.pathname);

// The wind map, at / alone: a bundle of its own like the others, so that a spot page, /stars or /ai never downloads
// MapLibre and the map's 1.6 MB.
//
// Imported rather than `React.lazy`, and rendered once it is here. A lazy
// component suspends on the first render, and React holds back the content
// that replaces a committed fallback for up to 300 ms (FALLBACK_THROTTLE_MS):
// measured on a phone profile, that put the map's first paint ~150 ms and a
// usable map ~165 ms behind the single bundle it replaced. Nothing is drawn
// meanwhile, as nothing was while the single bundle was being parsed.
const loadMap = () => import("./App");

// The forecast as tools for an agent working in this tab (WebMCP), on every
// page: a bundle of its own, fetched only by a browser that has a model context.
if ("modelContext" in document || "modelContext" in navigator)
  void import("../mcp/web/webmcp").then(({ startWebMcp }) => startWebMcp());

const root = ReactDOM.createRoot(document.getElementById("root")!);

if (Gallery && isGallery)
  root.render(
    <React.StrictMode>
      <Suspense fallback={null}>
        <Gallery />
      </Suspense>
    </React.StrictMode>,
  );
else if (isLanding || isMissing)
  root.render(
    <React.StrictMode>
      <PageBoundary>
        <Suspense fallback={null}>
          {isLanding ? <LandingApp /> : <MissingPage />}
        </Suspense>
      </PageBoundary>
    </React.StrictMode>,
  );
else if (isOverPath(window.location.pathname)) {
  const map = latePage<object>(loadMap);
  // The settings and Help are drawn over the map, so it is wanted at once.
  const { pathname } = window.location;
  if (isSettingsPath(pathname) || isHelpPath(pathname))
    startEarly(mapFirstRequests(openingMapModel(false)));
  root.render(
    <React.StrictMode>
      <PageBoundary>
        <PagesOverMap Map={map.Page} load={map.load} />
      </PageBoundary>
    </React.StrictMode>,
  );
} else {
  // The map's manifest and places, alongside its chunk rather than after it
  // (force5/src/boot.ts): the full chart's own model where the page opens on
  // the chart, ECMWF on the Spot finder.
  startEarly(mapFirstRequests(openingMapModel(asksChart(window.location))));
  void loadMap().then(
    ({ default: App }) =>
      root.render(
        <React.StrictMode>
          <PageBoundary>
            <PagesOverMap Map={App} load={loadMap} />
          </PageBoundary>
        </React.StrictMode>,
      ),
    () => root.render(<FailedPage />),
  );
}
