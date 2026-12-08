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
  {
    img: "phone-chart",
    box: [30, 573, 110, 38],
    y: 436,
    text: "ECMWF, HARMONIE, ICON-EU and GFS. Every model is free.",
  },
  {
    img: "phone-map",
    box: [8, 583, 374, 48],
    y: 446,
    text: "Wind, waves, weather and tide, on one map of Ireland.",
  },
  {
    img: "phone-list",
    box: [8, 120, 374, 166],
    y: 318,
    text: "Every hour of every spot is rated in stars.",
  },
  {
    img: "phone-spot",
    box: [8, 148, 374, 136],
    y: 316,
    text: "Fifteen days ahead, with the next good window found for you.",
  },
  {
    img: "phone-models",
    box: [10, 356, 370, 56],
    y: 446,
    text: "Compare the models hour by hour, on every spot.",
  },
];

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
 * wind is `min`: the sweet spot keeps the width and the place that ours has
 * above it.
 */
const band = (min: number): WindBand => ({
  min,
  sweetLow: min + (OURS.wind.sweetLow - OURS.wind.min),
  sweetHigh: min + (OURS.wind.sweetHigh - OURS.wind.min),
  max: OURS.wind.max,
});
const starsAt = (kn: number, min: number) =>
  Math.max(0, Math.min(5, Math.round(windStars(kn, band(min)))));

function rating(root: HTMLElement) {
  const $ = (name: string) =>
    root.querySelector<HTMLElement>(`[data-scene="rate-${name}"]`)!;
  const card = root.querySelector<HTMLElement>('[data-scene="rate"]')!;
  const track = $("track");
  const knob = $("knob");
  const strip = $("band");
  const finger = $("finger");
  const from = $("from");
  const at = (kn: number) => `${(kn / TRACK) * 100}%`;
  const strong = OURS.wind.max;

  $("hatch").style.left = at(strong);
  $("strong").style.left = at(strong);
  $("strong").textContent = String(strong);
  $("ticks").innerHTML =
    [10, 20, 30, 40]
      .map((kn) => `<span style="left:${at(kn)}">${kn}</span>`)
      .join("") + '<span style="left:97%">kn</span>';
  $("spots").innerHTML = SPOTS.map(
    ([name, county, kn]) =>
      `<div class="ld-spot"><div><b>${name}</b><small>${county}</small></div><span class="ld-kn">${kn} kn</span><div class="ld-st">${STAR.repeat(5)}</div></div>`,
  ).join("");
  const rows = [...card.querySelectorAll<HTMLElement>(".ld-st")];

  let shown = -1;
  function set(value: number) {
    const light = Math.min(22, Math.max(4, value));
    knob.style.left = finger.style.left = at(light);
    const whole = Math.round(light);
    if (whole === shown) return;
    shown = whole;
    knob.textContent = from.textContent = String(whole);
    // The band under the track: the stars that each knot is given, as runs.
    const runs: [number, number][] = [];
    for (let kn = whole; kn < strong; kn++) {
      const stars = starsAt(kn, whole);
      if (!stars) continue;
      const last = runs[runs.length - 1];
      if (last && last[0] === stars) last[1] += 1;
      else runs.push([stars, 1]);
    }
    const length = runs.reduce((sum, [, knots]) => sum + knots, 0);
    strip.style.left = at(whole);
    strip.style.width = at(length);
    strip.innerHTML = runs
      .map(
        ([stars, knots]) =>
          `<span style="flex:${knots};--n:${stars}">${knots > 1 ? stars : ""}</span>`,
      )
      .join("");
    rows.forEach((row, i) =>
      [...row.children].forEach((star, n) =>
        star.classList.toggle("is-lit", n < starsAt(SPOTS[i][2], whole)),
      ),
    );
  }
  set(OURS.wind.min);

  const player = scenePlayer(card, {
    async play(pass, wait) {
      let value: number = OURS.wind.min;
      const glide = async (to: number) => {
        const start = value;
        for (let t = 0; t <= 1; t += 1 / 36) {
          const eased = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
          value = start + (to - start) * eased;
          set(value);
          await wait(34, pass);
        }
        value = to;
        set(value);
      };
      for (;;) {
        await wait(1500, pass);
        finger.classList.add("is-on");
        await wait(350, pass);
        await glide(17);
        await wait(1500, pass);
        await glide(7);
        await wait(1500, pass);
        await glide(OURS.wind.min);
        finger.classList.remove("is-on");
        await wait(1800, pass);
      }
    },
    still() {
      finger.classList.remove("is-on");
    },
  });

  // The visitor takes the handle, and the finger lets go for good.
  const drag = (event: PointerEvent) => {
    const box = track.getBoundingClientRect();
    set(((event.clientX - box.left) / box.width) * TRACK);
  };
  const down = (event: PointerEvent) => {
    player.stop();
    track.setPointerCapture(event.pointerId);
    drag(event);
  };
  const move = (event: PointerEvent) => {
    if (track.hasPointerCapture(event.pointerId)) drag(event);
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

/* ------------------------------------------------- the tide and the models */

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

/**
 * The models float while their field is on screen (the float itself is a CSS
 * animation, which this only lets run), and lean towards the pointer.
 */
function models(root: HTMLElement) {
  const field = root.querySelector<HTMLElement>('[data-scene="field"]')!;
  const watch = new IntersectionObserver((entries) =>
    field.classList.toggle(
      "is-seen",
      entries[entries.length - 1].isIntersecting,
    ),
  );
  watch.observe(field);
  let frame = 0;
  const lean = (event: PointerEvent) => {
    if (frame || event.pointerType === "touch") return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const box = field.getBoundingClientRect();
      field.style.setProperty(
        "--ld-tx",
        String(((event.clientX - box.left) / box.width - 0.5) * 2),
      );
      field.style.setProperty(
        "--ld-ty",
        String(((event.clientY - box.top) / box.height - 0.5) * 2),
      );
    });
  };
  const level = () => {
    field.style.setProperty("--ld-tx", "0");
    field.style.setProperty("--ld-ty", "0");
  };
  field.addEventListener("pointermove", lean);
  field.addEventListener("pointerleave", level);
  return {
    end() {
      watch.disconnect();
      cancelAnimationFrame(frame);
      field.removeEventListener("pointermove", lean);
      field.removeEventListener("pointerleave", level);
    },
  };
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
  const scenes = [tour, laptop, rating, tide, models, rise].map((scene) =>
    scene(root),
  );
  return () => scenes.forEach((scene) => scene.end());
}
