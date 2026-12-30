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
        data-moving={shot("community-events-open")}
        src={shot("community-events")}
        alt="The Spot finder's map of Dublin Bay. Out of Dollymount slides a list: its wind, a rider's activity, a group session, a beach clean and a lesson."
        width="440"
        height="660"
        loading="lazy"
        decoding="async"
      />
    </article>
  );
}

function ActivityTile() {
  return (
    <article className="ld-tile is-activity ld-rise">
      <div className="ld-tile-words">
        <h3>Track your activities</h3>
        <p>See where you went, how fast, and every jibe.</p>
      </div>
      <div className="ld-tile-page">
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
