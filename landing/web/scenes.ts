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
import { FEATURES } from "../../shared/web/features";
import { OURS, windStars, type WindBand } from "../../force5/src/stars";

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
function scenePlayer(el: Element, { play, still }: Scene) {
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

/* ------------------------------------------------------ the phone's tour */

/**
 * A stop on the tour. `box` is [x, y, width, height] on the page that the
 * phone shows, 390 by 694 (scripts/landing/shots.mjs prints where things
 * are), and `y` is where the card's top edge goes.
 */
const TOUR: readonly {
  img: string;
  box: [number, number, number, number];
  y: number;
  text: string;
}[] = [
  FEATURES.events
    ? {
        img: "phone-events",
        box: [18, 394, 142, 50],
        y: 250,
        text: "Find events on the map, and add your own.",
      }
    : {
        img: "phone-map",
        box: [8, 592, 374, 96],
        y: 446,
        text: "The best spots at every hour, on one map of Ireland.",
      },
  {
    img: "phone-list",
    box: [8, 120, 374, 288],
    y: 436,
    text: "Stars show you the best times to go, at every spot.",
  },
  ...(FEATURES.webcam
    ? [
        {
          img: "phone-spot",
          box: [12, 376, 366, 296] as [number, number, number, number],
          y: 262,
          text: "A webcam drawn from the forecast, at some spots.",
        },
      ]
    : []),
  {
    img: "phone-models",
    box: [10, 562, 370, 56],
    y: 400,
    text: "Compare different forecasts for every spot.",
  },
];

/** The screen the phone opens on, which is in the page from the start. */
export const FIRST_SCREEN = TOUR[0].img;

function tour(root: HTMLElement) {
  const phone = root.querySelector<HTMLElement>('[data-scene="phone"]')!;
  const screen = phone.querySelector<HTMLElement>('[data-scene="screen"]')!;
  const shots = phone.querySelector<HTMLElement>('[data-scene="shots"]')!;
  const wide = matchMedia("(min-width: 900px)");

  // The first picture is in the page already. The rest are asked for one
  // stop ahead of the tour.
  const images = new Map<string, HTMLImageElement>();
  images.set(TOUR[0].img, shots.querySelector("img")!);
  const load = (name: string) => {
    if (images.has(name)) return;
    const img = new Image();
    img.alt = "";
    img.decoding = "async";
    img.src = shot(name);
    images.set(name, shots.appendChild(img));
  };
  const show = (name: string) =>
    images.forEach((img, key) => img.classList.toggle("is-on", key === name));

  let callout: HTMLElement | null = null;
  // The card hangs off the phone's left side or its right on a wide page,
  // turn about. On a narrow page it stays inside the phone.
  function point(index: number) {
    const stop = TOUR[index];
    const side = !wide.matches ? "in" : index % 2 ? "right" : "left";
    const [x, y, w, h] = stop.box;
    const el = document.createElement("div");
    el.className = "ld-co";
    el.innerHTML = `<svg viewBox="0 0 390 694"><path class="ld-co-line" pathLength="1"/><rect class="ld-co-box" pathLength="1" x="${x}" y="${y}" width="${w}" height="${h}" rx="14"/></svg><div class="ld-co-card"></div>`;
    const card = el.querySelector<HTMLElement>(".ld-co-card")!;
    card.textContent = stop.text;
    card.style.top = `${stop.y}px`;
    if (side === "left") card.style.right = "262px";
    else if (side === "right") card.style.left = "262px";
    else card.style.left = "16px";
    card.style.transformOrigin = side === "right" ? "0 50%" : "100% 50%";
    screen.appendChild(el);
    const from =
      side === "left"
        ? card.offsetLeft + card.offsetWidth - 40
        : card.offsetLeft + 44;
    const to = Math.min(Math.max(from, x + 16), x + w - 16);
    const above = stop.y < y;
    el.querySelector(".ld-co-line")!.setAttribute(
      "d",
      above
        ? `M${from} ${stop.y + card.offsetHeight} L${to} ${y}`
        : `M${from} ${stop.y} L${to} ${y + h}`,
    );
    void el.offsetWidth;
    el.classList.add("is-in");
    callout = el;
  }
  function clear() {
    const old = callout;
    callout = null;
    if (!old) return;
    old.classList.add("is-out");
    setTimeout(() => old.remove(), 320);
  }

  return scenePlayer(phone, {
    async play(pass, wait) {
      for (let i = 0; ; i = (i + 1) % TOUR.length) {
        load(TOUR[i].img);
        show(TOUR[i].img);
        await wait(650, pass);
        point(i);
        load(TOUR[(i + 1) % TOUR.length].img);
        await wait(3900, pass);
        clear();
        await wait(260, pass);
      }
    },
    still() {
      clear();
      show(TOUR[0].img);
      point(0);
    },
  });
}

/* ---------------------------------------------------- the laptop's finder */

/** The list scrolls down and back, and then two presses change the day. */
function laptop(root: HTMLElement) {
  const mac = root.querySelector<HTMLElement>('[data-scene="mac"]')!;
  const list = mac.querySelector<HTMLElement>('[data-scene="mac-list"]')!;
  const tap = mac.querySelector<HTMLElement>('[data-scene="mac-tap"]')!;
  const days = [...mac.querySelectorAll<HTMLElement>(".ld-mac-day")];
  const reset = () => {
    list.style.transform = "";
    days.forEach((day) => day.classList.remove("is-on"));
    tap.classList.remove("is-on");
  };
  return scenePlayer(mac, {
    async play(pass, wait) {
      for (;;) {
        reset();
        await wait(1400, pass);
        tap.style.left = "15%";
        tap.style.top = "74%";
        tap.classList.add("is-on");
        await wait(300, pass);
        list.style.transform = "translateY(-24%)";
        tap.style.top = "34%";
        await wait(900, pass);
        tap.classList.remove("is-on");
        await wait(2700, pass);
        list.style.transform = "";
        await wait(3200, pass);
        // The finder's "Next day" arrow, on the picture.
        tap.style.left = "20.8%";
        tap.style.top = "11.1%";
        for (const day of days) {
          await wait(750, pass);
          tap.classList.add("is-on");
          await wait(320, pass);
          day.classList.add("is-on");
          tap.classList.remove("is-on");
          await wait(2300, pass);
        }
      }
    },
    still: reset,
  });
}

/* --------------------------------------------------------------- the stars */

/** The example's spots, and the wind at each at the hour shown, in knots. */
const SPOTS: readonly (readonly [string, string, number])[] = [
  ["Keel Beach", "Co. Mayo", 24],
  ["Bertra Beach", "Co. Mayo", 19],
  ["Dollymount", "Co. Dublin", 15],
  ["Tullan Strand", "Co. Donegal", 13],
  ["Rusheen Bay", "Co. Galway", 11],
];
/** The track's span, in knots. */
const TRACK = 50;
const STAR =
  '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z"/></svg>';

/**
 * The site's own rating (force5/src/stars.ts), for a rider whose lightest
 * wind is `min` and whose strongest is `max`: the sweet spot keeps the width
 * and the place that ours has above the lightest wind.
 */
const band = (min: number, max: number): WindBand => ({
  min,
  sweetLow: min + (OURS.wind.sweetLow - OURS.wind.min),
  sweetHigh: min + (OURS.wind.sweetHigh - OURS.wind.min),
  max,
});
const starsAt = (kn: number, min: number, max: number) =>
  Math.max(0, Math.min(5, Math.round(windStars(kn, band(min, max)))));

function rating(root: HTMLElement) {
  const $ = (name: string) =>
    root.querySelector<HTMLElement>(`[data-scene="rate-${name}"]`)!;
  const card = root.querySelector<HTMLElement>('[data-scene="rate"]')!;
  const track = $("track");
  const knob = $("knob");
  const top = $("strong");
  const hatch = $("hatch");
  const strip = $("band");
  const finger = $("finger");
  const from = $("from");
  const to = $("to");
  const at = (kn: number) => `${(kn / TRACK) * 100}%`;

  $("ticks").innerHTML =
    [10, 20, 30, 40]
      .map((kn) => `<span style="left:${at(kn)}">${kn}</span>`)
      .join("") + '<span style="left:97%">kn</span>';
  $("spots").innerHTML = SPOTS.map(
    ([name, county, kn]) =>
      `<div class="ld-spot"><div><b>${name}</b><small>${county}</small></div><span class="ld-kn">${kn} kn</span><div class="ld-st">${STAR.repeat(5)}</div></div>`,
  ).join("");
  const rows = [...card.querySelectorAll<HTMLElement>(".ld-st")];

  /** The two ends as they stand, in knots, and the one that the finger is on. */
  let light: number = OURS.wind.min;
  let strong: number = OURS.wind.max;
  let held: "light" | "strong" = "light";
  let shown = "";
  function draw() {
    knob.style.left = at(light);
    top.style.left = hatch.style.left = at(strong);
    finger.style.left = at(held === "light" ? light : strong);
    const low = Math.round(light);
    const high = Math.round(strong);
    if (`${low} ${high}` === shown) return;
    shown = `${low} ${high}`;
    knob.textContent = from.textContent = String(low);
    top.textContent = to.textContent = String(high);
    // The band under the track: the stars that each knot is given, as runs.
    const runs: [number, number][] = [];
    for (let kn = low; kn < high; kn++) {
      const stars = starsAt(kn, low, high);
      if (!stars) continue;
      const last = runs[runs.length - 1];
      if (last && last[0] === stars) last[1] += 1;
      else runs.push([stars, 1]);
    }
    const length = runs.reduce((sum, [, knots]) => sum + knots, 0);
    strip.style.left = at(low);
    strip.style.width = at(length);
    strip.innerHTML = runs
      .map(
        ([stars, knots]) =>
          `<span style="flex:${knots};--n:${stars}">${knots > 1 ? stars : ""}</span>`,
      )
      .join("");
    rows.forEach((row, i) =>
      [...row.children].forEach((star, n) =>
        star.classList.toggle("is-lit", n < starsAt(SPOTS[i][2], low, high)),
      ),
    );
  }
  /** Moves one end, and keeps the two a sweet spot and more apart. */
  function set(end: "light" | "strong", value: number) {
    held = end;
    if (end === "light") light = Math.min(strong - 12, Math.max(4, value));
    else strong = Math.max(light + 12, Math.min(45, value));
    draw();
  }
  draw();

  const player = scenePlayer(card, {
    async play(pass, wait) {
      const glide = async (end: "light" | "strong", target: number) => {
        const start = end === "light" ? light : strong;
        for (let t = 0; t <= 1; t += 1 / 36) {
          const eased = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
          set(end, start + (target - start) * eased);
          await wait(34, pass);
        }
        set(end, target);
      };
      /** The finger comes down on one end, drags it, and lifts. */
      const drag = async (end: "light" | "strong", target: number) => {
        held = end;
        draw();
        finger.classList.add("is-on");
        await wait(350, pass);
        await glide(end, target);
        await wait(300, pass);
        finger.classList.remove("is-on");
      };
      for (;;) {
        await wait(1500, pass);
        await drag("light", 14);
        await wait(900, pass);
        await drag("strong", 27);
        await wait(2200, pass);
        await drag("strong", OURS.wind.max);
        await wait(500, pass);
        await drag("light", OURS.wind.min);
        await wait(1200, pass);
      }
    },
    still() {
      finger.classList.remove("is-on");
    },
  });

  // The visitor takes the nearer handle, and the finger lets go for good.
  let taken: "light" | "strong" = "light";
  const knots = (event: PointerEvent) => {
    const box = track.getBoundingClientRect();
    return ((event.clientX - box.left) / box.width) * TRACK;
  };
  const down = (event: PointerEvent) => {
    player.stop();
    const kn = knots(event);
    taken = Math.abs(kn - light) <= Math.abs(kn - strong) ? "light" : "strong";
    track.setPointerCapture(event.pointerId);
    set(taken, kn);
  };
  const move = (event: PointerEvent) => {
    if (track.hasPointerCapture(event.pointerId)) set(taken, knots(event));
  };
  track.addEventListener("pointerdown", down);
  track.addEventListener("pointermove", move);
  return {
    end() {
      player.end();
      track.removeEventListener("pointerdown", down);
      track.removeEventListener("pointermove", move);
    },
  };
}

/* ------------------------------------------------- -------------- the tide */

/** The tide map goes from high water to low water and back. */
function tide(root: HTMLElement) {
  const card = root.querySelector<HTMLElement>('[data-scene="tide"]')!;
  return scenePlayer(card, {
    async play(pass, wait) {
      for (;;) {
        await wait(2800, pass);
        card.classList.toggle("is-low");
      }
    },
    still() {
      card.classList.remove("is-low");
    },
  });
}

/* ------------------------------------------- the webcam and the events map */

/**
 * A film of the webcam's water over its first picture. It is fetched whole as
 * the reader nears it, because Safari plays a film straight from its address
 * only where the server sends it in parts. Without it the picture stands.
 */
function webcam(root: HTMLElement) {
  const card = root.querySelector<HTMLElement>('[data-scene="webcam"]');
  if (!card) return { end() {} };
  const film = card.querySelector("video")!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let url: string | null = null;
  let ended = false;
  let asked = false;
  let near = false;
  const load = async () => {
    asked = true;
    const small = matchMedia("(max-width: 699px)").matches;
    try {
      const reply = await fetch(`/landing/webcam${small ? "-sm" : ""}.mp4`);
      if (!reply.ok) return;
      const blob = await reply.blob();
      if (ended) return;
      url = URL.createObjectURL(blob);
      film.src = url;
      show();
    } catch {
      // Offline, or left: the picture is enough.
    }
  };
  const show = () => {
    if (near && !motion.matches) {
      if (!asked) void load();
      else if (url) film.play().catch(() => {});
    } else film.pause();
  };
  const playing = () => film.classList.add("is-on");
  film.addEventListener("playing", playing);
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
      film.removeEventListener("playing", playing);
      film.pause();
      if (url) URL.revokeObjectURL(url);
    },
  };
}

/**
 * The events slide out of their spot, once, when most of the map is in view.
 * The moving picture ends on the one in the page, which a reader who asked for less
 * motion is left with.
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
  const scenes = [tour, laptop, rating, tide, webcam, events, rise].map(
    (scene) => scene(root),
  );
  return () => scenes.forEach((scene) => scene.end());
}
