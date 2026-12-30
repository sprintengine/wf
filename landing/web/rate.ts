/**
 * The motion of the landing page's settings card (landing/web/Rating.tsx): how much wind they like,
 * the stars that they give each wind direction, and the angle that they can
 * wing foil at. A finger sets one screen, the card slides to the next, and so
 * on round. The visitor can open a screen from its tab and drag its handles,
 * and the finger then lets go for good.
 *
 * The screens are drawn as Settings draws them (src/Settings.tsx), and the
 * stars are the site's own (force5/src/stars.ts). The angle moves no star: it
 * is the course that the map draws, so the last screen is that map.
 */
import {
  NEVER,
  OURS,
  windStars,
  type DirectionKey,
} from "../../force5/src/stars";
import {
  DIRECTION_NAME,
  WEB_DIRS,
  WEB_R,
  offAt,
  polar,
  webRadius,
} from "../../spot/web/yourStars";
import type { scenePlayer } from "./scenes";

/**
 * The example's spots, the wind at each in knots, and how that wind meets the
 * shore: a west wind, against each spot's own bearing out to sea
 * (data/locations/shore-facing.json).
 */
const SPOTS: readonly (readonly [string, string, number, DirectionKey])[] = [
  ["Keel Beach", "Co. Mayo", 26, "crossOn"],
  ["Strandhill", "Co. Sligo", 20, "onshore"],
  ["Dollymount", "Co. Dublin", 17, "crossOff"],
  ["Tullan Strand", "Co. Donegal", 13, "crossOn"],
  ["Tramore", "Co. Waterford", 11, "cross"],
];
/** The spots under the wind directions, where the web takes the room. */
const FEW = 3;
/** The track's span, in knots. */
const TRACK = 50;
/** The furthest either angle goes, in degrees, as in Settings. */
const ANGLE_MAX = 45;
const STAR =
  '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z"/></svg>';

/** The settings as they stand. Every figure may be part way through a drag. */
interface Settings {
  light: number;
  strong: number;
  off: Record<DirectionKey, number>;
  up: number;
  down: number;
}
const ours = (): Settings => ({
  light: OURS.wind.min,
  strong: OURS.wind.max,
  off: { ...OURS.direction },
  up: 0,
  down: 10,
});

/**
 * The stars for a wind alone. The sweet spot keeps the width and the place
 * that ours has above the lightest wind.
 */
const starsAt = (kn: number, min: number, max: number) =>
  Math.max(
    0,
    Math.min(
      5,
      Math.round(
        windStars(kn, {
          min,
          sweetLow: min + (OURS.wind.sweetLow - OURS.wind.min),
          sweetHigh: min + (OURS.wind.sweetHigh - OURS.wind.min),
          max,
        }),
      ),
    ),
  );

const clamp = (x: number, low: number, high: number) =>
  Math.min(high, Math.max(low, x));
const f1 = (n: number) => n.toFixed(1);

/* ------------------------------------------------------------- the web */

const SPOKES = WEB_DIRS.flatMap((d) => d.at.map((a) => ({ key: d.key, a })));
const RING = [...SPOKES].sort(
  (p, q) => ((p.a + 360) % 360) - ((q.a + 360) % 360),
);
const unkind = (key: DirectionKey) => key === "offshore" || key === "crossOff";

/** The beach from above, and a spoke for each way that the wind can meet it. */
function webSvg(off: Settings["off"]) {
  const spokes = SPOKES.map(({ key, a }) => {
    const [x, y] = polar(a, WEB_R);
    const side = Math.abs(a) === 90;
    const slant = !side && a % 180 !== 0;
    const out = a > 0 ? 1 : -1;
    const [tx, ty] = polar(a, WEB_R + (side ? 10 : slant ? 14 : 19));
    const p = (turn: number, r: number) =>
      polar(a + turn, r)
        .map(f1)
        .join(" ");
    const is = unkind(key) ? " is-unkind" : "";
    return (
      `<line class="ld-web-spoke" x2="${f1(x)}" y2="${f1(y)}"/>` +
      `<path class="ld-web-arrow${is}" d="M${p(0, WEB_R + 1)}L${p(0, WEB_R + 12)}M${p(-3.5, WEB_R + 7)}L${p(0, WEB_R + 12)}L${p(3.5, WEB_R + 7)}"/>` +
      `<text class="ld-web-name${is}" x="${f1(slant ? tx + out * 8 : tx)}" y="${f1(side ? 23 : ty + 3)}" text-anchor="${side || slant ? (out > 0 ? "start" : "end") : "middle"}">${DIRECTION_NAME[key].toLowerCase()}</text>`
    );
  }).join("");
  const shape = RING.map(({ key, a }) =>
    polar(a, webRadius(off[key])).map(f1).join(","),
  ).join(" ");
  const dots = SPOKES.map(({ key, a }) => {
    const [x, y] = polar(a, webRadius(off[key]));
    return key === "offshore"
      ? `<circle class="ld-web-never" r="6.5"/>`
      : `<circle class="ld-dot" cx="${f1(x)}" cy="${f1(y)}" r="9.5"/>`;
  }).join("");
  return (
    `<rect class="ld-web-sea" x="-190" y="-140" width="380" height="140"/>` +
    `<rect class="ld-web-land" x="-190" y="0" width="380" height="140"/>` +
    `<line class="ld-web-beach" x1="-190" x2="190"/>` +
    `<text class="ld-pic-word" x="-180" y="-122">Sea</text>` +
    `<text class="ld-pic-word" x="-180" y="130">Land</text>` +
    `<circle class="ld-web-rim" r="${WEB_R}"/>` +
    [1, 2, 3, 4]
      .map((n) => `<circle class="ld-web-ring" r="${webRadius(n)}"/>`)
      .join("") +
    spokes +
    `<polygon class="ld-web-shape" points="${shape}"/>` +
    dots
  );
}

/* ----------------------------------------------------------- the angle */

/** The picture's frame: the board at the middle, the wind from the top. */
const UP = { cx: 150, cy: 168, r: 118 };

/** A point `r` out on a heading `a` degrees off the wind. */
const onto = (a: number, r: number): [number, number] => {
  const [x, y] = polar(a, r);
  return [UP.cx + x, UP.cy + y];
};
const sector = (a1: number, a2: number) => {
  const [r, at] = [UP.r, (a: number) => onto(a, UP.r).map(f1).join(" ")];
  return `M${UP.cx} ${UP.cy}L${at(a1)}A${r} ${r} 0 ${a2 - a1 > 180 ? 1 : 0} 1 ${at(a2)}Z`;
};

/** The two courses that the rider can hold, and the part where they cannot. */
function angleSvg(up: number, down: number) {
  const { cx, cy, r } = UP;
  const high = 90 - up;
  const deep = 90 + down;
  const both = (draw: (side: 1 | -1) => string) => draw(1) + draw(-1);
  const word = (x: number, y: number, text: string, as = "") =>
    `<text class="ld-pic-word${as}" x="${f1(x)}" y="${f1(y)}" text-anchor="middle">${text}</text>`;
  return (
    `<defs><pattern id="ld-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="ld-up-hatch" y2="5"/></pattern></defs>` +
    `<circle class="ld-up-face" cx="${cx}" cy="${cy}" r="${r}"/>` +
    `<path class="ld-up-nogo" d="${sector(-high, high)}"/>` +
    `<path class="ld-up-course" d="${sector(high, deep)}"/>` +
    `<path class="ld-up-course" d="${sector(-deep, -high)}"/>` +
    `<line class="ld-up-across" x1="${cx - r - 8}" x2="${cx + r + 8}" y1="${cy}" y2="${cy}"/>` +
    word(cx, cy - r * 0.62, "Can’t ride here", " is-strong") +
    word(cx, cy + r * 0.62, "You lose ground") +
    both((side) => {
      const [x, y] = onto((side * (high + deep)) / 2, r * 0.62);
      return word(x, y + (high + 24 > deep ? -9 : 4), "Ride", " is-strong");
    }) +
    `<path class="ld-up-wind" d="M${cx} 8V${cy - r - 12}"/>` +
    `<path class="ld-up-head" d="M${cx - 6} ${cy - r - 14}h12L${cx} ${cy - r - 3}Z"/>` +
    `<text class="ld-pic-word is-strong" x="${cx + 12}" y="20">Wind</text>` +
    `<path class="ld-up-head" d="M${cx} ${cy - 12}C${cx + 5} ${cy - 4} ${cx + 5} ${cy + 8} ${cx} ${cy + 12}C${cx - 5} ${cy + 8} ${cx - 5} ${cy - 4} ${cx} ${cy - 12}Z"/>` +
    both((side) =>
      [high, deep]
        .map((a) => {
          const [x, y] = onto(side * a, r);
          return `<circle class="ld-dot" cx="${f1(x)}" cy="${f1(y)}" r="9.5"/>`;
        })
        .join(""),
    )
  );
}

/* ----------------------------------------------------------- the scene */

/** What a finger can hold. */
type Handle = "light" | "strong" | "up" | "down" | DirectionKey;

/**
 * Plays the card. `onStep` is told which screen it is on, from 0, and `onRide`
 * the angles that the map shows.
 */
export function rate(
  card: HTMLElement,
  play: typeof scenePlayer,
  onStep: (step: number) => void,
  onRide: (angles: { up: number; down: number }) => void,
) {
  const $ = (name: string) =>
    card.querySelector<HTMLElement>(`[data-scene="rate-${name}"]`)!;
  const track = $("track");
  const knob = $("knob");
  const top = $("strong");
  const strip = $("band");
  const [web, angle] = [$("web"), $("angle")].map((el) => ({
    pic: el.querySelector("svg")!,
    drawing: el.querySelector("g")!,
    finger: el.querySelector<SVGElement>(".ld-touch")!,
  }));
  const fingers = [$("finger"), web.finger, angle.finger];
  const at = (kn: number) => `${(kn / TRACK) * 100}%`;

  $("ticks").innerHTML =
    [0, 10, 20, 30, 40]
      .map((kn) => `<span style="left:${at(kn)}">${kn}</span>`)
      .join("") + '<span style="left:97%">50 kn</span>';
  const list = (few: number, says: (spot: (typeof SPOTS)[number]) => string) =>
    SPOTS.slice(0, few)
      .map(
        (spot) =>
          `<div class="ld-spot"><div><b>${spot[0]}</b><small>${says(spot)}</small></div><span class="ld-kn">${spot[2]} kn</span><div class="ld-st">${STAR.repeat(5)}</div></div>`,
      )
      .join("");
  $("spots").innerHTML = list(SPOTS.length, (spot) => spot[1]);
  $("shores").innerHTML = list(FEW, (spot) => DIRECTION_NAME[spot[3]]);
  const lists = [$("spots"), $("shores")].map((el) => [
    ...el.querySelectorAll(".ld-st"),
  ]);

  let now = ours();
  let step = 0;
  let held: Handle = "light";

  function drawStrength(low: number, high: number) {
    knob.style.left = at(now.light);
    top.style.left = at(now.strong);
    fingers[0].style.left = at(held === "strong" ? now.strong : now.light);
    knob.dataset.kn = $("from").textContent = String(low);
    top.dataset.kn = $("to").textContent = String(high);
    // The band under the track: the stars that each knot is given, as runs.
    const runs: [number, number][] = [];
    for (let kn = low; kn < high; kn++) {
      const stars = starsAt(kn, low, high);
      if (!stars) continue;
      const last = runs[runs.length - 1];
      if (last && last[0] === stars) last[1] += 1;
      else runs.push([stars, 1]);
    }
    strip.style.left = at(low);
    strip.style.width = at(runs.reduce((sum, [, knots]) => sum + knots, 0));
    strip.innerHTML = runs
      .map(
        ([stars, knots]) =>
          `<span style="flex:${knots}" data-stars="${stars}">${knots > 1 ? stars : ""}</span>`,
      )
      .join("");
  }
  function draw() {
    const low = Math.round(now.light);
    const high = Math.round(now.strong);
    if (step === 0) drawStrength(low, high);
    web.drawing.innerHTML = webSvg(now.off);
    angle.drawing.innerHTML = angleSvg(now.up, now.down);
    $("up").textContent = `${Math.round(now.up)}°`;
    $("down").textContent = `${Math.round(now.down)}°`;
    const spoke = WEB_DIRS.find((d) => d.key === held);
    const put = (finger: Element, [x, y]: [number, number]) => {
      finger.setAttribute("cx", f1(x));
      finger.setAttribute("cy", f1(y));
    };
    if (spoke)
      put(web.finger, polar(spoke.at[0], webRadius(now.off[spoke.key])));
    if (held === "up") put(angle.finger, onto(90 - now.up, UP.r));
    if (held === "down") put(angle.finger, onto(90 + now.down, UP.r));
    for (const rows of lists)
      rows.forEach((row, i) => {
        const [, , kn, way] = SPOTS[i];
        const off = Math.round(now.off[way]);
        const stars = off >= NEVER ? 0 : starsAt(kn, low, high) - off;
        [...row.children].forEach((star, n) =>
          star.classList.toggle("is-lit", n < stars),
        );
      });
  }

  const read = (handle: Handle) =>
    handle === "light" ||
    handle === "strong" ||
    handle === "up" ||
    handle === "down"
      ? now[handle]
      : now.off[handle];
  /** Moves a handle, and keeps the two ends of the wind a sweet spot apart. */
  function set(handle: Handle, value: number) {
    held = handle;
    if (handle === "light") now.light = clamp(value, 4, now.strong - 12);
    else if (handle === "strong")
      now.strong = clamp(value, now.light + 12, TRACK - 5);
    else if (handle === "up" || handle === "down")
      now[handle] = clamp(value, 0, ANGLE_MAX);
    else if (handle !== "offshore") now.off[handle] = clamp(value, 0, NEVER);
    draw();
  }
  function show(next: number) {
    step = next;
    onStep(step);
    draw();
  }
  /** The map, for a rider part of the way from our angles to their own. */
  const map = (part: number) => {
    const from = ours();
    const mix = (a: number, b: number) => Math.round(a + (b - a) * part);
    onRide({ up: mix(from.up, now.up), down: mix(from.down, now.down) });
  };
  const lift = () => fingers.forEach((f) => f.classList.remove("is-on"));
  show(0);

  const player = play(card, {
    async play(pass, wait) {
      /** The finger comes down on a handle, drags it, and lifts. */
      const drag = async (handle: Handle, target: number) => {
        held = handle;
        draw();
        const start = read(handle);
        fingers[step].classList.add("is-on");
        await wait(350, pass);
        for (let t = 0; t <= 1; t += 1 / 36) {
          const eased = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
          set(handle, start + (target - start) * eased);
          await wait(30, pass);
        }
        set(handle, target);
        await wait(300, pass);
        lift();
      };
      for (;;) {
        await wait(1300, pass);
        await drag("light", 14);
        await wait(700, pass);
        await drag("strong", 30);
        await wait(1500, pass);
        show(1);
        await wait(1500, pass);
        await drag("onshore", 2);
        await wait(700, pass);
        await drag("crossOff", 3);
        await wait(1700, pass);
        show(2);
        await wait(1500, pass);
        await drag("up", 20);
        await wait(700, pass);
        await drag("down", 30);
        await wait(1700, pass);
        // The map as it was, and then with the angles just set.
        map(0);
        show(3);
        await wait(1700, pass);
        for (let part = 0; part < 1; part += 1 / 24) {
          map(part);
          await wait(40, pass);
        }
        map(1);
        await wait(3600, pass);
        now = ours();
        show(0);
      }
    },
    still: lift,
  });

  /* The visitor's own hand: the handle nearest to where they press. */
  const signal = new AbortController();
  /**
   * Lets the visitor drag on `el`. `pick` says which handle a press takes, if
   * any, and `value` what the pointer sets it to.
   */
  function hand<P>(
    el: Element,
    point: (event: PointerEvent) => P,
    pick: (p: P) => Handle | null,
    value: (p: P, handle: Handle) => number,
  ) {
    let taken: Handle | null = null;
    const down = (event: Event) => {
      const p = point(event as PointerEvent);
      taken = pick(p);
      if (!taken) return;
      player.stop();
      el.setPointerCapture((event as PointerEvent).pointerId);
      set(taken, value(p, taken));
    };
    const move = (event: Event) => {
      if (taken && el.hasPointerCapture((event as PointerEvent).pointerId))
        set(taken, value(point(event as PointerEvent), taken));
    };
    // A dot rests on a whole star, and an angle on a whole degree.
    const up = () => {
      if (taken) set(taken, Math.round(read(taken)));
      taken = null;
    };
    el.addEventListener("pointerdown", down, signal);
    el.addEventListener("pointermove", move, signal);
    el.addEventListener("pointerup", up, signal);
    el.addEventListener("pointercancel", up, signal);
  }
  hand(
    track,
    (event) => {
      const box = track.getBoundingClientRect();
      return ((event.clientX - box.left) / box.width) * TRACK;
    },
    (kn) =>
      Math.abs(kn - now.light) <= Math.abs(kn - now.strong)
        ? "light"
        : "strong",
    (kn) => kn,
  );
  const inside = (pic: SVGSVGElement) => (event: PointerEvent) =>
    new DOMPoint(event.clientX, event.clientY).matrixTransform(
      pic.getScreenCTM()!.inverse(),
    );
  /** The handle nearest to a press, within a fingertip of it. */
  const nearest = (
    p: DOMPoint,
    dots: readonly (readonly [Handle, [number, number]])[],
  ) =>
    dots
      .map(([handle, [x, y]]) => ({
        handle,
        away: Math.hypot(p.x - x, p.y - y),
      }))
      .filter(({ away }) => away < 26)
      .sort((a, b) => a.away - b.away)[0]?.handle ?? null;
  hand(
    web.pic,
    inside(web.pic),
    (p) =>
      nearest(
        p,
        SPOKES.filter(({ key }) => key !== "offshore").map(({ key, a }) => [
          key,
          polar(a, webRadius(now.off[key])),
        ]),
      ),
    (p) => offAt(p.x, p.y),
  );
  hand(
    angle.pic,
    inside(angle.pic),
    (p) =>
      nearest(
        p,
        [1, -1].flatMap((side) => [
          ["up", onto(side * (90 - now.up), UP.r)] as const,
          ["down", onto(side * (90 + now.down), UP.r)] as const,
        ]),
      ),
    (p, handle) => {
      const x = Math.abs(p.x - UP.cx);
      const off = (Math.atan2(x, UP.cy - p.y) * 180) / Math.PI;
      return handle === "up" ? 90 - off : off - 90;
    },
  );
  return {
    /** Opens a screen from its tab. */
    open(next: number) {
      player.stop();
      map(1);
      show(next);
    },
    end() {
      player.end();
      signal.abort();
    },
  };
}
