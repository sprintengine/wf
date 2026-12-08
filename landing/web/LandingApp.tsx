/**
 * The landing page: what a first-time visitor is shown at `/`
 * (landing/web/visitor.ts says who that is, and src/main.tsx lazy-loads this
 * for them, so nobody else pays for it). `/?welcome` shows it to anybody.
 *
 * It shows the site off in sections, each on its own ground
 * (landing/web/landing.css), and its pictures move (landing/web/scenes.ts):
 *
 *   1. A phone that plays through the site's screens. On each one a card
 *      points at something and a line draws round it.
 *   2. A laptop with the Spot finder on it. The list scrolls and the day
 *      changes.
 *   3. The stars, rated again as a finger drags the lightest wind that the
 *      rider likes.
 *   4. The tide map, at high water and at low water.
 *   5. The models, as objects that float.
 *   6. The AI page's own stage (ai/web/AiApp.tsx), loaded when it is near.
 *
 * The pictures are screenshots of the real site, in public/landing. They are
 * retaken with scripts/landing/shots.mjs.
 */
import {
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  AI_HREF,
  FINDER_HREF,
  SETTINGS_HREF,
  STARS_HREF,
} from "../../force5/src/siteNav";
import "./landing.css";
import { startScenes } from "./scenes";
import { markVisited } from "./visitor";

// The AI page's stage is its own bundle, with a canvas in it. It is asked
// for when the reader has scrolled near it.
const AiStage = lazy(() =>
  import("../../ai/web/AiApp").then((module) => ({ default: module.AiStage })),
);

const shot = (name: string) => `/landing/${name}.webp`;
/** A wide picture and its copy at half the width, for the browser to pick from. */
const wide = (name: string, full: number, sizes: string) => ({
  src: shot(name),
  srcSet: `${shot(`${name}-sm`)} ${full / 2}w, ${shot(name)} ${full}w`,
  sizes,
});
const LAPTOP = "(min-width: 1100px) 930px, 85vw";
const TIDE = "(min-width: 1200px) 1090px, 92vw";

/** The models that the site reads, each with where its object floats. */
const MODELS: readonly {
  name: string;
  wave?: boolean;
  /** Its place in the field, in percent, on a wide page and on a tall one. */
  wide: [number, number];
  tall: [number, number];
  /** How it is turned, in degrees about X and Y. */
  turn: [number, number];
}[] = [
  { name: "ECMWF", wide: [16, 26], tall: [30, 8], turn: [14, -22] },
  { name: "HARMONIE", wide: [47, 20], tall: [62, 21], turn: [-10, 16] },
  { name: "ICON-EU", wide: [80, 28], tall: [32, 34], turn: [12, 24] },
  { name: "GFS", wide: [30, 66], tall: [74, 46], turn: [-14, -18] },
  {
    name: "MI SWAN",
    wave: true,
    wide: [9, 78],
    tall: [28, 58],
    turn: [10, 20],
  },
  {
    name: "Met Office Wave",
    wave: true,
    wide: [56, 62],
    tall: [56, 70],
    turn: [-12, 14],
  },
  {
    name: "IBI Wave",
    wave: true,
    wide: [88, 70],
    tall: [26, 82],
    turn: [14, -20],
  },
  {
    name: "ECMWF Wave",
    wave: true,
    wide: [70, 90],
    tall: [66, 93],
    turn: [-8, -16],
  },
  {
    name: "GFS-Wave",
    wave: true,
    wide: [36, 92],
    tall: [74, 34],
    turn: [10, 18],
  },
];
/** How many copies of a name make one object. The last one drawn is its face. */
const DEPTH = 10;

function Model({
  model,
  index,
  tall,
}: {
  model: (typeof MODELS)[number];
  index: number;
  tall: boolean;
}) {
  const [x, y] = tall ? model.tall : model.wide;
  const place = {
    "--x": x,
    "--y": y,
    "--rx": model.turn[0],
    "--ry": model.turn[1],
    "--d": `${3.4 + (index % 4) * 0.7}s`,
    "--w": `${index * -0.9}s`,
  } as CSSProperties;
  return (
    <li className={model.wave ? "ld-tk is-wave" : "ld-tk"} style={place}>
      <i className="ld-tk-shadow" aria-hidden="true" />
      <span className="ld-tk-float">
        <span className="ld-tk-body">
          {Array.from({ length: DEPTH }, (_, i) => {
            const k = DEPTH - 1 - i;
            return (
              <span
                key={k}
                className={k ? "ld-tk-l" : "ld-tk-l is-face"}
                style={{ "--k": k } as CSSProperties}
                aria-hidden={k ? "true" : undefined}
              >
                {model.name}
              </span>
            );
          })}
        </span>
      </span>
    </li>
  );
}

/** The phone, with the browser open on wingfoil.ie. The tour fills its page. */
function Phone() {
  return (
    <div
      className="ld-phone"
      data-scene="phone"
      role="img"
      aria-label="A phone showing wingfoil.ie: the wind chart of Ireland, the Spot finder, a spot's forecast and the models side by side."
    >
      <span className="ld-key l1" />
      <span className="ld-key l2" />
      <span className="ld-key l3" />
      <span className="ld-key r1" />
      <div className="ld-screen">
        <div className="ld-screen-in" data-scene="screen">
          <div className="ld-glass">
            <div className="ld-status">
              <span>9:41</span>
              <svg viewBox="0 0 68 13" fill="currentColor" aria-hidden="true">
                <rect x="0" y="8" width="3" height="5" rx="1" />
                <rect x="5" y="5.5" width="3" height="7.5" rx="1" />
                <rect x="10" y="3" width="3" height="10" rx="1" />
                <rect x="15" y="0" width="3" height="13" rx="1" />
                <path d="M32 3.2a9 9 0 0 1 6.4 2.6l1.1-1.2a10.7 10.7 0 0 0-15 0l1.1 1.2A9 9 0 0 1 32 3.2Zm0 3.7c1.5 0 2.9.6 3.9 1.6l1.1-1.2a7.2 7.2 0 0 0-10 0l1.1 1.2c1-1 2.4-1.6 3.9-1.6Zm0 3.6c.6 0 1.1.2 1.5.6L32 12.900l-1.5-1.800c.4-.4.9-.6 1.5-.6Z" />
                <rect
                  x="45"
                  y="0.5"
                  width="20"
                  height="12"
                  rx="3.5"
                  fill="none"
                  stroke="currentColor"
                  opacity="0.5"
                />
                <rect x="46.5" y="2" width="17" height="9" rx="2" />
                <rect
                  x="66"
                  y="4.5"
                  width="1.5"
                  height="4"
                  rx="0.7"
                  opacity="0.5"
                />
              </svg>
            </div>
            <div className="ld-island" />
            <div className="ld-shots" data-scene="shots">
              <img
                className="is-on"
                src={shot("phone-chart")}
                alt=""
                width="390"
                height="694"
                fetchPriority="high"
              />
            </div>
            <div className="ld-safari">
              <i>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M15 5l-7 7 7 7" />
                </svg>
              </i>
              <span>wingfoil.ie</span>
              <i>
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <circle cx="5" cy="12" r="1.8" />
                  <circle cx="12" cy="12" r="1.8" />
                  <circle cx="19" cy="12" r="1.8" />
                </svg>
              </i>
            </div>
            <div className="ld-home" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LandingApp() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => (root.current ? startScenes(root.current) : undefined), []);

  // The models are placed for a wide field or a tall one.
  const [tall, setTall] = useState(
    () => window.matchMedia("(max-width: 759px)").matches,
  );
  useEffect(() => {
    const query = window.matchMedia("(max-width: 759px)");
    const change = () => setTall(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);

  // The AI page's stage, once the reader is within a screen or so of it.
  const ai = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!ai.current) return;
    const watch = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          watch.disconnect();
        }
      },
      { rootMargin: "900px 0px" },
    );
    watch.observe(ai.current);
    return () => watch.disconnect();
  }, []);

  // Opening the forecast makes this a device that has used the site, so the
  // root is the Spot finder from then on.
  const open = { href: FINDER_HREF, onClick: () => markVisited() };

  return (
    <div className="ld" ref={root}>
      <main>
        <div className="ld-top ld-ground ld-pink">
          <header className="ld-nav">
            <a
              className="ld-mark"
              {...open}
              aria-label="wingfoil.ie, the Spot finder"
            >
              wingfoil<i>.ie</i>
            </a>
            <nav aria-label="This page">
              <a href="#stars">Your stars</a>
              <a href="#tides">Tides</a>
              <a href="#ai">Use with AI</a>
              <a className="ld-btn is-small" {...open}>
                Open the forecast
              </a>
            </nav>
          </header>
          <div className="ld-hero">
            <div>
              <h1>
                The wing foil forecast for Ireland. <em>Every model, free.</em>
              </h1>
              <p>
                Hourly wind, waves and tide for about 150 spots. Each hour is
                rated in stars for the way that you ride.
              </p>
              <div className="ld-actions">
                <a className="ld-btn" {...open}>
                  Open the forecast
                </a>
                <span className="ld-free">
                  It’s free, and there is no account.
                </span>
              </div>
            </div>
            <Phone />
          </div>
        </div>

        <section className="ld-ground ld-paper ld-pad" id="finder">
          <div className="ld-wrap">
            <h2 className="ld-rise">
              Find the best spots <em>nearest to you.</em>
            </h2>
            <p className="ld-lede ld-rise">
              The Spot finder lists the spots near you with the best one first,
              for any day of the next two weeks.
            </p>
            <div
              className="ld-mac ld-rise"
              data-scene="mac"
              role="img"
              aria-label="A laptop showing the Spot finder: a list of spots beside a map of Ireland, each spot with its wind, waves, weather and stars through the day."
            >
              <div className="ld-mac-lid">
                <div className="ld-mac-screen">
                  <i className="ld-mac-notch" />
                  <img
                    {...wide("laptop-day-1", 2160, LAPTOP)}
                    alt=""
                    width="1440"
                    height="900"
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="ld-mac-list">
                    <img
                      src={shot("laptop-list")}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      data-scene="mac-list"
                    />
                  </div>
                  <img
                    className="ld-mac-day"
                    {...wide("laptop-day-2", 2160, LAPTOP)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                  <img
                    className="ld-mac-day"
                    {...wide("laptop-day-3", 2160, LAPTOP)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                  <i className="ld-tap" data-scene="mac-tap" />
                </div>
              </div>
              <div className="ld-mac-base" />
            </div>
          </div>
        </section>

        <section className="ld-ground ld-night ld-pad" id="stars">
          <div className="ld-wrap ld-split">
            <div>
              <h2 className="ld-rise">
                Configure your <em>preferred conditions.</em>
              </h2>
              <p className="ld-lede ld-rise">
                The star ratings are calculated from your own preferences, so
                you get your own star ratings. Tell us the wind that you like,
                and every hour at every spot is rated for you.
              </p>
              <div className="ld-actions ld-rise">
                <a
                  className="ld-btn is-line"
                  href={SETTINGS_HREF}
                  onClick={() => markVisited()}
                >
                  Configure
                </a>
              </div>
            </div>
            <div
              className="ld-rate ld-rise"
              data-scene="rate"
              role="img"
              aria-label="The wind strength setting. As the lightest wind that the rider likes is dragged from 11 knots to 17, the stars on five spots change."
            >
              <p className="ld-who">
                Saturday at 14:00{" "}
                <span>
                  for a rider who likes <b data-scene="rate-from">11</b> knots
                  and more
                </span>
              </p>
              <div className="ld-track" data-scene="rate-track">
                <div className="ld-bar">
                  <div className="ld-hatch" data-scene="rate-hatch" />
                </div>
                <div className="ld-band" data-scene="rate-band" />
                <div className="ld-ticks" data-scene="rate-ticks" />
                <div className="ld-knob" data-scene="rate-knob" />
                <div className="ld-knob is-strong" data-scene="rate-strong" />
                <i className="ld-finger" data-scene="rate-finger" />
              </div>
              <div className="ld-spots" data-scene="rate-spots" />
            </div>
          </div>
        </section>

        <section className="ld-ground ld-sea ld-pad" id="tides">
          <div className="ld-wrap">
            <h2 className="ld-rise">
              See how deep the water is, <em>at every hour of the tide.</em>
            </h2>
            <p className="ld-lede ld-rise">
              A foil needs water under it. We chart the depth round the whole
              coast of Ireland, hour by hour. The bright blue is deep enough to
              foil in, and the sand is ground that has dried out.
            </p>
            <div
              className="ld-tide ld-rise"
              data-scene="tide"
              role="img"
              aria-label="The tide map of Dublin Bay. At high water the shallows are blue. At low water the same ground is drawn as dry sand."
            >
              <img
                {...wide("tide-high", 1684, TIDE)}
                alt=""
                loading="lazy"
                decoding="async"
              />
              <img
                {...wide("tide-low", 1684, TIDE)}
                alt=""
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>
        </section>

        <section className="ld-ground ld-paper ld-pad" id="models">
          <div className="ld-wrap">
            <h2 className="ld-rise">
              Every model. <em>No paywall.</em>
            </h2>
            <p className="ld-lede ld-rise">
              The finest forecast models usually sit behind a subscription. Here
              they are all open, side by side, on every spot.
            </p>
          </div>
          <ul className="ld-field" data-scene="field" aria-label="The models">
            {MODELS.map((model, index) => (
              <Model key={model.name} model={model} index={index} tall={tall} />
            ))}
          </ul>
        </section>

        <div className="ld-ai" id="ai" ref={ai}>
          {near && (
            <Suspense fallback={null}>
              <AiStage section />
            </Suspense>
          )}
        </div>

        <div className="ld-end ld-ground ld-pink">
          <div className="ld-wrap">
            <h2 className="ld-rise">
              All of it is <em>free.</em>
            </h2>
            <p className="ld-lede ld-rise">
              There is no account, no trial and no premium tier.
            </p>
            <div className="ld-actions ld-rise">
              <a className="ld-btn" {...open}>
                Open the forecast
              </a>
            </div>
            <footer className="ld-foot">
              <a
                className="ld-mark"
                {...open}
                aria-label="wingfoil.ie, the Spot finder"
              >
                wingfoil<i>.ie</i>
              </a>
              <nav aria-label="More about the site">
                <a href={STARS_HREF}>How the stars work</a>
                <a href={AI_HREF}>Use with AI</a>
              </nav>
            </footer>
          </div>
        </div>
      </main>
    </div>
  );
}
