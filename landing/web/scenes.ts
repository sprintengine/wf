/**
 * The landing page's motion (landing/web/LandingApp.tsx draws the parts, and
 * landing/web/landing.css gives them their look).
 *
 * Every scene plays only while it is on screen and the tab is in view. Its
 * clock stands still the rest of the time, so a page that is left open does
 * not use the battery. A reader who asks for less motion is shown each
 * scene's finished still. Nothing here animates anything but `transform` and
 * `opacity`, so the browser moves it without laying the page out again.
 */
import { liveTour, type Tour } from "./live";

/** Around Donabate, on a phone. */
export const PHONE_TOUR: Tour = {
  spot: "donabate",
  near: "53.476,-6.118",
  size: [402, 815],
  webcamAt: 370,
  presses: { list: [310, 32], spot: [201, 407] },
};
/** Kilcrea's page on a laptop, dragged through its hours. */
export const LAPTOP_TOUR: Tour = {
  spot: "kilcrea",
  size: [1280, 800],
  webcamAt: 64,
  drag: { across: [423, 688, 1029, 1220], down: 700 },
};

type Wait = (ms: number, pass: number) => Promise<void>;
interface Scene {
  /** The scene's loop. Every wait in it is `await wait(ms, pass)`. */
  play(pass: number, wait: Wait): Promise<void>;
  /** Draws the finished scene, for a reader who asked for less motion. */
  still(): void;
}

const CANCEL = Symbol("cancel");

/**
 * Plays a scene while `el` can be seen. `wait` throws once a later pass, or
 * reduced motion, has taken over, so a stale pass stops at its next wait.
 * Returns what stops the scene for good.
 */
export function scenePlayer(el: Element, { play, still }: Scene) {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let current = 0;
  let onScreen = false;
  let sleepers: (() => void)[] = [];

  const active = () => onScreen && !document.hidden;
  const wake = () => {
    if (!active()) return;
    const woken = sleepers;
    sleepers = [];
    woken.forEach((resume) => resume());
  };
  const watch = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    wake();
  });
  watch.observe(el);
  document.addEventListener("visibilitychange", wake);

  // Waits for `ms` of the time in which the scene can be seen.
  const wait: Wait = async (ms, pass) => {
    let left = ms;
    while (left > 0) {
      if (pass !== current) throw CANCEL;
      if (!active()) {
        await new Promise<void>((resume) => sleepers.push(resume));
        continue;
      }
      const at = performance.now();
      await new Promise((resume) => setTimeout(resume, Math.min(left, 120)));
      if (active()) left -= performance.now() - at;
    }
    if (pass !== current) throw CANCEL;
  };

  // A stale pass ends in CANCEL, which is not an error.
  const start = () => {
    current += 1;
    play(current, wait).catch((error) => {
      if (error !== CANCEL) throw error;
    });
  };
  const stop = () => {
    current += 1;
    still();
  };
  const change = () => (motion.matches ? stop() : start());
  motion.addEventListener("change", change);
  if (motion.matches) still();
  else start();

  return {
    stop,
    end() {
      current += 1;
      sleepers = [];
      watch.disconnect();
      document.removeEventListener("visibilitychange", wake);
      motion.removeEventListener("change", change);
    },
  };
}

const shot = (name: string) => `/landing/${name}.webp`;

/* -------------------------------------------------- the phone, the laptop */

const phone = (root: HTMLElement) =>
  liveTour(root, "phone", PHONE_TOUR, scenePlayer);
const laptop = (root: HTMLElement) =>
  liveTour(root, "mac", LAPTOP_TOUR, scenePlayer);

/* --------------------------------------------------------------- the films */

/** The film's tides, metres, as scripts/landing/shots.mjs draws them. */
const TIDE = { low: 0.5, high: 4 };
/** The film runs from one high tide to the next, 12 hours and 25 minutes. */
const HIGH_AT = 6;
const TIDE_HOURS = 12.42;

/**
 * A film on a card, over the picture that stands there until it plays. It is
 * fetched whole as the reader nears it, because Safari plays a film straight
 * from its address only where the server sends it in parts. Without it, and for
 * less motion, the picture stands.
 */
function film(
  card: HTMLElement,
  name: string,
  follow?: (part: number) => void,
) {
  const video = card.querySelector("video")!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let url: string | null = null;
  let ended = false;
  let asked = false;
  let near = false;
  const load = async () => {
    asked = true;
    const small = matchMedia("(max-width: 699px)").matches;
    try {
      const reply = await fetch(`/landing/${name}${small ? "-sm" : ""}.mp4`);
      if (!reply.ok) return;
      const blob = await reply.blob();
      if (ended) return;
      url = URL.createObjectURL(blob);
      video.src = url;
      show();
    } catch {
      // Offline, or left: the picture is enough.
    }
  };
  const show = () => {
    if (near && !motion.matches) {
      if (!asked) void load();
      else if (url) video.play().catch(() => {});
    } else video.pause();
  };
  // What goes with the film moves a step at each frame of the page.
  let frame = 0;
  const step = () => {
    frame = video.paused ? 0 : requestAnimationFrame(step);
    follow!(video.currentTime / (video.duration || 1));
  };
  const playing = () => {
    video.classList.add("is-on");
    if (follow && !frame) step();
  };
  video.addEventListener("playing", playing);
  const watch = new IntersectionObserver(
    (entries) => {
      near = entries[entries.length - 1].isIntersecting;
      show();
    },
    { rootMargin: "300px 0px" },
  );
  watch.observe(card);
  motion.addEventListener("change", show);
  return {
    end() {
      ended = true;
      watch.disconnect();
      motion.removeEventListener("change", show);
      video.removeEventListener("playing", playing);
      cancelAnimationFrame(frame);
      video.pause();
      if (url) URL.revokeObjectURL(url);
    },
  };
}

/**
 * The tide going out of Malahide estuary and coming back in, on the site's own
 * tide map, from high tide. The hour slides along with the water.
 */
function tide(root: HTMLElement) {
  const card = root.querySelector<HTMLElement>('[data-scene="tide"]')!;
  const level = card.querySelector<HTMLElement>('[data-scene="tide-level"]')!;
  const hour = card.querySelector<HTMLElement>('[data-scene="tide-hour"]')!;
  return film(card, "tide", (part) => {
    const { low, high } = TIDE;
    const metres =
      (high + low) / 2 + ((high - low) / 2) * Math.cos(part * 2 * Math.PI);
    const time = HIGH_AT + part * TIDE_HOURS;
    hour.style.left = `${part * 100}%`;
    hour.textContent = `${String(Math.floor(time)).padStart(2, "0")}:${time % 1 < 0.5 ? "00" : "30"}`;
    level.textContent = `Tide ${metres.toFixed(1)} m`;
  });
}

/** The water in the webcam that is made of a rider's video. */
function webcam(root: HTMLElement) {
  const card = root.querySelector<HTMLElement>('[data-scene="webcam"]');
  return card ? film(card, "webcam") : { end() {} };
}

/* ---------------------------------------------------------- the events map */

/**
 * A finger presses Dollymount, its events slide out, and it presses one, whose
 * page opens: a moving picture, over and over, from when most of the map is
 * first in view. A reader who asked for less motion is left with the picture in
 * the page, of the events that have slid out.
 */
function events(root: HTMLElement) {
  const map = root.querySelector<HTMLImageElement>('[data-scene="events"]');
  if (!map || matchMedia("(prefers-reduced-motion: reduce)").matches)
    return { end() {} };
  map.src = shot("community-events-closed");
  const watch = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      map.src = shot("community-events-open");
    },
    { threshold: 0.6 },
  );
  watch.observe(map);
  return { end: () => watch.disconnect() };
}

/** Headings rise into place as they are scrolled into view. */
function rise(root: HTMLElement) {
  const watch = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        watch.unobserve(entry.target);
      }),
    { rootMargin: "0px 0px -8% 0px" },
  );
  root.querySelectorAll(".ld-rise").forEach((el) => watch.observe(el));
  return { end: () => watch.disconnect() };
}

/** Starts every scene on the page. Returns what stops them all. */
export function startScenes(root: HTMLElement): () => void {
  const scenes = [phone, laptop, tide, events, webcam, rise].map((scene) =>
    scene(root),
  );
  return () => scenes.forEach((scene) => scene.end());
}
