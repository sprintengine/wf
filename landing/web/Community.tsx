/**
 * The landing page's section on the community: the events, the activities and
 * the leaderboards, each drawn as the site shows it. The riders and their
 * figures are made up.
 *
 * Each picture is there only where its feature is switched on
 * (shared/web/features.ts), so the page never offers what a rider cannot open.
 * They are drawn here and not with the site's kit, which this page does
 * without, so that a first visit downloads less.
 *
 * They move once, as they are scrolled to (landing/web/landing.css).
 */
import { FEATURES } from "../../shared/web/features";

/** Whether there is anything in the section to show. */
export const SHOWS_COMMUNITY = FEATURES.events || FEATURES.sessions;

/** The picture on the event: the sun going down over the sea. */
function Sunset() {
  return (
    <svg
      className="ld-sunset"
      viewBox="0 0 480 360"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ld-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="ld-sky-high" />
          <stop offset="0.62" className="ld-sky-mid" />
          <stop offset="1" className="ld-sky-low" />
        </linearGradient>
        <linearGradient id="ld-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="ld-water-far" />
          <stop offset="1" className="ld-water-near" />
        </linearGradient>
      </defs>
      <rect width="480" height="240" fill="url(#ld-sky)" />
      <circle className="ld-sun" cx="262" cy="188" r="74" />
      <path
        className="ld-headland"
        d="M0 240v-34c30-2 50-20 82-22 36-2 54 18 88 26 26 6 44 18 66 30Z"
      />
      <rect y="239" width="480" height="121" fill="url(#ld-water)" />
      <path
        className="ld-glint"
        d="M200 254h124M222 270h82M206 286h100M236 302h64M218 318h74M244 334h42"
      />
      <path
        className="ld-ripple"
        d="M36 262h52M392 272h48M70 306h64M352 318h56"
      />
    </svg>
  );
}

function EventTile() {
  return (
    <article className="ld-tile is-event ld-rise">
      <div className="ld-tile-words">
        <h3>Schedule events</h3>
        <p>Add a time, a spot and a picture. Other riders say they’re going.</p>
      </div>
      <div
        className="ld-event"
        role="img"
        aria-label="An event on wingfoil.ie: a sunset session at Dollymount on Saturday from 18:00 to 20:00, with a picture, the wind, and 14 riders going."
      >
        <Sunset />
        <div className="ld-event-card">
          <span className="ld-quiet">Group session, Sat 18:00 to 20:00</span>
          <b>Sunset session</b>
          <span className="ld-quiet">Dollymount, SW 17 knots</span>
          <div className="ld-event-foot">
            <span className="ld-go">
              <span>I’m going</span>
              <span className="ld-went">
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3 8.5l3.200 3.200L13 5" />
                </svg>
                I’m going
              </span>
            </span>
            <span className="ld-count">
              <span>13 going</span>
              <span>14 going</span>
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

const FIGURES = [
  ["Distance", "26.2", "km"],
  ["Top speed", "21.7", "kn"],
  ["Jibes", "15", ""],
] as const;

function ActivityTile() {
  return (
    <article className="ld-tile is-activity ld-rise">
      <div className="ld-tile-words">
        <h3>Track your activities</h3>
        <p>See how fast and how far you went.</p>
      </div>
      <div
        className="ld-activity"
        role="img"
        aria-label="A rider's activity: its line on the water, 26.2 kilometres, a top speed of 21.7 knots and 15 jibes."
      >
        <svg
          viewBox="0 0 400 220"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <path
            className="ld-shoal"
            d="M0 0h92c-6 34-34 44-38 78-4 36 20 50 8 86-6 22-26 32-32 56H0Z"
          />
          <path
            className="ld-land"
            d="M0 0h44c-2 30-22 44-24 76-2 34 14 52 6 84-6 24-18 36-20 60H0Z"
          />
          <path
            className="ld-contour"
            d="M150-4c-10 44-44 60-42 98 2 40 26 56 16 130M262-4c-18 30-10 44 14 60 34 24 124 14 128 40M210 224c14-34 50-30 92-34 40-4 60-14 102-10"
          />
          <path
            className="ld-line is-case"
            pathLength="1"
            d="M128 34C196 26 268 44 346 38c18-1 20 16 4 20-72 18-150 8-222 28-16 5-14 20 2 21 76 5 146-10 220 0 17 2 17 18 1 21-74 14-144 4-214 24-16 5-13 20 3 20 66 2 122-8 184-4"
          />
          <path
            className="ld-line"
            pathLength="1"
            d="M128 34C196 26 268 44 346 38c18-1 20 16 4 20-72 18-150 8-222 28-16 5-14 20 2 21 76 5 146-10 220 0 17 2 17 18 1 21-74 14-144 4-214 24-16 5-13 20 3 20 66 2 122-8 184-4"
          />
        </svg>
        <dl>
          {FIGURES.map(([name, value, unit]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                {value}
                {unit && <small> {unit}</small>}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </article>
  );
}

/** The leaderboard's cup, as spot/web/riders/Trophy.tsx draws it. */
function Cup({ place }: { place: number }) {
  return (
    <svg className="ld-cup" viewBox="0 0 48 48" aria-hidden="true">
      <path
        d="M12 10H5.5c0 8 3 12.5 9 13.5M36 10h6.5c0 8-3 12.5-9 13.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M11 5h26v11.5C37 25 31.5 30 24 30S11 25 11 16.5ZM21.5 29h5v7h-5ZM14 38.5a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3V43H14Z"
        fill="currentColor"
      />
      <text x="24" y="21.5" textAnchor="middle">
        {place}
      </text>
    </svg>
  );
}

/** In the order they stand: second, first, third. */
const PODIUM = [
  [2, "Saoirse", "27.6"],
  [1, "Tadhg", "28.4"],
  [3, "Niamh", "26.2"],
] as const;

function LeaderboardTile() {
  return (
    <article className="ld-tile is-board ld-rise">
      <div className="ld-tile-words">
        <h3>Climb the global leaderboards</h3>
        <p>Compare your speed, distance and jibes with other riders.</p>
      </div>
      <div
        className="ld-podium"
        role="img"
        aria-label="The top speed leaderboard: Tadhg is first with 28.4 knots, Saoirse second with 27.6 and Niamh third with 26.2."
      >
        {PODIUM.map(([place, name, knots]) => (
          <div key={name} className={`ld-place is-${place}`}>
            <span className="ld-face">{name[0]}</span>
            <b>{name}</b>
            <span className="ld-speed">
              {knots}
              <small> kn</small>
            </span>
            <span className="ld-step">
              <Cup place={place} />
            </span>
          </div>
        ))}
      </div>
    </article>
  );
}

export function Community() {
  return (
    <section className="ld-ground ld-paper ld-pad" id="community">
      <div className="ld-wrap">
        <h2 className="ld-rise">
          By the community, <em>for the community.</em>
        </h2>
        <p className="ld-lede ld-rise">
          {FEATURES.events
            ? "Meet other riders, share your pictures and see how you compare. It’s all free."
            : "Keep your activities and see how you compare with other riders. It’s all free."}
        </p>
        <div className="ld-tiles">
          {FEATURES.events && <EventTile />}
          {FEATURES.sessions && <ActivityTile />}
          {FEATURES.sessions && <LeaderboardTile />}
        </div>
      </div>
    </section>
  );
}
