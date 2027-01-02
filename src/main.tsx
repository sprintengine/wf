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
import PagesOverMap from "./PagesOverMap";
import SpotPages from "./SpotPages";
import {
  isAccountAreaPath,
  isSettingsPath,
  isAddWebcamPath,
  isPointsPath,
  isAiPath,
  isCommunityPath,
  isEventPath,
  isInfoPath,
  isLostFoundPath,
  isMarketPath,
  isMissingPath,
  hasNotifications,
  isNotificationsPath,
  isRidersPath,
  isAwardPath,
  isSharedSessionPath,
  isSpotPath,
  isSwitchedOffPath,
  isTrackPath,
  spotIdFromPath,
  asksChart,
} from "../force5/src/siteNav";
import { PREFS_KEY } from "../force5/src/prefs";
import { openingPath } from "./lastView";
import { hasVisited, markVisited, opensLanding } from "../landing/web/visitor";
import { readSignInRequest } from "../shared/web/signedIn";
import { applyTheme, watchTheme } from "../shared/web/theme";
import { onFirstVisit } from "../shared/web/firstVisit";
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

// The marketplace is its own bundle; the map never loads it and it never
// loads the map. Everything under /market goes there — which is also what the
// shared site menu links to, from the same one match.
const MarketApp = React.lazy(() => import("../market/web/MarketApp"));
// Switched off (shared/web/features.ts), /market was sent on to `/` above.
const isMarket = FEATURES.market && isMarketPath(window.location.pathname);

// The community is the third bundle, split off the same way: everything under
// /community, and nothing of it in the map's chunk or the marketplace's.
const CommunityApp = React.lazy(() => import("../community/web/CommunityApp"));
const isCommunity =
  FEATURES.community && isCommunityPath(window.location.pathname);

// The page that adds the forecast to an AI assistant, at /ai: a fourth bundle,
// split off the same way.
const AiApp = React.lazy(() => import("../ai/web/AiApp"));
const isAi = isAiPath(window.location.pathname);

// A riding place's own page, at /spot/<id>, and "Our model, explained" at
// /stars: a fifth bundle, split off the same way (isSpotPath matches both). It
// reads the forecast's pure modules and never the map.
// Its first requests go out beside its code (force5/src/boot.ts), and a link
// from one spot to another is drawn in place (src/SpotPages.tsx).
const isSpot = isSpotPath(window.location.pathname);
if (spotIdFromPath(window.location.pathname)) startEarly(spotFirstRequests());

// A rider's own session on the chart, at /track, from a file they open
// (spot/web/track): a bundle of its own, which loads the map only once there
// is a track to draw.
const TrackPage = React.lazy(() => import("../spot/web/track/TrackPage"));
const isTrack = isTrackPath(window.location.pathname);

// A rider's account, with what they have saved, their friends, what they have
// added and their settings (src/AccountPages.tsx). It is drawn as a page over
// the map, which is only loaded once a part of it needs the map.
const isAccount =
  isAccountAreaPath(window.location.pathname) &&
  !isSettingsPath(window.location.pathname);

// Another rider's saved sessions and the leaderboards (spot/web/riders): a
// bundle of its own, which loads the map once a session is opened. Switched off, its paths were sent on to `/` above.
const RidersApp = React.lazy(() => import("../spot/web/riders/RidersApp"));
const isRiders =
  FEATURES.sessions && !isAccount && isRidersPath(window.location.pathname);

// The page of an event and of a session that is on the map, each a bundle of its
// own. Pressed on the map, they open over it (src/PagesOverMap.tsx); this is a
// link to one. Switched off, their paths were sent on to `/` above.
const EventPage = React.lazy(() => import("../spot/web/events/EventPage"));
const isEvent = FEATURES.events && isEventPath(window.location.pathname);
const SharedSessionPage = React.lazy(
  () => import("../spot/web/riders/SharedSessionPage"),
);
const isSession =
  FEATURES.sessions && isSharedSessionPath(window.location.pathname);
const AwardPage = React.lazy(() => import("../spot/web/riders/AwardPage"));
const isAward = FEATURES.sessions && isAwardPath(window.location.pathname);

// What has happened at a rider's favourite spots, and to what they wrote.
const NotificationsPage = React.lazy(
  () => import("../spot/web/notifications/NotificationsPage"),
);
const isNotifications =
  hasNotifications(FEATURES) && isNotificationsPath(window.location.pathname);

// Lost and found (spot/web/lostfound): a bundle of its own in the spot pages'
// frame. Switched off, its path was sent on to `/` above.
const LostFoundPage = React.lazy(
  () => import("../spot/web/lostfound/LostFoundPage"),
);
const isLostFound =
  FEATURES.lostFound && isLostFoundPath(window.location.pathname);

// How points work, at /points. Switched off, it was sent on to `/` above.
const PointsPage = React.lazy(() => import("../spot/web/points/PointsPage"));
const isPoints =
  FEATURES.points && !isAccount && isPointsPath(window.location.pathname);

// Filming a view for a webcam, at /add-webcam. The map in it loads with the video.
const AddWebcam = React.lazy(() => import("../spot/web/video/AddWebcam"));
const isAddWebcam =
  FEATURES.comments && isAddWebcamPath(window.location.pathname);

// An address nothing answers: the site's missing page, in the usual top bar.
// It stands in the spot bundle, which holds that bar without the map.
const MissingPage = React.lazy(() => import("../spot/web/MissingPage"));
// The privacy policy, the terms of use and the support page, at /privacy,
// /terms and /support: plain text pages, a sixth bundle split off the same
// way, so none of them downloads the map or the forecast.
const InfoApp = React.lazy(() => import("../info/web/InfoApp"));
const isInfo = isInfoPath(window.location.pathname);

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
else if (
  isLanding ||
  isMarket ||
  isCommunity ||
  isAi ||
  isSpot ||
  isInfo ||
  isTrack ||
  isRiders ||
  isNotifications ||
  isLostFound ||
  isEvent ||
  isSession ||
  isAward ||
  isPoints ||
  isAddWebcam ||
  isMissing
) {
  // A page that had opened over the map (src/PagesOverMap.tsx) and was loaded
  // again: the entries behind it were made without a page load, so the browser
  // only changes the address on the way back. What is there has to be loaded.
  const loadedAt = window.location.pathname;
  if ((window.history.state as { overMap?: unknown } | null)?.overMap)
    window.addEventListener("popstate", () => {
      if (window.location.pathname !== loadedAt) window.location.reload();
    });
  root.render(
    <React.StrictMode>
      <PageBoundary>
        <Suspense fallback={null}>
          {isLanding ? (
            <LandingApp />
          ) : isMissing ? (
            <MissingPage />
          ) : isMarket ? (
            <MarketApp />
          ) : isCommunity ? (
            <CommunityApp />
          ) : isAi ? (
            <AiApp />
          ) : isTrack ? (
            <TrackPage />
          ) : isInfo ? (
            <InfoApp />
          ) : isRiders ? (
            <RidersApp />
          ) : isNotifications ? (
            <NotificationsPage />
          ) : isLostFound ? (
            <LostFoundPage />
          ) : isEvent ? (
            <EventPage />
          ) : isPoints ? (
            <PointsPage />
          ) : isAddWebcam ? (
            <AddWebcam />
          ) : isSession ? (
            <SharedSessionPage />
          ) : isAward ? (
            <AwardPage />
          ) : (
            <SpotPages />
          )}
        </Suspense>
      </PageBoundary>
    </React.StrictMode>,
  );
} else if (isAccount) {
  const LateMap = React.lazy(() => {
    startEarly(mapFirstRequests(openingMapModel(false)));
    return loadMap();
  });
  root.render(
    <React.StrictMode>
      <PageBoundary>
        <PagesOverMap Map={LateMap} />
      </PageBoundary>
    </React.StrictMode>,
  );
} else {
  // The map's manifest and places, alongside its chunk rather than after it
  // (force5/src/boot.ts): the full chart's own model where the page opens on
  // the chart, ECMWF on the Spot finder.
  startEarly(mapFirstRequests(openingMapModel(asksChart(window.location))));
  // The AI page, /stars and the spot pages open over it from its links, and
  // the way back is the map as it was (src/PagesOverMap.tsx).
  void loadMap().then(
    ({ default: App }) =>
      root.render(
        <React.StrictMode>
          <PageBoundary>
            <PagesOverMap Map={App} />
          </PageBoundary>
        </React.StrictMode>,
      ),
    () => root.render(<FailedPage />),
  );
}
