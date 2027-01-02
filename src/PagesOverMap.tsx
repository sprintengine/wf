/**
 * The map, with a rider's account and its settings, Help, the AI page, "Our model, explained", the spot pages, the
 * information pages (privacy, terms, support) and the page of each thing riders
 * put on the map (an event, a shared session, something lost or found) opened
 * over it rather than in its place.
 *
 * Each of those is a bundle of its own (src/main.tsx), and a link to one used
 * to be a page load: coming back from /ai rebooted the map, its manifests,
 * its tiles and every layer drawn again. Opened from the map, they are now
 * drawn over it, with the URL pushed, while the map stays mounted underneath,
 * hidden and inert. Back, the page's own way back to the chart and Escape all
 * take the rider to the map exactly as it was.
 *
 * Only links are taken over: a page loaded at /ai or /spot/… is drawn alone,
 * as before, and a link to the marketplace, the community or the map on
 * another spot (`/?spot=…`) is still a page load. The map is the spot finder
 * (`/`) or the full chart (`/?map`), whichever the page opened
 * over; a link to the one it was is the way back to it as it was, and a link
 * to the other brings that one up in the map's place. Help's tour (`/?tour`)
 * is the way back with that open over whichever it is.
 *
 * The settings and Help are always over the map, loaded at their own address
 * too: they show what the map has read (src/settingsData.ts, src/helpData.ts).
 * The rest of the account, loaded at its own address, has no map under it until
 * one of them is opened.
 */
import React, {
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  CHART_HREF,
  FINDER_HREF,
  asksChart,
  mapAsk,
  type MapAsk,
  isAiPath,
  isAccountAreaPath,
  isEventPath,
  isHelpPath,
  isInfoPath,
  isLostFoundPath,
  isSettingsPath,
  isSharedSessionPath,
  isSpotPath,
} from "../force5/src/siteNav";
import { OPEN_EVENT } from "../shared/web/openPage";
import { answerTour, offersTour } from "../shared/web/firstVisit";
import { PageBoundary } from "../ui/Failed";

const AiApp = React.lazy(() => import("../ai/web/AiApp"));
const loadSpotApp = () => import("../spot/web/SpotApp");
const LazySpotApp = React.lazy(loadSpotApp);
/**
 * A spot's page once its code is here (the idle load below), drawn as it is: a
 * lazy component suspends even then, and React holds back what replaces a
 * fallback for up to 300 ms.
 */
let ReadySpotApp: React.ComponentType | null = null;
const readySpotApp = () =>
  loadSpotApp().then((app) => {
    ReadySpotApp = app.default;
    return app;
  });
const AccountPages = React.lazy(() => import("./AccountPages"));
const HelpPage = React.lazy(() => import("./HelpPage"));
const InfoApp = React.lazy(() => import("../info/web/InfoApp"));
const EventPage = React.lazy(() => import("../spot/web/events/EventPage"));
const SharedSessionPage = React.lazy(
  () => import("../spot/web/riders/SharedSessionPage"),
);
const LostFoundPage = React.lazy(
  () => import("../spot/web/lostfound/LostFoundPage"),
);

/** Said on the window as the last page over the map closes. */
export const MAP_BACK_EVENT = "wingfoil:back";

/**
 * Said on the window once a page over the map has handed the reader back to
 * it for what the menu asked (`detail`, a MapAsk): the map (src/App.tsx)
 * opens it.
 */
export const MAP_ASK_EVENT = "wingfoil:ask";

/** Said on the window by the map when the menu asks for the tour. */
export const TOUR_EVENT = "wingfoil:tour";
// It goes from page to page, over them all.
const Tour = React.lazy(() => import("./Tour"));

/** How long after the map is mounted a spot's page is made ready. */
const WARM_AFTER_MS = 4000;
/** How long the mouse rests on a spot before its forecast is read. */
const REST_MS = 120;

/** The rider's browser asks for less data. */
const savesData = () =>
  !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

/** The spot whose card or pill this is in, or null. */
const spotUnder = (target: EventTarget | null) => {
  const at =
    target instanceof Element
      ? target.closest<HTMLElement>("[data-spot-card], [data-spot-id]")
      : null;
  return at?.dataset.spotCard ?? at?.dataset.spotId ?? null;
};

/** The paths drawn over the map when a link from it asks for one. */
export const isOverPath = (pathname: string) =>
  isAccountAreaPath(pathname) ||
  isHelpPath(pathname) ||
  isAiPath(pathname) ||
  isSpotPath(pathname) ||
  isInfoPath(pathname) ||
  isEventPath(pathname) ||
  isSharedSessionPath(pathname) ||
  isLostFoundPath(pathname);

/** How many pages over the map this history entry is, 0 for the map itself. */
const depth = (): number => {
  const state = window.history.state as { overMap?: unknown } | null;
  return typeof state?.overMap === "number" ? state.overMap : 0;
};

const here = () =>
  window.location.pathname + window.location.search + window.location.hash;

/**
 * The link a click follows on this origin, or null when it should be left to
 * the browser: another tab or window, a download, a modified click.
 */
export function followedLink(event: MouseEvent): URL | null {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return null;
  const target = event.target as Element | null;
  const link = target?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!link || link.hasAttribute("download")) return null;
  if (link.target && link.target !== "_self") return null;
  const url = new URL(link.href, window.location.href);
  return url.origin === window.location.origin ? url : null;
}

/** Whether the map has to be there: seen, or read by the page over it. */
const needsMap = (over: string | null) => {
  if (over === null) return true;
  const { pathname } = new URL(over, window.location.origin);
  return !isAccountAreaPath(pathname) || isSettingsPath(pathname);
};

export default function PagesOverMap({ Map }: { Map: React.ComponentType }) {
  // The page over the map (its path, query and hash), or null for the map.
  const [over, setOver] = useState<string | null>(() =>
    isOverPath(window.location.pathname) ? here() : null,
  );
  // The map, once it was needed, for as long as the page is open.
  const [mapped, setMapped] = useState(() => needsMap(over));
  if (!mapped && needsMap(over)) setMapped(true);
  // The map's own query when the first page opened over it: a link back to
  // the map with another (`/?spot=…`) is a page load, as the map reads it once.
  const mapSearch = useRef(over ? "" : window.location.search);
  const page = useRef<HTMLDivElement>(null);
  // What the menu asked the map for from a page over it: once the map is
  // back and no longer inert, it opens it.
  const asked = useRef<MapAsk | null>(null);
  // The tour: offered on a first visit, or on, from the menu. An address that
  // asks for it is read here, before the map takes the word out of it.
  const [tour, setTour] = useState<"offer" | "on" | null>(() =>
    mapAsk(window.location) === "tour"
      ? "on"
      : // Not in the landing page's pictures of the site (landing/web/live.ts).
        window.self === window.top && offersTour()
        ? "offer"
        : null,
  );
  useEffect(() => {
    const start = () => setTour("on");
    window.addEventListener(TOUR_EVENT, start);
    return () => window.removeEventListener(TOUR_EVENT, start);
  }, []);
  useEffect(() => {
    if (tour === "on") answerTour();
  }, [tour]);
  const toMap = useRef((_chart: boolean) => {});
  // How far down the map's page was (the spot finder scrolls it on a
  // phone) when the first page opened over it, given back on the way back.
  const mapScroll = useRef(0);
  useLayoutEffect(() => {
    if (!over && mapScroll.current) {
      window.scrollTo(0, mapScroll.current);
      mapScroll.current = 0;
    }
  }, [over]);

  useEffect(() => {
    const back = () => {
      const pages = depth();
      if (pages) window.history.go(-pages);
      else {
        window.history.pushState(null, "", "/" + mapSearch.current);
        setOver(null);
      }
    };
    /** The finder or the full chart, with no page over it. */
    const showMap = (chart: boolean) => {
      const was = asksChart({ pathname: "/", search: mapSearch.current });
      if (over && chart === was) return back();
      window.history.pushState(null, "", chart ? CHART_HREF : FINDER_HREF);
      setOver(null);
      window.dispatchEvent(new PopStateEvent("popstate"));
    };
    toMap.current = showMap;
    const open = (url: URL, instead = false) => {
      // The page that is open, pressed again.
      if (over && url.pathname + url.search + url.hash === here()) return;
      // A page loaded at its own address has no map behind it to go back to.
      const alone = over !== null && !depth();
      if (!over) {
        mapSearch.current = window.location.search;
        mapScroll.current = window.scrollY;
      }
      // Whatever on the map had focus (the site menu's row) lets go, and the
      // menu closes behind it as it does when focus leaves.
      if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
      if (instead) window.history.replaceState(window.history.state, "", url);
      else
        window.history.pushState(
          alone ? null : { overMap: depth() + 1 },
          "",
          url,
        );
      window.scrollTo(0, 0);
      setOver(here());
    };
    const openAsked = (event: Event) => {
      const url = new URL(
        (event as CustomEvent<string>).detail,
        window.location.href,
      );
      if (!isOverPath(url.pathname)) return;
      event.preventDefault();
      open(url);
    };
    const click = (event: MouseEvent) => {
      const url = followedLink(event);
      if (!url) return;
      if (isOverPath(url.pathname)) {
        event.preventDefault();
        // A list's part, left for the list on a phone, is not gone back to.
        open(
          url,
          (event.target as Element).closest("a")?.hasAttribute("data-back"),
        );
      } else if (!mapped) {
        // No map to go back to: the browser loads it.
      } else if (
        over &&
        ((url.pathname === "/" && !url.search) || asksChart(url))
      ) {
        // The spot finder or the full chart (the menu's rows, a way back
        // named Chart): the map as it was if it is that one, or that one in
        // its place, the map hearing of it as it hears Back and Forward.
        event.preventDefault();
        showMap(asksChart(url));
      } else if (over && mapAsk(url)) {
        event.preventDefault();
        asked.current = mapAsk(url);
        back();
      } else if (
        over &&
        url.pathname === "/" &&
        (!url.search || url.search === mapSearch.current)
      ) {
        event.preventDefault();
        back();
      }
    };
    // Escape on a page over the map is the way back to it, unless a dialog
    // or a menu of the page's is open (Escape is theirs), and the map's own
    // Escape (clearing its focus) does not see it.
    const escape = (event: KeyboardEvent) => {
      // First of all it leaves the tour, unless something is open to shut.
      if (
        event.key === "Escape" &&
        document.querySelector(".tour:not([data-step='offer'])") &&
        !document.querySelector("dialog[open]")
      ) {
        event.stopImmediatePropagation();
        setTour(null);
        return;
      }
      if (!over || !mapped || event.key !== "Escape") return;
      if (page.current?.querySelector("dialog[open], [aria-expanded='true']"))
        return;
      event.stopImmediatePropagation();
      back();
    };
    const pop = () =>
      setOver(isOverPath(window.location.pathname) ? here() : null);
    document.addEventListener("click", click);
    window.addEventListener(OPEN_EVENT, openAsked);
    window.addEventListener("keydown", escape, true);
    window.addEventListener("popstate", pop);
    return () => {
      document.removeEventListener("click", click);
      window.removeEventListener(OPEN_EVENT, openAsked);
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("popstate", pop);
    };
  }, [over, mapped]);

  // A spot's page is ready before it is asked for: its code and the list of
  // what is forecast once the map has settled, and the spot's own forecast when
  // the mouse rests on its card or its pill.
  useEffect(() => {
    if (savesData()) return;
    const idle = window.setTimeout(
      () =>
        void readySpotApp()
          .then(({ warmSpots }) => warmSpots())
          .catch(() => {}),
      WARM_AFTER_MS,
    );
    let resting = 0;
    let on: string | null = null;
    const rest = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const id = spotUnder(event.target);
      if (id === on) return;
      on = id;
      window.clearTimeout(resting);
      if (id)
        resting = window.setTimeout(
          () =>
            void readySpotApp()
              .then(({ warmSpot }) => warmSpot(id))
              .catch(() => {}),
          REST_MS,
        );
    };
    document.addEventListener("pointerover", rest, { passive: true });
    return () => {
      window.clearTimeout(idle);
      window.clearTimeout(resting);
      document.removeEventListener("pointerover", rest);
    };
  }, []);

  const wasOver = useRef(false);
  useEffect(() => {
    if (wasOver.current && !over)
      window.dispatchEvent(new Event(MAP_BACK_EVENT));
    wasOver.current = over !== null;
  }, [over]);
  useEffect(() => {
    const ask = asked.current;
    if (over || !ask) return;
    asked.current = null;
    window.dispatchEvent(new CustomEvent(MAP_ASK_EVENT, { detail: ask }));
  }, [over]);

  const SpotApp = ReadySpotApp ?? LazySpotApp;
  const path = over ? new URL(over, window.location.origin).pathname : "";
  return (
    <>
      {/* Hidden rather than removed: the map keeps its size, its tiles and
          its layers, and draws nothing while a page is over it. */}
      <div
        className={over ? "map-under-page" : undefined}
        inert={over ? true : undefined}
        aria-hidden={over ? true : undefined}
      >
        {mapped && (
          <Suspense fallback={null}>
            <Map />
          </Suspense>
        )}
      </div>
      {over && (
        <div ref={page}>
          <PageBoundary
            // One part of the account, or of Help, after another is the same page.
            key={
              isAccountAreaPath(path)
                ? "account"
                : isHelpPath(path)
                  ? "help"
                  : path
            }
          >
            <Suspense fallback={null}>
              {isAccountAreaPath(path) ? (
                <AccountPages at={over} />
              ) : isHelpPath(path) ? (
                <HelpPage at={over} />
              ) : isAiPath(path) ? (
                <AiApp key={over} />
              ) : isInfoPath(path) ? (
                <InfoApp key={over} />
              ) : isEventPath(path) ? (
                <EventPage key={over} />
              ) : isSharedSessionPath(path) ? (
                <SharedSessionPage key={over} />
              ) : isLostFoundPath(path) ? (
                <LostFoundPage key={over} />
              ) : (
                <SpotApp key={over} />
              )}
            </Suspense>
          </PageBoundary>
        </div>
      )}
      {tour && (
        <Suspense fallback={null}>
          <Tour
            offered={tour === "offer"}
            onStart={() => setTour("on")}
            onMap={(chart) => toMap.current(chart)}
            onEnd={() => {
              answerTour();
              setTour(null);
            }}
          />
        </Suspense>
      )}
    </>
  );
}
