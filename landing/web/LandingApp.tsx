/**
 * The landing page: what a first-time visitor is shown at `/`
 * (landing/web/visitor.ts says who that is, and src/main.tsx lazy-loads this
 * for them, so nobody else pays for it). `/?welcome` shows it to anybody.
 *
 * It shows the site off in sections, each on its own ground
 * (landing/web/landing.css), and its pictures move (landing/web/scenes.ts):
 *
 *   1. A phone with the site running on it, used round Donabate
 *      (landing/web/live.ts).
 *   2. Force 5: a laptop on Kilcrea's page, where a finger drags along the
 *      hours and the webcam follows (landing/web/Simulator.tsx).
 *   3. The tide going out of Malahide estuary and coming in, on the tide map.
 *   4. The rider's settings, set by a finger one after the other: the wind
 *      they like, the wind directions, and the angle that they can ride at
 *      (landing/web/Rating.tsx).
 *   5. The community: events, activities and the leaderboards, those that are
 *      switched on (landing/web/Community.tsx).
 *   6. The AI page's own stage (ai/web/AiApp.tsx), loaded when it is near.
 *
 * The pictures are screenshots of the real site, in public/landing. They are
 * retaken with scripts/landing/shots.mjs.
 */
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  AI_HREF,
  FINDER_HREF,
  SETTINGS_HREF,
  STARS_HREF,
} from "../../force5/src/siteNav";
import { Force5, WingfoilerMark } from "../../ui";
import { AskBot } from "./AskBot";
import { Community, SHOWS_COMMUNITY } from "./Community";
import "./landing.css";
import { Rating } from "./Rating";
import { Simulator } from "./Simulator";
import { startScenes } from "./scenes";
import { markVisited } from "./visitor";
import { BRAND } from "../../site/shared/brand";

// The AI page's stage is its own bundle, with a canvas in it. It is asked
// for when the reader has scrolled near it.
const AiStage = lazy(() =>
  import("../../ai/web/AiApp").then((module) => ({ default: module.AiStage })),
);

const shot = (name: string) => `/landing/${name}.webp`;

/** The wordmark, as large as the page's own text sets it. */
const Mark = () =>
  BRAND.id === "uk" ? (
    <WingfoilerMark accent="ld-mark-end" />
  ) : (
    <>
      {BRAND.mark[0]}
      <i>{BRAND.mark[1]}</i>
    </>
  );

/** The phone, with the site running on it (landing/web/live.ts). */
function Phone() {
  return (
    <div
      className="ld-phone"
      data-scene="phone"
      role="img"
      aria-label={`A rider using ${BRAND.name} on a phone: the map round Donabate, the list of spots, and then Donabate's forecast and webcam.`}
    >
      <span className="ld-key l1" />
      <span className="ld-key l2" />
      <span className="ld-key l3" />
      <span className="ld-key r1" />
      <span className="ld-key r2" />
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
            <div className="ld-shots" data-screen>
              <img
                className="is-on"
                src={shot("phone-map")}
                data-still="map"
                alt=""
                width="402"
                height="815"
                fetchPriority="high"
              />
              <img
                src={shot("phone-list")}
                data-still="list"
                alt=""
                width="402"
                height="815"
                decoding="async"
              />
              <img
                src={shot("phone-spot")}
                data-still="spot"
                alt=""
                width="402"
                height="1400"
                decoding="async"
              />
              <i className="ld-tap" />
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
              aria-label={`${BRAND.name}, the Spot finder`}
            >
              <Mark />
            </a>
            <nav aria-label="This page">
              <a href="#force-5">
                <Force5 />
              </a>
              <a href="#tides">Tides</a>
              <a href="#stars">Your conditions</a>
              {SHOWS_COMMUNITY && <a href="#community">Community</a>}
              <a href="#ai">Use with AI</a>
              <a className="ld-btn is-small" {...open}>
                Open the forecast
              </a>
            </nav>
          </header>
          <div className="ld-hero">
            <div>
              <h1>
                The{" "}
                <span>
                  community<span>-</span>driven
                </span>{" "}
                wing foiling platform. <em>Now launching in {BRAND.place}.</em>
              </h1>
              <p>
                Free wind and wave forecasts, tailored specifically for wing
                foiling and customisable to you.
              </p>
              <div className="ld-actions">
                <a className="ld-btn" {...open}>
                  Open the forecast
                </a>
                <AskBot />
              </div>
            </div>
            <Phone />
          </div>
        </div>

        <Simulator />

        <section className="ld-ground ld-sea ld-pad" id="tides">
          <div className="ld-wrap">
            <h2 className="ld-rise">
              Intertidal seabed, <em>modelled on 10 years of data.</em>
            </h2>
            <p className="ld-lede ld-rise">
              We mapped the intertidal zone around the whole coast of Ireland
              from satellite imagery. The deeper seabed comes from the INFOMAR
              and EMODnet surveys.
            </p>
            <div
              className="ld-tide ld-rise"
              data-scene="tide"
              role="img"
              aria-label="The tide map of Malahide estuary. The tide goes out until most of the estuary is dry sand, and comes back in until it is blue."
            >
              <img
                src={shot("tide")}
                alt=""
                width="1600"
                height="900"
                loading="lazy"
                decoding="async"
              />
              <video muted loop playsInline preload="none" tabIndex={-1} />
              <span className="ld-tide-place">Malahide estuary</span>
              <span className="ld-tide-level" data-scene="tide-level">
                High tide
              </span>
              <div className="ld-tide-hours">
                <span data-scene="tide-hour">06:00</span>
              </div>
            </div>
            <p className="ld-sources">
              Contains modified Copernicus Sentinel data 2017–2026.
            </p>
          </div>
        </section>

        <section className="ld-ground ld-night ld-pad" id="stars">
          <div className="ld-wrap ld-split">
            <div>
              <h2 className="ld-rise">
                Personalise <em>your ideal conditions.</em>
              </h2>
              <p className="ld-lede ld-rise">
                Set the wind you like and we’ll do the rest. We’ll rate every
                spot on its forecast and your settings.
              </p>
              <div className="ld-actions ld-rise">
                <a
                  className="ld-btn is-line"
                  href={SETTINGS_HREF}
                  onClick={() => markVisited()}
                >
                  Personalise
                </a>
              </div>
            </div>
            <Rating />
          </div>
        </section>

        {SHOWS_COMMUNITY && <Community />}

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
              Your number one spot <em>for wing foiling in {BRAND.place}.</em>
            </h2>
            <div className="ld-actions ld-rise">
              <a className="ld-btn" {...open}>
                Open the forecast
              </a>
            </div>
            <footer className="ld-foot">
              <a
                className="ld-mark"
                {...open}
                aria-label={`${BRAND.name}, the Spot finder`}
              >
                <Mark />
              </a>
              <nav aria-label="More about the site">
                <a href={STARS_HREF}>Our model, explained</a>
                <a href={AI_HREF}>Use with AI</a>
              </nav>
            </footer>
          </div>
        </div>
      </main>
    </div>
  );
}
