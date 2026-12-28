/**
 * Up to three spots with the most stars today, on a page that is missing: each
 * its picture from above, its name, its stars and the hours that have them,
 * and the way to its page. Nothing at all while they load, when they cannot
 * be had, and on a day with no stars.
 */
import { useEffect, useState } from "react";
import { loadPrefs } from "../../force5/src/prefs";
import { shoreFacing } from "../../force5/src/shoreFacing";
import { spotHref } from "../../force5/src/siteNav";
import { StarGlyphs } from "../../ui/StarGlyphs";
import { RING, tv } from "../../ui/tv";
import { bestToday, type BestSpot } from "./bestSpot";
import { SpotPicture } from "./SpotPicture";

export const bestTodayStyles = tv({
  slots: {
    base: "grid gap-3",
    label: "m-0 font-body text-prose font-medium text-ink-muted",
    list: "m-0 grid list-none gap-3 p-0 wide:grid-cols-3",
    spot: [
      "group flex min-w-0 items-center gap-3.5 rounded-surface bg-sunken p-3 font-body text-ink no-underline",
      RING,
    ],
    picture: "size-16 shrink-0 rounded-control",
    text: "grid min-w-0 gap-1.5",
    name: "text-prose leading-tight wrap-break-word font-semibold decoration-1 underline-offset-3 group-hover:underline",
    when: "flex flex-wrap items-center gap-x-2 gap-y-1 text-body text-ink-2 tabular-nums",
  },
});

const clock = new Intl.DateTimeFormat("en-IE", {
  timeZone: "Europe/Dublin",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function BestTodayList({ best }: { best: readonly BestSpot[] }) {
  const styles = bestTodayStyles();
  const { rider, units } = loadPrefs();
  if (!best.length) return null;
  return (
    <section className={styles.base()} aria-labelledby="best-today">
      <h2 className={styles.label()} id="best-today">
        The most stars today
      </h2>
      <ul className={styles.list()}>
        {best.map(({ spot, stars, from, to, hour }) => (
          <li key={spot.id}>
            <a className={styles.spot()} href={spotHref(spot.id)}>
              <SpotPicture
                spot={{ ...spot, facing: shoreFacing(spot.id) }}
                hour={hour}
                rider={rider}
                units={units}
                className={styles.picture()}
              />
              <span className={styles.text()}>
                <span className={styles.name()}>{spot.name}</span>
                <span className={styles.when()}>
                  <StarGlyphs stars={stars} potential={stars} size={14} />
                  {clock.format(from)}–{clock.format(to)}
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function BestToday() {
  const [best, setBest] = useState<readonly BestSpot[]>([]);
  useEffect(() => {
    let current = true;
    bestToday(loadPrefs().rider, Date.now()).then(
      (found) => {
        if (current) setBest(found);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, []);
  return <BestTodayList best={best} />;
}
