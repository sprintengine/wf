/**
 * The tour. It leads the rider through the site, a page at a time: the wind
 * their stars are rated on, a spot's page, the chart and its layers. Next takes
 * them there, and each card says in plain words what to do with the thing it
 * rings (the owner's rulings of 2027-01-01 and 2027-01-02).
 *
 * Nothing is dimmed or blocked under it, and it follows a rider who goes ahead
 * (src/tourSteps.ts). Offered on a first visit, and in Help.
 *
 * Drawn by src/PagesOverMap.tsx over the map and the pages that open over it,
 * and a chunk of its own. It finds what it points at on the page: `TARGETS` is
 * the one list of that.
 */
import "./tour.css";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  asksChart,
  isSettingsPath,
  settingsHref,
  spotIdFromPath,
} from "../force5/src/siteNav";
import { FEATURES } from "../shared/web/features";
import { openPage } from "../shared/web/openPage";
import { Button } from "../ui/Button";
import {
  follow,
  saidAt,
  tourSteps,
  type TourPlace,
  type TourStep,
} from "./tourSteps";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const LAYERS = "dialog[open].layers-sheet";

/** What each step rings. */
const TARGETS: Partial<Record<TourStep, string>> = {
  wind: "[data-settings] [data-star-strip]",
  shore: "[data-settings] .st-shore svg",
  spot: "[data-spot-card]",
  view: '[data-week-section] [aria-label="View"]',
  social: "[data-spot-tabs] [role='tab']:last-child",
  chart: "[data-chart-time]",
  layers: `${LAYERS} :has(> [data-field-picture])`,
};

const WORDS: Record<TourStep, { title: string; body: string }> = {
  offer: {
    title: "Take a quick tour",
    body: "Set up your star ratings and see what’s on the site.",
  },
  wind: {
    title: "Personalise your stars here",
    body: "Drag the circles to the wind speeds you like. We’ll rate every spot to match.",
  },
  shore: {
    title: "Choose your wind directions",
    body: "Drag a dot towards the middle to give that direction fewer stars.",
  },
  spot: {
    title: "Open a spot",
    body: "The stars now use your settings. Press a spot to see its full forecast.",
  },
  view: {
    title: "Table or graph",
    body: "Switch between them here. We’ll remember the one you pick.",
  },
  social: {
    title: "Check the Social tab",
    body: "See events, riders’ activities and comments for this spot.",
  },
  chart: {
    title: "This is the chart",
    body: "It shows the wind everywhere. Drag the time to move through the week.",
  },
  layers: {
    title: "Change the layers",
    body: "Press a picture to show wind, waves, weather or tide. Switch on more below.",
  },
};

const STEPS = tourSteps(FEATURES.comments);

function place(): TourPlace {
  if (spotIdFromPath(location.pathname))
    return ["#social", "#comments"].includes(location.hash)
      ? "social"
      : "forecast";
  if (isSettingsPath(location.pathname))
    return location.hash === settingsHref("shore").split("/settings")[1]
      ? "shore"
      : "wind";
  if (location.pathname !== "/") return null;
  if (!asksChart(location)) return "finder";
  return document.querySelector(LAYERS) ? "layers" : "chart";
}

/** The first of these drawn and in reach, in sight if any is. */
function find(selector: string): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(selector)].filter(
    (el) =>
      el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
      !el.closest("[inert]"),
  );
  const top = document.querySelector("[data-top-bar]")?.clientHeight ?? 0;
  const inSight = all.find((el) => {
    const r = el.getBoundingClientRect();
    return r.top >= top && r.top < innerHeight - 80;
  });
  return inSight ?? all[0] ?? null;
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

/** The list is a button away from the map, as src/App.tsx has it. */
const narrowNow = () => !window.matchMedia("(min-width: 1100px)").matches;

/** Brought clear of the card, where the page has it lower down. */
function reveal(el: HTMLElement) {
  const { top } = el.getBoundingClientRect();
  if (top > 120 && top < innerHeight - 320) return;
  window.scrollTo({
    top: scrollY + top - 160,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}

export interface TourProps {
  /** The card that offers it, and not the tour itself. */
  offered: boolean;
  onStart: () => void;
  /** From a page over the map to the finder, or to the chart. */
  onMap: (chart: boolean) => void;
  /** Turned down, left or finished. */
  onEnd: () => void;
}

export default function Tour({ offered, onStart, onMap, onEnd }: TourProps) {
  const [step, setStep] = useState<TourStep>(offered ? "offer" : STEPS[0]);
  const [ring, setRing] = useState<Box | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const phone = window.matchMedia("(max-width: 719px)").matches;
  const toList = useRef(true);
  const revealed = useRef<TourStep | null>(null);
  /** The Layers sheet was open at the last step, which shutting it ends. */
  const sheet = useRef(false);
  const [host, setHost] = useState<Element | null>(null);
  const live = useRef(onEnd);
  live.current = onEnd;

  /** Takes the rider to where a step is. */
  const go = (to: TourStep) => {
    if (to === "wind" || to === "shore") return openPage(settingsHref(to));
    if (to === "spot") return onMap(false);
    if (to === "chart") return onMap(true);
    const from =
      to === "view"
        ? `${TARGETS.spot} a`
        : to === "layers"
          ? "[data-layers-button]"
          : TARGETS[to]!;
    find(from)?.click();
  };

  // Taken from the menu while it is offered.
  useEffect(() => {
    if (offered) return;
    setStep(STEPS[0]);
    go(STEPS[0]);
  }, [offered]);

  // Where the rider is, and where the ring goes, a few times a second: the
  // pages are bundles of their own, and none of them knows of the tour.
  useEffect(() => {
    const look = () => {
      const at = place();
      const next = follow(step, at);
      if (next !== step) return setStep(next);
      // A phone's list is opened, for a spot to be picked on it.
      if (step === "spot" && toList.current && at === "finder") {
        const onMap = !!document.querySelector('[data-narrow="map"]');
        const button = onMap ? find("[data-view-switch]") : null;
        button?.click();
        // Its page can still be on its way back: asked again until it is there.
        if (button || !onMap) toList.current = false;
      }
      const layers = document.querySelector(LAYERS);
      if (step === "layers") {
        if (sheet.current && !layers) return live.current();
        sheet.current = !!layers;
      }
      // Over nothing else that is open, and not before there is a map.
      const open = document.querySelector("dialog[open]");
      const there =
        step !== "offer" || !!document.querySelector("[data-map-dock]");
      setHost(
        at !== saidAt(step) || !there
          ? null
          : !open
            ? document.body
            : open === layers && step === "layers"
              ? layers
              : null,
      );
      if (revealed.current !== step && step === "view" && find(TARGETS.view!)) {
        revealed.current = step;
        reveal(find(TARGETS.view!)!);
      }
      const box = boxOf(TARGETS[step] ? find(TARGETS[step]) : null);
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

  // The keys stay on the card from one step to the next.
  const keys = useRef(false);
  useEffect(() => {
    if (!host || !keys.current) return;
    keys.current = false;
    card.current
      ?.querySelector<HTMLElement>("[data-tour-next]")
      ?.focus({ preventScroll: true });
  }, [step, host]);
  const keep = (go: () => void) => () => {
    keys.current = true;
    go();
  };

  // The card beside what it rings, clear of it where there is room, and in the
  // middle as it is offered.
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const W = innerWidth;
    const H = innerHeight;
    const cw = el.offsetWidth;
    const ch = el.offsetHeight;
    const gap = 16;
    const underBar =
      (document.querySelector("[data-top-bar]")?.clientHeight ?? 0) + gap;
    const clampX = (x: number) => Math.min(W - cw - 12, Math.max(12, x));
    // The middle of the map, where the list is beside it.
    const list =
      step === "offer" && !narrowNow()
        ? boxOf(find("[data-finder-list]"))
        : null;
    let x = ((list ? list.x + list.w : 0) + W - cw) / 2;
    let y = step === "offer" ? (H - ch) / 2 : H - ch - 24;
    // What these are about is under what they ring: they keep to the foot.
    const foot =
      step === "social" || (phone && (step === "view" || step === "layers"));
    // On the stars' setting, in place of its heading, which makes room for it
    // (src/tour.css).
    const head =
      (step === "wind" || step === "shore") &&
      document
        .querySelector("[data-settings] > :first-child")
        ?.getBoundingClientRect();
    if (head) {
      x = clampX(head.left);
      y = Math.max(12, head.top);
    } else if (ring && !foot) {
      const right = ring.x + ring.w + gap;
      const left = ring.x - cw - gap;
      const below = ring.y + ring.h + gap;
      const above = ring.y - ch - gap;
      if (!phone && ring.h > 80 && right + cw < W - 12) {
        x = right;
        y = Math.max(ring.y, underBar);
      } else if (!phone && ring.h > 80 && left > 12) {
        x = left;
        y = Math.max(ring.y, underBar);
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
  // Round the circles, which are taller than the strip they are on.
  const pad = step === "wind" ? 10 : 5;
  const words = WORDS[step];
  const count = STEPS.indexOf(step) + 1;
  const last = count === STEPS.length;
  return createPortal(
    <div className="tour" data-step={step}>
      {ring && (
        <div
          key={step}
          className="tour-ring"
          style={{
            left: ring.x - pad,
            top: ring.y - pad,
            width: ring.w + 2 * pad,
            height: ring.h + 2 * pad,
          }}
        />
      )}
      <div ref={card} className="tour-card" role="region" aria-label="Tour">
        <span key={step} className="tour-shine" aria-hidden="true" />
        {count > 0 && (
          <div className="tour-k">
            <span>
              {count} of {STEPS.length}
            </span>
            <Button
              variant="quiet"
              size="sm"
              className="tour-skip"
              onClick={onEnd}
            >
              End tour
            </Button>
          </div>
        )}
        <div className="tour-say" role="status">
          <h3>{words.title}</h3>
          <p>{words.body}</p>
        </div>
        <div className="tour-foot">
          {step === "offer" ? (
            <>
              <Button variant="quiet" onClick={onEnd}>
                Not now
              </Button>
              <Button variant="primary" onClick={keep(onStart)}>
                Take the tour
              </Button>
            </>
          ) : (
            <Button
              variant="primary"
              size="sm"
              data-tour-next
              onClick={keep(() => {
                if (!last) return go(STEPS[count]);
                find(`${LAYERS} [aria-label="Close"]`)?.click();
                onEnd();
              })}
            >
              {last ? "Done" : "Next"}
            </Button>
          )}
        </div>
      </div>
    </div>,
    host,
  );
}
