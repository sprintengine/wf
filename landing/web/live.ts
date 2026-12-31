/**
 * The site itself, running on the phone and on the laptop that the landing page
 * draws (landing/web/LandingApp.tsx), and used as a rider would use it: the Spot
 * finder is looked at, a spot is pressed, and its page opens on its webcam. Or
 * the spot's page is open from the start, and a finger drags along its graph:
 * the page and its webcam follow it from hour to hour.
 *
 * The pages are frames of this site, each as large as the device's own
 * screen. src/main.tsx knows that it is in a frame, and keeps nothing on the
 * reader's device. Until they are drawn the same is played with pictures of
 * them (scripts/landing/shots.mjs), and only the pictures are shown on a small
 * screen, and where the reader saves data or asked for less motion.
 */
import type { scenePlayer as Player } from "./scenes";
import { BRAND } from "../../site/shared/brand";

export interface Tour {
  /** The spot that is opened. */
  spot: string;
  /** Where the finder looks round, "latitude,longitude"; none, no finder. */
  near?: string;
  /** The screen, in the page's own pixels. */
  size: readonly [number, number];
  /** How far the spot's page is moved up to its webcam, in its pixels. */
  webcamAt: number;
  /** Where the pictures are pressed, in the same pixels. */
  presses?: {
    list: readonly [number, number];
    spot: readonly [number, number];
  };
  /**
   * The finger's way along the graph, for a page that is open from the start:
   * how far across each picture's hour is (`data-still` "0", "1" and on), and
   * how far down the finger is.
   */
  drag?: { across: readonly number[]; down: number };
}

/**
 * What a dragged page is told of its rider (src/main.tsx): the graph, and the
 * hours of daylight only, since a webcam shows nothing by night.
 */
const DRAGGED = JSON.stringify({ spotHours: "graph", nightHours: "hide" });
/** How often the finger rests as it is dragged along the site's own graph. */
const RESTS = 4;

/** How close the device is to the window when its pages are fetched. */
const NEAR = "200px 0px";

/** The nearest box round `el` that scrolls, inside its own page only. */
function scrollerOf(el: Element): Element {
  const page = el.ownerDocument;
  for (let up = el.parentElement; up; up = up.parentElement) {
    const { overflowY } = page.defaultView!.getComputedStyle(up);
    if (/auto|scroll/.test(overflowY) && up.scrollHeight > up.clientHeight + 1)
      return up;
  }
  return page.scrollingElement ?? page.documentElement;
}

export function liveTour(
  root: HTMLElement,
  name: string,
  tour: Tour,
  scenePlayer: typeof Player,
) {
  const device = root.querySelector<HTMLElement>(`[data-scene="${name}"]`)!;
  const screen = device.querySelector<HTMLElement>("[data-screen]")!;
  const tap = device.querySelector<HTMLElement>(".ld-tap")!;
  const still = (part: string) =>
    screen.querySelector<HTMLElement>(`[data-still="${part}"]`);
  const [width, height] = tour.size;

  /* ---- the pages */
  let finder: HTMLIFrameElement | null = null;
  let spot: HTMLIFrameElement | null = null;
  const frame = (src: string) => {
    const el = document.createElement("iframe");
    if (tour.drag) el.name = DRAGGED;
    el.className = "ld-live";
    el.src = src;
    el.tabIndex = -1;
    el.title = BRAND.name;
    el.setAttribute("aria-hidden", "true");
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;
    screen.insertBefore(el, tap);
    return el;
  };
  const size = new ResizeObserver(() =>
    screen.style.setProperty("--live", String(screen.clientWidth / width)),
  );
  size.observe(screen);
  const inFinder = (selector: string) =>
    finder?.contentDocument?.querySelector<HTMLElement>(selector) ?? null;
  const card = () => inFinder(`a[href^="/spot/${tour.spot}"]`);
  const drawn = () =>
    (!tour.near || !!inFinder(".maplibregl-canvas")) &&
    !!spot?.contentDocument?.querySelector(
      '[data-webcam-picture][data-drawn="true"]',
    );
  const small = matchMedia("(max-width: 699px)").matches;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const saves = (navigator as { connection?: { saveData?: boolean } })
    .connection?.saveData;
  let near = false;
  const come = () => {
    if (!near || spot || small || saves || motion.matches) return;
    if (tour.near) finder = frame(`/?tab=near&near=${tour.near}`);
    // At today's best hour, so that it is never the dark or a bare low tide.
    spot = frame(`/spot/${tour.spot}?at=best`);
  };
  const go = () => {
    finder?.remove();
    spot?.remove();
    finder = spot = null;
  };
  const watch = new IntersectionObserver(
    (entries) => {
      near = entries[entries.length - 1].isIntersecting;
      // The landing page's own files come first.
      if (!near) go();
      else if (document.readyState === "complete") come();
      else addEventListener("load", come, { once: true });
    },
    { rootMargin: NEAR },
  );
  watch.observe(device);

  /* ---- what is seen */
  const show = (part: string, live: boolean) => {
    screen
      .querySelectorAll<HTMLElement>("[data-still]")
      .forEach((el) =>
        el.classList.toggle("is-on", !live && el.dataset.still === part),
      );
    finder?.classList.toggle("is-on", live && part !== "spot");
    spot?.classList.toggle("is-on", live && part === "spot");
  };
  const press = async (
    at: readonly [number, number],
    wait: (ms: number) => Promise<void>,
  ) => {
    tap.style.left = `${(at[0] / width) * 100}%`;
    tap.style.top = `${(at[1] / height) * 100}%`;
    tap.classList.add("is-on");
    await wait(420);
    tap.classList.remove("is-on");
  };
  const middle = (el: Element): [number, number] => {
    const box = el.getBoundingClientRect();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  type Wait = (ms: number) => Promise<void>;

  /** From the finder's map to its list, and to the spot that is pressed. */
  const visit = async (wait: Wait) => {
    const live = drawn();
    const toggle = () => inFinder("[data-view-switch]");
    if (live && toggle()?.dataset.view === "map") toggle()!.click();
    const picture = still("spot");
    if (picture) picture.style.transform = "";
    spot?.contentWindow?.scrollTo(0, 0);
    const top = live && card();
    if (top) scrollerOf(top).scrollTo(0, 0);
    show("map", live);
    await wait(2400);
    const button = live ? toggle() : null;
    await press(button ? middle(button) : tour.presses!.list, wait);
    button?.click();
    if (!live) show("list", false);
    await wait(1300);
    const link = live ? card() : null;
    if (link) {
      const list = scrollerOf(link);
      const [, y] = middle(link);
      list.scrollBy({ top: y - height / 2, behavior: "smooth" });
      await wait(1100);
      await press(middle(link), wait);
    } else await press(tour.presses!.spot, wait);
    show("spot", live);
    await wait(1500);
    if (live)
      spot?.contentWindow?.scrollTo({ top: tour.webcamAt, behavior: "smooth" });
    else if (picture)
      picture.style.transform = `translateY(calc(${-tour.webcamAt}px * var(--live, 1)))`;
    await wait(8000);
  };

  /** Along the spot's graph and back, resting on the way. */
  const drag = async (wait: Wait) => {
    const { across, down } = tour.drag!;
    const live = drawn();
    const page = live ? spot!.contentDocument! : null;
    spot?.contentWindow?.scrollTo(0, tour.webcamAt);
    show(live ? "spot" : "0", live);
    const graph = page?.querySelector("[data-graph-svg]");
    const line = page?.querySelector("[data-cursor-line]");
    const start = line ? middle(line)[0] : across[0];
    const end = width - 60;
    const stops = graph
      ? Array.from(
          { length: RESTS },
          (_, i) => start + ((end - start) * (i + 1)) / RESTS,
        )
      : across.slice(1);
    let at = start;
    /** Puts the finger at `x`, and the page's hour with it. */
    const put = (x: number) => {
      at = x;
      tap.style.left = `${(x / width) * 100}%`;
      tap.style.top = `${(down / height) * 100}%`;
      graph?.dispatchEvent(
        new PointerEvent("pointermove", {
          bubbles: true,
          clientX: x,
          clientY: down,
          pointerType: "mouse",
        }),
      );
    };
    const go = async (x: number, steps: number) => {
      const from = at;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        put(from + (x - from) * t * t * (3 - 2 * t));
        await wait(40);
      }
    };
    put(start);
    await wait(1800);
    tap.classList.add("is-on", "is-held");
    await wait(500);
    for (const [i, stop] of stops.entries()) {
      await go(stop, 36);
      if (!live) show(String(i + 1), false);
      await wait(1500);
    }
    await go(start, 48);
    if (!live) show("0", false);
    await wait(400);
    tap.classList.remove("is-on", "is-held");
    await wait(2600);
  };

  const player = scenePlayer(device, {
    async play(pass, waitFor) {
      const wait = (ms: number) => waitFor(ms, pass);
      tap.classList.remove("is-on", "is-held");
      for (;;) await (tour.drag ? drag(wait) : visit(wait));
    },
    still() {
      tap.classList.remove("is-on", "is-held");
      show(tour.drag ? "0" : "list", false);
    },
  });
  return {
    end() {
      player.end();
      watch.disconnect();
      size.disconnect();
      removeEventListener("load", come);
      go();
    },
  };
}
