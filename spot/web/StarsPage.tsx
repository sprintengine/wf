/**
 * "Our model, explained", at /stars: the whole rating in pictures of small
 * squares, each in the colour of the stars it gets. Every wind with every gust
 * and each way of wind (stars/WindStars.tsx), every wave (stars/WaveStars.tsx),
 * the marks a rating is made of, and the forecasts that Force 5 uses
 * (stars/Detail.tsx).
 *
 * The squares are rated by the site's own arithmetic (force5/src/stars.ts and
 * waveStars.ts), read here rather than restated, for the rider the page is set
 * to. They are data and not scenes, with a line or so of words for each (the
 * owner's rulings of 2026-12-31).
 */
import { useEffect, useState } from "react";
import {
  DEFAULT_MODEL,
  chosenModel,
  leadText,
  starsFromAt,
} from "../../force5/src/lead";
import { loadPrefs } from "../../force5/src/prefs";
import {
  CHART_HREF,
  SETTINGS_HREF,
  mapSpotHref,
} from "../../force5/src/siteNav";
import type { Rider } from "../../force5/src/stars";
import { onPrefsChange } from "../../shared/web/riderSync";
import { useExactTitle } from "../../shared/web/usePageTitle";
import { STARS_TITLE } from "../../site/shared/pageTitle";
import { Button, Force5, Heading, NoticeMark, StarGlyphs } from "../../ui";
import { MONO_LABEL, tv } from "../../ui/tv";
import { SpotFrame } from "./Frame";
import { Detail } from "./stars/Detail";
import { WaveChanges, WaveStars } from "./stars/WaveStars";
import { DirectionStars, WindStars } from "./stars/WindStars";

const styles = tv({
  slots: {
    main: "mx-auto flex w-full max-w-form flex-col gap-10 pt-7 pb-14 max-sm:pt-5",
    section: "flex flex-col gap-3",
    p: "m-0 max-w-measure font-body text-prose text-pretty text-ink-2",
    marks: "m-0 grid list-none gap-2 p-0 wide:grid-cols-3",
    mark: "grid content-start gap-2.5 rounded-surface bg-sunken on-card p-4 font-body text-body text-ink-2",
    sign: "flex min-h-6 items-center gap-2",
    dark: ["text-ink-muted", MONO_LABEL],
    own: "flex flex-wrap items-center justify-between gap-3",
  },
});

export default function StarsPage() {
  useExactTitle(STARS_TITLE);
  const s = styles();
  const [rider, setRider] = useState<Rider>(() => loadPrefs().rider);
  useEffect(() => onPrefsChange(() => setRider(loadPrefs().rider)), []);
  const named = new URLSearchParams(window.location.search).get("spot");

  // The page is drawn after the browser has looked for the part a link names
  // (/stars#force-5), so it is brought into view here.
  useEffect(() => {
    const part = window.location.hash.slice(1);
    const heading = part ? document.getElementById(part) : null;
    (heading?.closest("section") ?? heading)?.scrollIntoView();
  }, []);

  // Back to the spot the reader came from, or to the chart as it opens.
  return (
    <SpotFrame back={named ? mapSpotHref(named) : CHART_HREF}>
      <main className={s.main()}>
        <Heading level="page">Our model, explained</Heading>

        <section className={s.section()} aria-labelledby="wind">
          <Heading id="wind">Wind and gusts</Heading>
          <p className={s.p()}>
            Each square is one mean wind speed and one gust speed, coloured by
            its rating. Tap one to read it.
          </p>
          <WindStars key={JSON.stringify(rider.custom)} rider={rider} />
        </section>

        <section className={s.section()} aria-labelledby="direction">
          <Heading id="direction">Wind direction</Heading>
          <p className={s.p()}>
            The wind&rsquo;s angle to the shoreline can take stars off. An
            offshore wind carries a rider out to sea, so it never gets any.
          </p>
          <DirectionStars rider={rider} />
        </section>

        <section className={s.section()} aria-labelledby="waves">
          <Heading id="waves">Waves</Heading>
          <p className={s.p()}>
            The period is the time between one crest and the next. At the same
            height, a longer period carries more power, so the wave shoals more
            and breaks higher.
          </p>
          <WaveStars />
          <p className={s.p()}>
            A swell that arrives at an angle breaks lower, but the angle takes
            no star off. It can let the wave peel along a point or a reef
            instead of closing out.
          </p>
          <WaveChanges />
          <p className={s.p()}>
            Wave stars do not say whether the wind is safe. Check the wind stars
            too.
          </p>
        </section>

        <section className={s.section()} aria-labelledby="marks">
          <Heading id="marks">What you&rsquo;ll see</Heading>
          <ul className={s.marks()}>
            <li className={s.mark()}>
              <span className={s.sign()}>
                <StarGlyphs stars={3} potential={5} size={20} />
              </span>
              Three stars. The two empty ones were lost to gusts or wind
              direction.
            </li>
            <li className={s.mark()}>
              <span className={s.sign()}>
                <NoticeMark level="orange">Orange warning</NoticeMark>
                <NoticeMark level="water">Water</NoticeMark>
              </span>
              An orange or red weather warning, or a &ldquo;do not swim&rdquo;
              notice, replaces the stars.
            </li>
            <li className={s.mark()}>
              <span className={s.sign()}>
                <span className={s.dark()}>Dark</span>
              </span>
              No stars from last light to first light. You can hide these hours
              in Settings.
            </li>
          </ul>
        </section>

        <section className={s.section()} aria-labelledby="force-5">
          <Heading id="force-5">
            <Force5 />, our physics engine for wind and waves
          </Heading>
          <p className={s.p()}>
            It works out the wave faces and the stars from other services&rsquo;
            forecasts, with the most detailed one there is for each of the next
            fifteen days. Smaller squares mean a finer grid.
          </p>
          <Detail />
          {chosenModel(rider.starsFrom) !== DEFAULT_MODEL && (
            <p className={s.p()} data-stars-from-text>
              You chose {leadText(starsFromAt(rider.starsFrom))} for your stars
              instead.
            </p>
          )}
        </section>

        <section className={s.own()} aria-labelledby="own">
          <Heading id="own">
            {rider.custom ? "These are your own stars" : "Make the stars yours"}
          </Heading>
          <Button href={SETTINGS_HREF} data-settings-link>
            {rider.custom ? "Change them" : "Set your own wind"}
          </Button>
        </section>
      </main>
    </SpotFrame>
  );
}
