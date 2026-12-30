/**
 * The landing page's section on the community: the events, the activities and
 * the leaderboards. Their pictures are screenshots of the site's own pages
 * with made-up riders on them (scripts/landing/shots.mjs, `community`).
 *
 * Each is there only where its feature is switched on
 * (shared/web/features.ts), so the page never offers what a rider cannot open.
 */
import { FEATURES } from "../../shared/web/features";

/** Whether there is anything in the section to show. */
export const SHOWS_COMMUNITY = FEATURES.events || FEATURES.sessions;

const shot = (name: string) => `/landing/${name}.webp`;

/** A page of the site, and the same page on a phone for a narrow window. */
function Shot({
  name,
  alt,
  size: [width, height],
  small,
}: {
  name: string;
  alt: string;
  size: readonly [number, number];
  small: readonly [number, number];
}) {
  return (
    <picture>
      <source
        media="(max-width: 699px)"
        srcSet={shot(`${name}-sm`)}
        width={small[0]}
        height={small[1]}
      />
      <img
        src={shot(name)}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
      />
    </picture>
  );
}

function EventTile() {
  return (
    <article className="ld-tile is-event ld-rise">
      <div className="ld-tile-words">
        <h3>Schedule events</h3>
        <p>
          Put yours on the map, add a picture, and see how many riders are
          going.
        </p>
      </div>
      {/* The events slide out of their spot once it is scrolled to
          (landing/web/scenes.ts), and are out already for less motion. */}
      <img
        className="ld-tile-map"
        data-scene="events"
        src={shot("community-events")}
        alt="The Spot finder's map of Dublin Bay. Out of Dollymount slides a list: its wind, a group session and a beach clean."
        width="440"
        height="660"
        loading="lazy"
        decoding="async"
      />
    </article>
  );
}

/** The marks round the watch's bezel, and its screws, in degrees. */
const SCREWS = [30, 90, 150, 210, 270, 330];

/**
 * A round sports watch, drawn: no maker's own picture, name or logo. On it is
 * our watch app's screen during a ride, drawn from the app's code (garmin/).
 */
function Watch() {
  return (
    <svg
      className="ld-watch"
      viewBox="0 0 240 400"
      role="img"
      aria-label="A round sports watch, recording: 42 minutes, 14.2 knots, 12 jibes, a top speed of 19.6 knots and 8.4 kilometres."
    >
      <defs>
        <linearGradient id="ld-watch-strap" x2="1" y2="0">
          <stop className="is-dark" />
          <stop className="is-mid" offset="0.2" />
          <stop className="is-mid" offset="0.75" />
          <stop className="is-dark" offset="1" />
        </linearGradient>
        <linearGradient id="ld-watch-case" x2="1" y2="1">
          <stop className="is-lit" />
          <stop className="is-mid" offset="0.35" />
          <stop className="is-dark" offset="0.6" />
          <stop className="is-lit" offset="1" />
        </linearGradient>
        <linearGradient id="ld-watch-bezel" x2="0.4" y2="1">
          <stop className="is-mid" />
          <stop className="is-dark" offset="0.5" />
          <stop className="is-mid" offset="1" />
        </linearGradient>
      </defs>
      {[undefined, "rotate(180 120 200)"].map((turn) => (
        <g key={turn ?? "top"} transform={turn}>
          <path
            fill="url(#ld-watch-strap)"
            d="M62 122 74 14Q76 2 88 2h64q12 0 14 12l12 108z"
          />
          <path className="is-groove" d="M92 6 86 96M120 6v90M148 6l6 90" />
          <path
            fill="url(#ld-watch-case)"
            d="M48 134 62 92h30l6 24zM192 134 178 92h-30l-6 24z"
          />
        </g>
      ))}
      {[
        [8, 146],
        [2, 190],
        [8, 234],
        [218, 146],
        [218, 234],
      ].map(([x, y]) => (
        <rect
          key={`${x}-${y}`}
          fill="url(#ld-watch-case)"
          x={x}
          y={y}
          width="14"
          height="22"
          rx="5"
        />
      ))}
      <circle fill="url(#ld-watch-case)" cx="120" cy="200" r="108" />
      <circle fill="url(#ld-watch-bezel)" cx="120" cy="200" r="102" />
      <circle className="is-ticks" cx="120" cy="200" r="86" pathLength="120" />
      {SCREWS.map((turn) => (
        <g key={turn} transform={`rotate(${turn} 120 200)`}>
          <circle fill="url(#ld-watch-case)" cx="120" cy="104" r="4.5" />
          <path className="is-slot" d="M117 104h6" />
        </g>
      ))}
      <circle className="is-face" cx="120" cy="200" r="82" />
      <image
        href={shot("watch-ride")}
        x="42"
        y="122"
        width="156"
        height="156"
      />
      <path
        className="is-glass"
        d="M54 158A78 78 0 0 1 150 128Q92 150 62 252A78 78 0 0 1 54 158Z"
      />
    </svg>
  );
}

function ActivityTile() {
  return (
    <article className="ld-tile is-activity ld-rise">
      <div className="ld-tile-words">
        <h3>Track your activities</h3>
        <p>
          Record on your Garmin and open the file here, to see where you went,
          how fast, and every jibe.
        </p>
      </div>
      <div className="ld-tile-page">
        <Watch />
        <Shot
          name="community-activity"
          alt="A rider's activity near Burrow Beach: the route on the chart in the colours of its speeds, and under it the distance, the time, the top speed and the jibes."
          size={[556, 522]}
          small={[358, 580]}
        />
      </div>
    </article>
  );
}

function LeaderboardTile() {
  return (
    <article className="ld-tile is-board ld-rise">
      <div className="ld-tile-words">
        <h3>Climb the global leaderboards</h3>
        <p>Compare your speed, distance and jibes with other riders.</p>
      </div>
      <div className="ld-tile-page">
        <Shot
          name="community-leaderboards"
          alt="The leaderboards: who is fastest, who went furthest and who has the most jibes, and the first three for top speed on a podium."
          size={[1032, 524]}
          small={[358, 1005]}
        />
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
            ? "Meet other riders, share your pictures and see how you compare."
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
