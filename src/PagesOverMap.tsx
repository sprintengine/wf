/**
 * The site after its first page: one page at a time, drawn in place, over the
 * map once there is one.
 *
 * Every section is a bundle of its own, and a link from one to another used to
 * be a page load: coming back from /ai rebooted the map, its manifests, its
 * tiles and every layer drawn again. They are now all drawn here, with the URL
 * pushed, while the map stays mounted underneath, hidden and inert. Back, the
 * page's own way back to the chart and Escape all take the rider to the map
 * exactly as it was.
 *
 * A page loaded at its own address (/market, /spot/…) is drawn alone, and the
 * map is fetched the first time a link asks for it. The map is the spot finder
 * (`/`) or the full chart (`/?map`), whichever the page opened over; a link to
 * the one it was is the way back to it as it was, and a link to the other
 * brings that one up in the map's place. Help's tour (`/?tour`) is the way back
 * with that open over whichever it is. The landing page, and an address that
 * nothing here answers, are still page loads.
 *
 * The settings and Help are always over the map, loaded at their own address
 * too: they show what the map has read (src/settingsData.ts, src/helpData.ts).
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
  isAddWebcamPath,
  isAwardPath,
  isCommunityPath,
  isEventPath,
  isHelpPath,
  isInfoPath,
  isLostFoundPath,
  isMarketPath,
  isNotificationsPath,
  isPointsPath,
  isRidersPath,
  isSettingsPath,
  isSharedSessionPath,
  isSpotPath,
  isSwitchedOffPath,
  isTrackPath,
  spotIdFromPath,
} from "../force5/src/siteNav";
import { WELCOME_PARAM } from "../landing/web/visitor";
import { FEATURES } from "../shared/web/features";
import { OPEN_EVENT, pagesOverMap, pushPage } from "../shared/web/openPage";
import { answerTour, offersTour } from "../shared/web/firstVisit";
import { PageBoundary } from "../ui/Failed";
import { openingPath } from "./lastView";
import { hasTravelled, latePage, type LatePage } from "./latePage";

/** Reads what a spot's page shows, once its code is here. */
let spots: Pick<
  typeof import("../spot/web/SpotApp"),
  "warmSpot" | "warmSpots"
> | null = null;
const spotPage = latePage(async () => {
  const app = await import("../spot/web/SpotApp");
  spots = app;
  return { default: app.default };
});

/** One kind of page: the paths that are its, and its bundle. */
interface Section {
  is: (pathname: string) => boolean;
  page: LatePage<{ at: string }>;
  /**
   * Its parts are one page, which reads the address itself: going from one to
   * another does not start it again. Otherwise each address is its own page.
   */
  whole?: string;
  /** Escape is not a way out: it would leave behind what is being written. */
  keeps?: boolean;
}

/** In order: the account's addresses are also a rider's and the points'. */
const SECTIONS: readonly Section[] = [
  {
    is: isAccountAreaPath,
    page: latePage(() => import("./AccountPages")),
    whole: "account",
  },
  {
    is: isHelpPath,
    page: latePage(() => import("./HelpPage")),
    whole: "help",
  },
  { is: isSpotPath, page: spotPage },
  {
    is: isMarketPath,
    page: latePage(() => import("../market/web/MarketApp")),
    whole: "market",
    keeps: true,
  },
  {
    is: isCommunityPath,
    page: latePage(() => import("../community/web/CommunityApp")),
    whole: "community",
    keeps: true,
  },
  { is: isAiPath, page: latePage(() => import("../ai/web/AiApp")) },
  { is: isInfoPath, page: latePage(() => import("../info/web/InfoApp")) },
  {
    is: isEventPath,
    page: latePage(() => import("../spot/web/events/EventPage")),
  },
  {
    is: isSharedSessionPath,
    page: latePage(() => import("../spot/web/riders/SharedSessionPage")),
  },
  {
    is: isLostFoundPath,
    page: latePage(() => import("../spot/web/lostfound/LostFoundPage")),
  },
  {
    is: isNotificationsPath,
    page: latePage(() => import("../spot/web/notifications/NotificationsPage")),
    keeps: true,
  },
  {
    is: isRidersPath,
    page: latePage(() => import("../spot/web/riders/RidersApp")),
    keeps: true,
  },
  {
    is: isPointsPath,
    page: latePage(() => import("../spot/web/points/PointsPage")),
    keeps: true,
  },
  {
    is: isAwardPath,
    page: latePage(() => import("../spot/web/riders/AwardPage")),
    keeps: true,
  },
  {
    is: isTrackPath,
    page: latePage(() => import("../spot/web/track/TrackPage")),
    keeps: true,
  },
  {
    is: isAddWebcamPath,
    page: latePage(() => import("../spot/web/video/AddWebcam")),
    keeps: true,
  },
];

const sectionOf = (pathname: string): Section | null =>
  isSwitchedOffPath(pathname, FEATURES)
    ? null
    : (SECTIONS.find((section) => section.is(pathname)) ?? null);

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

/** Where the link this is in goes on this site, or null. */
const linkUnder = (target: EventTarget | null): URL | null => {
  const link =
    target instanceof Element
      ? target.closest<HTMLAnchorElement>("a[href]")
      : null;
  if (!link || (link.target && link.target !== "_self")) return null;
  const url = new URL(link.href, window.location.href);
  return url.origin === window.location.origin ? url : null;
};

/** The paths drawn in place when a link asks for one. */
export const isOverPath = (pathname: string) => sectionOf(pathname) !== null;

/**
 * Whether an address is the map's, and one it reads by itself: not the landing
 * page's, nor an old one that src/main.tsx puts right as the site loads.
 */
const isMapAddress = (url: URL) =>
  url.pathname === "/" &&
  !url.searchParams.has(WELCOME_PARAM) &&
  openingPath(url.pathname, url.search) === null;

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
  return isSettingsPath(pathname) || isHelpPath(pathname);
};

/** The map, and its code asked for before it is drawn. */
export interface TheMap {
  Map: React.ComponentType;
  load: () => Promise<unknown>;
}

export default function PagesOverMap({ Map, load: loadMap }: TheMap) {
  // The page on screen (its path, query and hash), or null for the map.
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
      const pages = pagesOverMap();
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
      hasTravelled();
      if (!over) {
        mapSearch.current = window.location.search;
        mapScroll.current = window.scrollY;
      }
      // Whatever on the map had focus (the site menu's row) lets go, and the
      // menu closes behind it as it does when focus leaves.
      if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
      if (instead) window.history.replaceState(window.history.state, "", url);
      // A page loaded at its own address has no map behind it to go back to.
      else pushPage(url, !over);
      window.scrollTo(0, 0);
      const was = over && sectionOf(new URL(over, url).pathname);
      setOver(here());
      // A section that reads the address itself hears of it as it does of Back.
      if (was && was === sectionOf(url.pathname) && was.whole)
        window.dispatchEvent(
          new PopStateEvent("popstate", { state: window.history.state }),
        );
    };
    /** The map for the first time, under a page that was loaded without it. */
    const openMap = (url: URL) => {
      hasTravelled();
      mapSearch.current = url.search;
      window.history.pushState(null, "", url);
      window.scrollTo(0, 0);
      setOver(null);
    };
    const openAsked = (event: Event) => {
      const url = new URL(
        (event as CustomEvent<string>).detail,
        window.location.href,
      );
      if (isOverPath(url.pathname)) open(url);
      else if (!mapped && isMapAddress(url)) openMap(url);
      else return;
      event.preventDefault();
    };
    const click = (event: MouseEvent) => {
      const url = followedLink(event);
      if (!url) return;
      // A place on the page that is open is the browser's to go to.
      if (
        over &&
        url.hash &&
        url.pathname + url.search ===
          window.location.pathname + window.location.search &&
        !isAccountAreaPath(url.pathname) &&
        !isHelpPath(url.pathname)
      )
        return;
      if (isOverPath(url.pathname)) {
        event.preventDefault();
        // A list's part, left for the list on a phone, is not gone back to.
        open(
          url,
          (event.target as Element).closest("a")?.hasAttribute("data-back"),
        );
      } else if (!mapped) {
        if (!isMapAddress(url)) return;
        event.preventDefault();
        openMap(url);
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
      if (sectionOf(window.location.pathname)?.keeps) return;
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

  // A page is ready before it is asked for. Once the map has settled, a spot's
  // code and the list of what is forecast; and when the mouse rests on a link,
  // a card or a pill, or a finger goes down on one, the code of the page it
  // opens, and a spot's own forecast.
  useEffect(() => {
    if (savesData()) return;
    const quietly = (read: Promise<unknown>) => void read.catch(() => {});
    const spot = (id: string) =>
      quietly(spotPage.load().then(() => spots?.warmSpot(id)));
    /** What a press here would open, asked for now. */
    const warm = (target: EventTarget | null) => {
      const id = spotUnder(target);
      if (id) return spot(id);
      const url = linkUnder(target);
      if (!url || url.pathname === window.location.pathname) return;
      const named = spotIdFromPath(url.pathname);
      if (named) return spot(named);
      const section = sectionOf(url.pathname);
      if (section) quietly(section.page.load());
      else if (!mapped && isMapAddress(url)) quietly(loadMap());
    };
    const idle = mapped
      ? window.setTimeout(
          () => quietly(spotPage.load().then(() => spots?.warmSpots())),
          WARM_AFTER_MS,
        )
      : 0;
    let resting = 0;
    let on: string | null = null;
    const rest = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const at =
        spotUnder(event.target) ?? linkUnder(event.target)?.href ?? null;
      if (at === on) return;
      on = at;
      window.clearTimeout(resting);
      const { target } = event;
      if (at) resting = window.setTimeout(() => warm(target), REST_MS);
    };
    const down = (event: PointerEvent) => {
      if (event.button === 0) warm(event.target);
    };
    document.addEventListener("pointerover", rest, { passive: true });
    document.addEventListener("pointerdown", down, { passive: true });
    return () => {
      window.clearTimeout(idle);
      window.clearTimeout(resting);
      document.removeEventListener("pointerover", rest);
      document.removeEventListener("pointerdown", down);
    };
  }, [mapped, loadMap]);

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

  const at = over ? new URL(over, window.location.origin) : null;
  const section = at && sectionOf(at.pathname);
  const Page = section?.page.Page;
  // A place on a page (its hash) is the same page.
  const key = section?.whole ?? (at ? at.pathname + at.search : "");
  return (
    <>
      {/* Hidden rather than removed: the map keeps its size, its tiles and
          its layers, and draws nothing while a page is over it. */}
      <div
        className={over ? "map-under-page" : undefined}
        inert={over ? true : undefined}
        aria-hidden={over ? true : undefined}
      >
        {mapped && <Map />}
      </div>
      {over && Page && (
        <div ref={page}>
          <PageBoundary key={key}>
            <Page key={key} at={over} />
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
