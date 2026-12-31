/**
 * The tour: three cards, each with a ring round the real thing on the chart
 * it is about (the time along its foot, the Layers button, the menu), and a
 * last card that offers Settings.
 * Back, Next, Skip tour, and Escape leaves. Its own chunk, fetched when the
 * tour is taken, from the site menu.
 *
 * The cards name what they point at and say nothing on the chart itself:
 * the ring is the one mark (the owner's ruling, 23 October 2026: no
 * written commentary on the chart).
 *
 * It finds its targets by the chart's own classes, so a change to the time
 * moves a target here with it: `TARGETS` is the one list of them.
 */
import "./tour.css";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "../ui/Button";

/** A box with rounded corners of radius `r`, as one SVG path. */
function roundBox(x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  return (
    `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}` +
    `V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}` +
    `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}` +
    `V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
  );
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TourProps {
  phone: boolean;
  /** Skipped, or finished; with Customise asked for at the end. */
  onEnd: (customise: boolean) => void;
}

/** Where each card's ring goes: the chart's own classes, in one place. */
const TARGETS = {
  time: "[data-chart-time]",
  layers: "[data-chart-tools] [data-layers-button]",
  menu: '[data-chart-tools] [aria-label="Site menu"]',
} as const;

const box = (el: Element | null): Box | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width && r.height
    ? { x: r.left, y: r.top, w: r.width, h: r.height }
    : null;
};
const pad = (b: Box | null, by: number) =>
  b && { x: b.x - by, y: b.y - by, w: b.w + by * 2, h: b.h + by * 2 };

interface Step {
  id: string;
  title: string;
  body: string;
  target?: () => Box | null;
  final?: boolean;
}

const STEPS: Step[] = [
  {
    id: "time",
    title: "Pick a time",
    body: "Drag the time at the bottom of the map to move through the day, and use the arrows beside it to change the day. The red line is now.",
    target: () => pad(box(document.querySelector(TARGETS.time)), 4),
  },
  {
    id: "layers",
    title: "Layers",
    body: "This button chooses what colours the map: the wind, the waves, the weather or the tide. You can also choose which forecast the map shows, and add moving wind lines, tidal currents, depths and satellite photos.",
    target: () => pad(box(document.querySelector(TARGETS.layers)), 4),
  },
  {
    id: "menu",
    title: "The menu",
    body: "The menu has the spot finder, which lists the best places to ride this week. It also has Settings, a guide to the map, and this tour.",
    target: () => pad(box(document.querySelector(TARGETS.menu)), 4),
  },
  {
    id: "end",
    title: "That’s the end of the tour",
    body: "You can make the stars match how you ride. In Settings, set your weight, the units for wind speed, the wind you like, which wind directions work for you, and how far upwind you ride.",
    final: true,
  },
];
/** The cards that count: every one but the last. */
const COUNT = STEPS.length - 1;

export default function Tour(props: TourProps) {
  const [at, setAt] = useState(0);
  const [ring, setRing] = useState<Box | null>(null);
  const [host, setHost] = useState<Element>(document.body);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const live = useRef(props);
  live.current = props;
  const step = STEPS[at];

  const end = (customise: boolean) => {
    live.current.onEnd(customise);
  };
  const endRef = useRef(end);
  endRef.current = end;

  // Each card follows its target as the chart settles and the window moves.
  useEffect(() => {
    setRing(null);
    let stop = false;
    const measure = () => {
      if (stop) return;
      setHost(document.querySelector("dialog[open]") ?? document.body);
      setRing(step.target?.() ?? null);
    };
    const timer = window.setInterval(measure, 200);
    const first = window.setTimeout(measure, 60);
    return () => {
      stop = true;
      clearInterval(timer);
      clearTimeout(first);
    };
  }, [at]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Before the map's own Escape: it leaves the tour.
      event.preventDefault();
      event.stopPropagation();
      endRef.current(false);
    };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, []);

  // The card holds the focus as it opens, with no ring round anything; from
  // there Tab reaches Skip and Next. Once the keys are on the card's buttons,
  // each step hands the focus on to its Next, so Enter goes on through.
  useEffect(() => {
    const inCard = card.current?.contains(document.activeElement);
    const to = inCard && document.activeElement !== card.current;
    (to ? next.current : card.current)?.focus({ preventScroll: true });
  }, [at]);

  // The card beside its target, clear of it where there is room.
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const W = innerWidth;
    const H = innerHeight;
    const cw = el.offsetWidth;
    const ch = el.offsetHeight;
    const gap = 28;
    let x = (W - cw) / 2;
    let y = (H - ch) / 2;
    const t = ring;
    if (t && props.phone) {
      x = (W - cw) / 2;
      const above = t.y - ch - gap;
      const below = t.y + t.h + gap;
      y =
        t.y + t.h / 2 > H / 2
          ? above >= 60
            ? above
            : 60
          : below + ch <= H - 8
            ? below
            : H - ch - 8;
    } else if (t) {
      const right = t.x + t.w + gap;
      const left = t.x - cw - gap;
      if (t.w < W * 0.55 && right + cw < W - 16) {
        x = right;
        y = t.y + t.h / 2 - ch / 2;
      } else if (t.w < W * 0.55 && left > 16) {
        x = left;
        y = t.y + t.h / 2 - ch / 2;
      } else {
        x = Math.min(W - cw - 24, Math.max(24, t.x + t.w / 2 - cw / 2));
        y =
          t.y - ch - gap > 70
            ? t.y - ch - gap
            : t.y + t.h + gap + ch < H
              ? t.y + t.h + gap
              : 70;
      }
      y = Math.min(H - ch - 10, Math.max(70, y));
    }
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
  });

  const W = innerWidth;
  const H = innerHeight;
  // Whole pixels, so the four panes meet without a seam.
  const t = ring && {
    x: Math.floor(ring.x),
    y: Math.floor(ring.y),
    w: Math.ceil(ring.w),
    h: Math.ceil(ring.h),
  };
  return createPortal(
    <div className="tour" data-step={step.id}>
      {/* The site's backdrop round the target (ui/Backdrop.tsx), with a hole cut
          for it: the target itself stays sharp and in reach. */}
      <div
        className="tour-dim scrim"
        style={
          t
            ? {
                clipPath: `path(evenodd, "M0 0H${W}V${H}H0Z M${t.x} ${t.y}h${t.w}v${t.h}h${-t.w}Z")`,
              }
            : undefined
        }
      />
      {t && (
        <svg className="tour-ring" width={W} height={H} aria-hidden="true">
          <path
            key={step.id}
            d={roundBox(t.x - 5, t.y - 5, t.w + 10, t.h + 10, 14)}
          />
        </svg>
      )}
      <div
        ref={card}
        className="tour-card"
        // Focusable, to hold the focus as the tour opens.
        tabIndex={-1}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-card-t"
        aria-describedby="tour-card-p"
      >
        <div className="tour-k">
          <span>
            {step.final ? "Tour finished" : `Step ${at + 1} of ${COUNT}`}
          </span>
          <Button
            variant="quiet"
            size="sm"
            className="tour-skip"
            onClick={() => end(false)}
          >
            {step.final ? "Close" : "Skip tour"}
          </Button>
        </div>
        <div className="tour-say">
          <h3 id="tour-card-t">{step.title}</h3>
          <p id="tour-card-p">{step.body}</p>
        </div>
        <div className="tour-foot">
          <span className="tour-sp" />
          {at > 0 && !step.final && (
            <Button variant="outline" size="sm" onClick={() => setAt(at - 1)}>
              Back
            </Button>
          )}
          {step.final ? (
            <>
              <Button variant="outline" size="sm" onClick={() => end(false)}>
                Done
              </Button>
              <Button
                ref={next}
                variant="primary"
                size="sm"
                onClick={() => end(true)}
              >
                Open Settings
              </Button>
            </>
          ) : (
            <Button
              ref={next}
              variant="primary"
              size="sm"
              onClick={() => setAt(at + 1)}
            >
              {at === COUNT - 1 ? "Finish" : "Next"}
            </Button>
          )}
        </div>
      </div>
    </div>,
    host,
  );
}
