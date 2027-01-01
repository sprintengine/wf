/**
 * The tour: a small card beside the real thing on the site, which the rider
 * presses, drags and scrolls for themselves. It goes from the Spot finder's
 * map to the list, a spot's page with its forecast and its comments, and the
 * chart with its layers, and moves on as each is done (src/tourSteps.ts).
 *
 * Nothing is dimmed or blocked under it. Only what cannot be pressed (a page
 * to look over) has a Next. Offered on a first visit, and in the site menu.
 *
 * Drawn by src/PagesOverMap.tsx over the map and the pages that open over it,
 * and a chunk of its own. It finds what it points at on the page: `TARGETS` is
 * the one list of that.
 */
import "./tour.css";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FEATURES } from "../shared/web/features";
import { asksChart, CHART_HREF, spotIdFromPath } from "../force5/src/siteNav";
import { Button } from "../ui/Button";
import { follow, tourOrder, type TourStep, type TourWorld } from "./tourSteps";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const MENU = '[aria-label="Site menu"][aria-expanded]';
const DRAWER = 'dialog[open][aria-label="Site menu"]';
const LAYERS = "dialog[open].layers-sheet";
const HOURS = "[data-week-section]";
const SOCIAL_TAB = "[data-spot-tabs] [role='tab']:last-child";

/** What each step rings: the first of these that is on the screen. */
const TARGETS: Partial<Record<TourStep, readonly string[]>> = {
  finder: [`${DRAWER} nav a[href="/"]`, MENU],
  zoom: ['.panel-tools [aria-label="Zoom"]'],
  list: ["[data-view-switch]"],
  spot: ["[data-spot-card]"],
  hours: [`${HOURS} [aria-label="View"]`],
  social: [SOCIAL_TAB],
  comments: ["[data-comments]"],
  chart: [
    `${DRAWER} nav a[href="${CHART_HREF}"]`,
    `[data-top-bar] a[href="${CHART_HREF}"]`,
    MENU,
  ],
  layers: ["[data-layers-button]"],
  field: [`${LAYERS} :has(> [data-field-picture])`],
};
/** Brought into sight as the step begins, where the page has scrolled past. */
const REVEALED: readonly TourStep[] = ["hours", "social", "comments"];

interface Words {
  title: string;
  body: string;
  next?: string;
}

function wordsOf(
  step: TourStep,
  phone: boolean,
  inMenu: boolean,
  empty: boolean,
): Words {
  if (empty && step === "zoom")
    return {
      title: "No spots here",
      body: "Move the map until you see some.",
      next: "Skip",
    };
  if (empty && step === "spot")
    return {
      title: "No spots here",
      body: narrowNow()
        ? "Press Map and move it until you see some."
        : "Move the map until you see some.",
    };
  switch (step) {
    case "offer":
      return {
        title: "New here?",
        body: "Take a one-minute tour and find a spot near you.",
      };
    case "finder":
      return inMenu
        ? { title: "Spot finder", body: "Press Spot finder." }
        : { title: "Spot finder", body: "Open the menu." };
    case "zoom":
      return {
        title: "Find your area",
        body: phone
          ? "Pinch the map to zoom in on where you ride."
          : "Zoom in on where you ride. The list changes with the map.",
        next: "Skip",
      };
    case "list":
      return { title: "See the spots", body: "Press List when you’re there." };
    case "spot":
      return {
        title: "Pick a spot",
        body: "These are the spots on your map. Press one to open it.",
      };
    case "forecast":
      return {
        title: "The forecast",
        body: "Pick a day at the top, then scroll down for every hour.",
        next: "Next",
      };
    case "hours":
      return {
        title: "Hour by hour",
        body: "Scroll through the hours, or switch to the graph.",
        next: "Next",
      };
    case "social":
      return { title: "Who’s riding here", body: "Press Social." };
    case "comments":
      return {
        title: "Comments",
        body: "Ask about the spot, or tell others how it was.",
        next: "Next",
      };
    case "chart":
      return inMenu
        ? { title: "The chart", body: "Press Chart." }
        : {
            title: "The chart",
            body: "The whole map, with the wind, waves, weather and tide.",
          };
    case "layers":
      return { title: "Layers", body: "Press Layers to change the map." };
    case "field":
      return {
        title: "Change the map",
        body: "Try one, then close Layers to see it.",
      };
    case "end":
      return {
        title: "That’s the tour",
        body: "Set your weight and the wind you like, and the stars are rated for you.",
      };
  }
}

const place = (): TourWorld["place"] =>
  spotIdFromPath(location.pathname)
    ? "spot"
    : location.pathname !== "/"
      ? null
      : asksChart(location)
        ? "chart"
        : "finder";

/** The first of these drawn and in reach, in sight if any is. */
function find(selectors: readonly string[]): HTMLElement | null {
  for (const selector of selectors) {
    const all = [...document.querySelectorAll<HTMLElement>(selector)].filter(
      (el) =>
        el.checkVisibility({
          visibilityProperty: true,
          opacityProperty: true,
        }) && !el.closest("[inert]"),
    );
    const top = document.querySelector("[data-top-bar]")?.clientHeight ?? 0;
    const inSight = all.find((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= top && r.top < innerHeight - 80;
    });
    if (all.length) return inSight ?? all[0];
  }
  return null;
}

/** Its box, cut to the window; null out of sight. */
function boxOf(el: HTMLElement | null): Box | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const x = Math.max(r.left, 8);
  const y = Math.max(r.top, 8);
  const w = Math.min(r.right, innerWidth - 8) - x;
  const h = Math.min(r.bottom, innerHeight - 8) - y;
  return w > 8 && h > 8 ? { x, y, w, h } : null;
}

const mapKm = () => {
  const km = document.querySelector<HTMLElement>("[data-map-km]");
  return km ? Number(km.dataset.mapKm) : null;
};
/** How much narrower the map is before it counts as zoomed in. */
const ZOOMED = 0.7;

/** The dialog a step is done in, or the page; undefined under any other. */
function hostFor(step: TourStep): Element | undefined {
  const open = document.querySelector("dialog[open]");
  if (!open) return document.body;
  if (step === "field" && open.matches(LAYERS)) return open;
  if ((step === "chart" || step === "finder") && open.matches(DRAWER))
    return open;
  return undefined;
}

/** The list is a button away from the map, as src/App.tsx has it. */
const narrowNow = () => !window.matchMedia("(min-width: 1100px)").matches;

export interface TourProps {
  /** The card that offers it, and not the tour itself. */
  offered: boolean;
  onStart: () => void;
  /** Turned down, left or finished; with Settings asked for at the end. */
  onEnd: (settings: boolean) => void;
}

export default function Tour({ offered, onStart, onEnd }: TourProps) {
  const [step, setStep] = useState<TourStep>(offered ? "offer" : "zoom");
  const [fromChart, setFromChart] = useState(false);
  const [ring, setRing] = useState<Box | null>(null);
  const [host, setHost] = useState<Element | undefined>();
  const [at, setAt] = useState<TourWorld["place"]>(null);
  /** The rider is on the map, or its list, with no spot in view. */
  const [empty, setEmpty] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const phone = window.matchMedia("(max-width: 719px)").matches;

  const begin = () => {
    setFromChart(place() === "chart");
    setStep("zoom");
    onStart();
  };
  // Taken from the menu while it is offered.
  useEffect(() => {
    if (!offered) begin();
  }, [offered]);

  // The map's width before the rider touched it: it moves by itself as it
  // opens, which is no zoom of theirs.
  const km = useRef<{ from: number | null; touched: boolean }>({
    from: null,
    touched: false,
  });
  useEffect(() => {
    if (step !== "zoom") return;
    km.current = { from: mapKm(), touched: false };
    const touched = (event: Event) => {
      if ((event.target as Element).closest?.(".workspace, .narrow-foot"))
        km.current.touched = true;
    };
    const kinds = ["pointerdown", "wheel", "keydown"] as const;
    for (const kind of kinds)
      document.addEventListener(kind, touched, {
        capture: true,
        passive: true,
      });
    return () => {
      for (const kind of kinds)
        document.removeEventListener(kind, touched, true);
    };
  }, [step]);

  // What the rider has done, and where the ring goes, a few times a second:
  // it is done in four bundles, none of which knows of the tour.
  const revealed = useRef<TourStep | null>(null);
  useEffect(() => {
    const look = () => {
      const width = mapKm();
      if (!km.current.touched || km.current.from === null)
        km.current.from = width;
      const hours = find([HOURS]);
      // The list is there under a phone's map too, and holds what it shows.
      const noSpots = !!document.querySelector("[data-finder-empty]");
      const narrow = narrowNow();
      const world: TourWorld = {
        place: place(),
        narrow,
        listShown: !narrow || !!document.querySelector('[data-narrow="list"]'),
        zoomed:
          km.current.touched &&
          !noSpots &&
          width !== null &&
          km.current.from !== null &&
          width < km.current.from * ZOOMED,
        hoursSeen:
          !!hours && hours.getBoundingClientRect().top < innerHeight / 2,
        social: location.hash === "#social",
        layersOpen: !!document.querySelector(LAYERS),
      };
      const next = follow(step, world);
      if (next !== step) return setStep(next);
      // The offer is the map's, once there is a map.
      const shown =
        step === "offer"
          ? world.place === "finder" && !!find(["[data-map-dock]"])
          : world.place !== null;
      setAt(world.place);
      setEmpty(noSpots && (step === "spot" || km.current.touched));
      setHost(shown ? hostFor(step) : undefined);
      const el = TARGETS[step] ? find(TARGETS[step]) : null;
      if (el && revealed.current !== step && REVEALED.includes(step)) {
        revealed.current = step;
        const r = el.getBoundingClientRect();
        if (r.top < 120 || r.top > innerHeight - 320)
          window.scrollTo({
            top: scrollY + r.top - 160,
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
              .matches
              ? "instant"
              : "smooth",
          });
      }
      const box = boxOf(el);
      setRing((was) =>
        was &&
        box &&
        (["x", "y", "w", "h"] as const).every((k) => was[k] === box[k])
          ? was
          : box,
      );
    };
    look();
    const timer = window.setInterval(look, 150);
    return () => clearInterval(timer);
  }, [step]);

  // The keys go on from the card to what it asks for.
  const keys = useRef(false);
  useEffect(() => {
    if (!keys.current) return;
    keys.current = false;
    const el =
      card.current?.querySelector<HTMLElement>("[data-tour-next]") ??
      (TARGETS[step] && find(TARGETS[step]));
    el?.focus({ preventScroll: true });
  }, [step]);

  const next = () => {
    keys.current = !!card.current?.contains(document.activeElement);
    if (step === "forecast") {
      const hours = find([HOURS]);
      if (!hours) return setStep(FEATURES.comments ? "social" : "chart");
      return setStep("hours");
    }
    if (step === "zoom") setStep(narrowNow() ? "list" : "spot");
    if (step === "hours") setStep(FEATURES.comments ? "social" : "chart");
    if (step === "comments") setStep("chart");
  };

  // The card beside what it rings, clear of it where there is room; with
  // nothing to ring, out of the way at the top of a phone's map and at the
  // foot of anything else.
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const W = innerWidth;
    const H = innerHeight;
    const cw = el.offsetWidth;
    const ch = el.offsetHeight;
    const gap = 16;
    const clampX = (x: number) => Math.min(W - cw - 12, Math.max(12, x));
    let x = (W - cw) / 2;
    let y = H - ch - 24;
    if (step === "offer") y = (H - ch) / 2;
    if (step === "zoom" || step === "list") y = 72;
    // Over the time at the chart's foot.
    if (step === "end") y = H - ch - 80;
    // On a phone it would stand on the hours it is about.
    if (ring && !(phone && step === "hours")) {
      const right = ring.x + ring.w + gap;
      const left = ring.x - cw - gap;
      const below = ring.y + ring.h + gap;
      const above = ring.y - ch - gap;
      if (!phone && ring.h > 80 && right + cw < W - 12) {
        x = right;
        y = ring.y;
      } else if (!phone && ring.h > 80 && left > 12) {
        x = left;
        y = ring.y;
      } else {
        x = clampX(ring.x + ring.w / 2 - cw / 2);
        y = below + ch < H - 12 ? below : above > 12 ? above : H - ch - 24;
      }
      y = Math.min(H - ch - 12, Math.max(12, y));
    }
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
  });

  if (!host) return null;
  const inMenu = host.matches(DRAWER);
  const words = wordsOf(step, phone, inMenu, empty);
  const order = tourOrder(narrowNow(), FEATURES.comments, fromChart);
  const count = order.indexOf(step) + 1;
  return createPortal(
    <div className="tour" data-step={step}>
      {ring && (
        <div
          key={step}
          className="tour-ring"
          style={{
            left: ring.x - 5,
            top: ring.y - 5,
            width: ring.w + 10,
            height: ring.h + 10,
          }}
        />
      )}
      <div
        ref={card}
        className="tour-card"
        role="region"
        aria-label={step === "offer" ? "Tour" : "The tour"}
      >
        {count > 0 && (
          <div className="tour-k">
            <span>
              {count} of {order.length}
            </span>
            <Button
              variant="quiet"
              size="sm"
              className="tour-skip"
              onClick={() => onEnd(false)}
            >
              End tour
            </Button>
          </div>
        )}
        <div className="tour-say" role="status">
          <h3>{words.title}</h3>
          <p>{words.body}</p>
        </div>
        {step === "offer" && (
          <div className="tour-foot">
            <Button variant="quiet" onClick={() => onEnd(false)}>
              Not now
            </Button>
            <Button variant="primary" onClick={begin}>
              Take the tour
            </Button>
          </div>
        )}
        {words.next && (
          <div className="tour-foot">
            <Button size="sm" onClick={next} data-tour-next>
              {words.next}
            </Button>
          </div>
        )}
        {step === "end" && (
          <div className="tour-foot">
            {/* Settings are the map's to open. */}
            {at !== "spot" && (
              <Button variant="quiet" onClick={() => onEnd(true)}>
                Open Settings
              </Button>
            )}
            <Button variant="primary" onClick={() => onEnd(false)}>
              Done
            </Button>
          </div>
        )}
      </div>
    </div>,
    host,
  );
}
