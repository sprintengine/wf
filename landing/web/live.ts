/**
 * The site itself, running on the phone and on the laptop that the landing page
 * draws (landing/web/LandingApp.tsx), and used as a rider would use it: the Spot
 * finder is looked at, a spot is pressed, and its page opens on its webcam.
 *
 * The two pages are frames of this site, each as large as the device's own
 * screen. src/main.tsx knows that it is in a frame, and keeps nothing on the
 * reader's device. Until both are drawn the same is played with pictures of
 * them (scripts/landing/shots.mjs), and only the pictures are shown on a small
 * screen, and where the reader saves data or asked for less motion.
 */
import type { scenePlayer as Player } from "./scenes";

export interface Tour {
  /** The spot that is opened. */
  spot: string;
  /** Where the finder looks round, "latitude,longitude". */
  near: string;
  /** The screen, in the page's own pixels. */
  size: readonly [number, number];
  /** The phone shows its map first, and then the list. */
  opensOnMap: boolean;
  /** How far the spot's page is moved up to its webcam, in its pixels. */
  webcamAt: number;
  /** Where the pictures are pressed, in the same pixels. */
  presses: {
    list?: readonly [number, number];
    spot: readonly [number, number];
  };
}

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
    el.className = "ld-live";
    el.src = src;
    el.tabIndex = -1;
    el.title = "wingfoil.ie";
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
    !!inFinder(tour.opensOnMap ? ".maplibregl-canvas" : "a[href^='/spot/']") &&
    !!spot?.contentDocument?.querySelector(
      '[data-webcam-picture][data-drawn="true"]',
    );
  const small = matchMedia("(max-width: 699px)").matches;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const saves = (navigator as { connection?: { saveData?: boolean } })
    .connection?.saveData;
  let near = false;
  const come = () => {
    if (!near || finder || small || saves || motion.matches) return;
    finder = frame(`/?tab=near&near=${tour.near}`);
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
  const show = (part: "map" | "list" | "spot", live: boolean) => {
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
  const first = tour.opensOnMap ? "map" : "list";

  const player = scenePlayer(device, {
    async play(pass, waitFor) {
      const wait = (ms: number) => waitFor(ms, pass);
      for (;;) {
        const live = drawn();
        const toggle = () => inFinder("[data-view-switch]");
        if (live && tour.opensOnMap && toggle()?.dataset.view === "map")
          toggle()!.click();
        const picture = still("spot");
        if (picture) picture.style.transform = "";
        spot?.contentWindow?.scrollTo(0, 0);
        const top = live && card();
        if (top) scrollerOf(top).scrollTo(0, 0);
        show(first, live);
        await wait(2400);
        if (tour.opensOnMap) {
          const button = live ? toggle() : null;
          await press(button ? middle(button) : tour.presses.list!, wait);
          button?.click();
          if (!live) show("list", false);
          await wait(1300);
        }
        const link = live ? card() : null;
        if (link) {
          const list = scrollerOf(link);
          const [, y] = middle(link);
          list.scrollBy({ top: y - height / 2, behavior: "smooth" });
          await wait(1100);
          await press(middle(link), wait);
        } else await press(tour.presses.spot, wait);
        show("spot", live);
        await wait(1500);
        if (tour.webcamAt) {
          if (live)
            spot?.contentWindow?.scrollTo({
              top: tour.webcamAt,
              behavior: "smooth",
            });
          else if (picture)
            picture.style.transform = `translateY(calc(${-tour.webcamAt}px * var(--live, 1)))`;
        }
        await wait(8000);
      }
    },
    still() {
      tap.classList.remove("is-on");
      show(first === "map" ? "list" : "spot", false);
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
