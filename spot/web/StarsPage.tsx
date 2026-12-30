/**
 * "How the stars work", at /stars: the rating in figures, for the rider the
 * page is set to. The one model the stars come from, the rider's choice, and
 * the others as context only; the four numbers the stars come from (ours, or
 * the rider's own from Settings) and how many stars a steady wind gets;
 * the gusts, read lighter; the five ways the wind meets a beach and what each
 * costs; the warnings that replace the stars; the dark; the wing; and one
 * hour from the live forecast worked through line by line. The arithmetic is
 * force5/src/stars.ts, read here rather than restated, except the ledger
 * (ledger.ts), which is tested against it.
 *
 * `?spot=<id>` picks the place the worked example comes from; the map's "?"
 * can pass the one in view.
 */
import { useEffect, useMemo, useState } from "react";
import { starsFromAt, leadText, type StarsChoice } from "../../force5/src/lead";
import { loadPrefs, saveRider } from "../../force5/src/prefs";
import { onPrefsChange } from "../../shared/web/riderSync";
import { shoreFacing } from "../../force5/src/shoreFacing";
import {
  CHART_HREF,
  SETTINGS_HREF,
  mapSpotHref,
  spotHref,
} from "../../force5/src/siteNav";
import {
  GUST_EASE_KN,
  NEVER,
  OURS,
  directionCosts,
  rateHour,
  starsText,
  windBand,
  windStars,
  type Rider,
} from "../../force5/src/stars";
import {
  findSpot,
  loadSpots,
  spotForecast,
  type RidingSpot,
  type SpotForecast,
} from "../../mcp/api/forecast";
import { siteSource } from "../../shared/web/forecastSource";
import { STARS_TITLE } from "../../site/shared/pageTitle";
import { useExactTitle } from "../../shared/web/usePageTitle";
import {
  Heading,
  Link,
  NoticeMark,
  Skeleton,
  Slider,
  StarGlyphs,
  Tag,
} from "../../ui";
import { MONO_LABEL, tv } from "../../ui/tv";
import { SpotFrame } from "./Frame";
import { ledger, type Ledger } from "./ledger";
import { RiderSwitch } from "./RiderSwitch";
import { HOUR, clock, dayNames, dublinDate } from "./spot";
import { useWidth } from "./useWidth";

const styles = tv({
  slots: {
    main: "mx-auto flex w-full max-w-form flex-col gap-5 pt-7 pb-12 max-sm:pt-5",
    // The key: the glyphs in a column of their own, the words beside them,
    // so the lines start together.
    // The stars of a wind the reader sets: the answer large, over the two
    // sliders it comes from.
    tryIt: "grid gap-5 rounded-surface bg-sunken on-card p-4 wide:p-5",
    tryStars: "flex min-h-9 flex-wrap items-center gap-x-4 gap-y-1",
    tryWords: "font-body text-body text-ink-2",
    tryRow: "grid gap-1.5 font-body text-body font-medium text-ink-2",
    glyphs:
      "m-0 grid list-none grid-cols-meter items-center gap-x-3 gap-y-2.5 rounded-surface bg-sunken on-card p-4 font-body text-body text-ink-2 wide:px-5",
    glyph: "col-span-3 grid grid-cols-subgrid items-center",
    glyphMark: "flex",
    dark: ["text-ink-muted", MONO_LABEL],
    section: "flex flex-col gap-3 pt-6",
    p: "m-0 max-w-measure font-body text-prose text-ink-2",
    figures: "m-0 font-body text-label text-ink-muted tabular-nums",
    // A table in a soft card, a hairline between its rows.
    table:
      "w-full border-collapse overflow-hidden rounded-surface bg-sunken on-card font-body text-body",
    th: [
      "px-3 pt-3 pb-2.5 text-left font-medium whitespace-nowrap text-ink-muted",
      MONO_LABEL,
    ],
    td: "border-0 border-t border-line px-3 py-2.5 align-top text-ink",
    num: "whitespace-nowrap tabular-nums",
    you: "bg-chart-magenta/7",
    // A sector's name and its degrees each hold together; on a phone the
    // degrees go under the name rather than breaking as "0–" and "30°".
    sector: "whitespace-nowrap",
    degrees:
      "ml-1.5 text-label whitespace-nowrap text-ink-muted tabular-nums max-wide:ml-0 max-wide:block",
    // On a phone the costs may wrap, between the words their non-breaking
    // spaces leave free, so the first column keeps room for its words.
    wraps: "max-wide:whitespace-normal",
    when: "w-1/2",
    // An example hour's stars, and what they come to in figures beside them.
    rated: "flex flex-wrap items-center gap-x-2 gap-y-0.5",
    total: "font-semibold",
    right: "text-right",
    chart: "block select-none",
    small: "m-0 font-body text-body text-ink-muted",
  },
});

/** Where the worked example comes from, unless the address names a place. */
const DEFAULT_SPOT = "brandon";

export default function StarsPage() {
  useExactTitle(STARS_TITLE);
  const s = styles();
  const [rider, setRider] = useState<Rider>(() => loadPrefs().rider);
  useEffect(() => onPrefsChange(() => setRider(loadPrefs().rider)), []);
  const changeRider = (next: Rider) => setRider(saveRider(next).rider);
  const named = new URLSearchParams(window.location.search).get("spot");
  const spotId = named ?? DEFAULT_SPOT;
  const [chartRef, width] = useWidth<HTMLElement>(640);
  const settings = (
    <Link href={SETTINGS_HREF} data-settings-link>
      Settings
    </Link>
  );

  // The page is drawn after the browser has looked for the part a link names
  // (/stars#force-5), so it is brought into view here.
  useEffect(() => {
    const part = window.location.hash.slice(1);
    const heading = part ? document.getElementById(part) : null;
    (heading?.closest("section") ?? heading)?.scrollIntoView();
  }, []);

  // Back to the spot the reader came from, or to the chart as it opens: the
  // worked example's place is not one to send them to.
  return (
    <SpotFrame back={named ? mapSpotHref(named) : CHART_HREF}>
      <main className={s.main()} ref={chartRef}>
        <Heading
          level="page"
          lead="Stars show you how good the wind will be for riding. One star is poor and five stars is the best."
        >
          How the stars work
        </Heading>
        <RiderSwitch rider={rider} onChange={changeRider} />
        <TryWind rider={rider} />
        <ul className={s.glyphs()}>
          <li className={s.glyph()}>
            <span className={s.glyphMark()}>
              <StarGlyphs stars={3} potential={5} size={14} />
            </span>
            <span className="col-span-2">
              Count the filled stars. That is the rating. An empty star is one
              we took off because of strong gusts or the wind&rsquo;s direction.
            </span>
          </li>
          <li className={s.glyph()}>
            <span className={s.glyphMark()}>
              <StarGlyphs stars={1} potential={2} size={14} />
            </span>
            <span className="col-span-2">
              A dot means the wind is too light or too strong to get that star.
            </span>
          </li>
          <li className={s.glyph()}>
            <span className={s.glyphMark()}>
              <NoticeMark level="orange">Orange warning</NoticeMark>
            </span>
            <span className="col-span-2">
              When Met &Eacute;ireann gives an orange or red weather warning, we
              show the warning instead of stars.
            </span>
          </li>
          <li className={s.glyph()}>
            <span className={s.glyphMark()}>
              <NoticeMark level="water">Water</NoticeMark>
            </span>
            <span className="col-span-2">
              When people are told not to swim at a beach near the spot, we show
              this instead of stars.
            </span>
          </li>
          <li className={s.glyph()}>
            {/* A dark hour draws no stars at all; what stands for it on the
                spot page is its fold, so that is the mark here. */}
            <span className={s.dark()} aria-hidden="true">
              Dark
            </span>
            <span className="col-span-2">
              We don&rsquo;t give stars between sunset and sunrise.
            </span>
          </li>
        </ul>

        <section className={s.section()} aria-labelledby="forecast">
          <Heading id="forecast">Which forecast we use</Heading>
          <p className={s.p()}>
            A forecast model is a computer program that predicts the weather. We
            start you on HARMONIE, the one that Met &Eacute;ireann uses. It has
            the most detail, but it only covers about two and a half days. For
            the days after that we use ECMWF, which covers fifteen days.
          </p>
          <p className={s.p()}>
            Your stars use{" "}
            <b className="font-semibold" data-stars-from-text>
              {leadText(starsFromAt(rider.starsFrom))}
            </b>
            . You can choose another model at the top of this page or in{" "}
            {settings}.
          </p>
          <p className={s.p()}>
            We also show you what the other models say. When they all agree, you
            can trust the forecast more. They don&rsquo;t change your stars.
          </p>
        </section>

        <section className={s.section()} aria-labelledby="force-5">
          <Heading id="force-5">Force 5, our own model</Heading>
          <p className={s.p()}>
            Force 5 is the wind and wave model we built for this site. It takes
            the forecasts from all the weather services we use and works out one
            forecast from them. For the wind, the ones that have been more
            accurate in Ireland count for more. If you choose Force 5, your
            stars use it too.
          </p>
          <p className={s.p()}>
            We also work out how deep the water is at each hour, from the tide
            and our own map of the seabed and beaches. We made that map from
            depth surveys and satellite images.
          </p>
        </section>

        <section className={s.section()} aria-labelledby="band">
          <Heading id="band">How much wind suits you</Heading>
          <p className={s.p()}>
            The sweet spot is the wind that is just right for you. It gets five
            stars. We start everyone on {OURS.wind.sweetLow} to{" "}
            {OURS.wind.sweetHigh} knots. Under {OURS.wind.min} knots is too
            light, and gusts over {OURS.wind.max} knots are too strong. You can
            change these numbers in {settings}.
          </p>
          <BandTable rider={rider} />
          <p className={s.p()}>
            As the wind picks up, the stars go up until you reach the sweet
            spot. When the wind gets stronger than that, they go down again.
          </p>
          <ScoreChart rider={rider} width={width} />
        </section>

        <section className={s.section()} aria-labelledby="gusts">
          <Heading id="gusts">Gusts</Heading>
          <p className={s.p()}>
            A gust is a short burst of stronger wind. Strong gusts make riding
            harder, so they can take stars off. Gusts up to {GUST_EASE_KN} knots
            above the average wind don&rsquo;t matter. If the gusts are too
            strong for you, there are no stars at all.
          </p>
          <GustTable rider={rider} />
        </section>

        <section className={s.section()} aria-labelledby="beach">
          <Heading id="beach">Wind direction</Heading>
          <p className={s.p()}>
            Onshore wind blows from the sea to the beach. Offshore wind blows
            from the beach out to sea. Offshore wind is dangerous: if you fall
            in or something breaks, it pushes you away from land. The arrows
            show where each wind would push you.
          </p>
          <Sectors width={width} />
          <ShoreTable rider={rider} />
          <p className={s.p()}>
            Offshore wind never gets any stars, because we don&rsquo;t recommend
            going out in it. Cross-offshore wind loses one star, because it
            pushes you away from the beach at an angle. The other directions
            don&rsquo;t lose any. You can change all of these except offshore in{" "}
            {settings}.
          </p>
        </section>

        <section className={s.section()} aria-labelledby="off">
          <Heading id="off">What else changes the stars</Heading>
          <p className={s.p()}>
            Serious warnings replace the stars. Nothing else on this list
            changes them.
          </p>
          <OtherTable />
          <p className={s.small()}>
            On a spot&rsquo;s page, tap any stars in the table to see why they
            were given.
          </p>
        </section>

        <section className={s.section()} aria-labelledby="wing">
          <Heading id="wing">Which wing</Heading>
          <p className={s.p()}>
            We use your weight and the wind speed to suggest a wing size. If you
            weigh 80&nbsp;kg, that is about 5.5&nbsp;m² at 15 knots, 4.5&nbsp;m²
            at 20 knots and 3&nbsp;m² at 30 knots.
          </p>
          <p className={s.p()}>
            If you tell us which wings you own, we pick the smallest one that is
            big enough. Your weight and your wings don&rsquo;t change the stars.
          </p>
        </section>

        <section className={s.section()} aria-labelledby="example">
          <Heading id="example">An example</Heading>
          <p className={s.p()}>
            Here is how we worked out the stars for one real time in the
            forecast.
          </p>
          <WorkedExample spotId={spotId} rider={rider} />
        </section>
      </main>
    </SpotFrame>
  );
}

/** The strongest wind and gust the reader can set. */
const TRY_MAX_KN = 45;

/**
 * The stars of any wind: the reader moves the wind and the gust, and the
 * stars follow, for the rider the page is set to. By day, straight onto a
 * beach that costs nothing, so the two sliders are all there is to it.
 */
function TryWind({ rider }: { rider: Rider }) {
  const s = styles();
  const band = windBand(rider);
  const [wind, setWind] = useState(() => Math.round(band.sweetLow));
  const [gusts, setGusts] = useState(() => Math.round(band.sweetLow) + 3);
  // A gust is never under the wind it is a gust of.
  const gust = Math.max(wind, gusts);
  const rated = rateHour(
    { windKn: wind, gustKn: gust, from: null, daylight: true },
    { facing: null },
    rider,
  )!;
  const words =
    gust > band.max
      ? "The gusts are too strong"
      : wind < band.min
        ? "The wind is too light"
        : rated.potential > rated.stars
          ? "The gusts take some off"
          : wind > band.sweetHigh
            ? "Stronger than your sweet spot"
            : wind < band.sweetLow
              ? "Lighter than your sweet spot"
              : "In your sweet spot";
  return (
    <section className={s.tryIt()} aria-label="Try a wind" data-try-wind>
      <div className={s.tryStars()} aria-live="polite">
        <StarGlyphs
          stars={rated.stars}
          potential={rated.potential}
          rest="faint"
          size={28}
          label={starsText(rated)}
        />
        <span className={s.tryWords()}>{words}</span>
      </div>
      <label className={s.tryRow()}>
        Wind
        <Slider
          min={0}
          max={TRY_MAX_KN}
          value={wind}
          onChange={setWind}
          unit=" kn"
          aria-label="Wind"
          aria-valuetext={`${wind} knots`}
        />
      </label>
      <label className={s.tryRow()}>
        Gusts
        <Slider
          min={0}
          max={TRY_MAX_KN}
          value={gust}
          onChange={setGusts}
          unit=" kn"
          aria-label="Gusts"
          aria-valuetext={`${gust} knots`}
        />
      </label>
    </section>
  );
}

/**
 * Whose stars the page sets out: ours, and the rider's own beside them when
 * they have their own, theirs marked.
 */
interface Column {
  key: "ours" | "own";
  name: string;
  rider: Rider;
  you: boolean;
}
function columns(rider: Rider): Column[] {
  const ours: Column = {
    key: "ours",
    name: "Ours",
    rider: { ...rider, custom: null },
    you: !rider.custom,
  };
  return rider.custom
    ? [ours, { key: "own", name: "Your own", rider, you: true }]
    : [ours];
}

const knots = (value: number) => String(Number(value.toFixed(1)));

/** The four numbers, ours and the rider's own: "11", "15–22", "35". */
function BandTable({ rider }: { rider: Rider }) {
  const s = styles();
  return (
    <>
      <table className={s.table()} data-band-table>
        <thead>
          <tr>
            <th className={s.th({ className: s.wraps() })}>Stars</th>
            <th className={s.th({ className: s.wraps() })}>Too light</th>
            <th className={s.th({ className: s.wraps() })}>Sweet spot</th>
            <th className={s.th({ className: s.wraps() })}>Too much</th>
          </tr>
        </thead>
        <tbody>
          {columns(rider).map((column) => {
            const band = windBand(column.rider);
            return (
              <tr
                key={column.key}
                className={column.you ? s.you() : undefined}
                data-band={column.key}
              >
                <td className={s.td()}>
                  {column.name} {column.you && <Tag>you</Tag>}
                </td>
                <td className={s.td({ className: s.num() })}>
                  {knots(band.min)}
                </td>
                <td className={s.td({ className: s.num() })}>
                  {knots(band.sweetLow)}–{knots(band.sweetHigh)}
                </td>
                <td className={s.td({ className: s.num() })}>
                  {knots(band.max)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className={s.figures()}>
        All in knots. &ldquo;Too much&rdquo; is the strongest gust you are happy
        with.
      </p>
    </>
  );
}

const chartStyles = tv({
  slots: {
    sweet: "fill-chart-magenta/8",
    grid: "stroke-ink/10",
    axis: "fill-ink-muted font-body text-label tabular-nums",
    line: "fill-none stroke-ink",
    mark: "stroke-chart-magenta/60",
    markText: "fill-chart-magenta font-body text-label",
    cursor: "stroke-ink-muted",
    readout: "fill-ink font-body text-label font-semibold tabular-nums",
    dot: "fill-ink",
  },
});

/** About how wide a character of the chart's 12px labels is, rounded up. */
const LABEL_CHAR = 7;

/** Stars for a steady wind, against the wind, on the rider's four numbers. */
function ScoreChart({ rider, width }: { rider: Rider; width: number }) {
  const c = chartStyles();
  const band = windBand(rider);
  const W = width;
  const H = 170;
  const left = 30;
  const right = 14;
  const X = (k: number) => left + (k / 40) * (W - left - right);
  const Y = (stars: number) => H - 24 - (stars / 5) * (H - 44);
  const [hover, setHover] = useState<number | null>(null);
  let path = "";
  for (let k = 0; k <= 40; k += 0.25)
    path += `${path ? "L" : "M"}${X(k).toFixed(1)} ${Y(windStars(k, band)).toFixed(1)}`;
  // Too light, the sweet spot and too much are named in one row over the
  // plot, where the curve never reaches: beside their lines inside it, a
  // name sat on the curve's climb on a phone. Too light's name ends at its
  // line and too much's starts at its own, each kept inside the chart, and
  // the sweet spot's sits between them, clear of both.
  const narrow = W < 520;
  const minText = `${narrow ? "light" : "too light"} ${knots(band.min)}`;
  const maxText = `${narrow ? "much" : "too much"} ${knots(band.max)}`;
  const textWidth = (text: string) => text.length * LABEL_CHAR;
  const minEnd = Math.max(X(0) + textWidth(minText), X(band.min) - 4);
  const maxStart = Math.min(W - 2 - textWidth(maxText), X(band.max) + 4);
  const half = textWidth("sweet spot") / 2;
  const names = {
    min: minEnd,
    max: maxStart,
    sweet: Math.min(
      Math.max((X(band.sweetLow) + X(band.sweetHigh)) / 2, minEnd + 8 + half),
      maxStart - 8 - half,
    ),
  };
  const whose = rider.custom ? "with your settings" : "with our settings";
  const label = `Stars for each wind speed, ${whose}: none below ${knots(band.min)} kn, one at ${knots(band.min)}, five from ${knots(band.sweetLow)} to ${knots(band.sweetHigh)} kn, one at ${knots(band.max - 5)} kn, none from ${knots(band.max - 3)}.`;
  const at = (k: number) => Math.round(windStars(k, band));
  return (
    <svg
      className={styles().chart()}
      width={W}
      height={H}
      role="img"
      aria-label={label}
      data-score-chart
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        const k = ((event.clientX - box.left - left) / (W - left - right)) * 40;
        setHover(k < 0 || k > 40 ? null : Math.round(k));
      }}
      onPointerLeave={() => setHover(null)}
    >
      <rect
        className={c.sweet()}
        x={X(band.sweetLow)}
        y={Y(5)}
        width={X(band.sweetHigh) - X(band.sweetLow)}
        height={Y(0) - Y(5)}
      />
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <g key={n}>
          <line className={c.grid()} x1={X(0)} x2={X(40)} y1={Y(n)} y2={Y(n)} />
          <text className={c.axis()} x={X(0) - 6} y={Y(n) + 3} textAnchor="end">
            {n}★
          </text>
        </g>
      ))}
      {(W < 520 ? [0, 10, 20, 30, 40] : [0, 5, 10, 15, 20, 25, 30, 35, 40]).map(
        (k) => (
          <text
            key={k}
            className={c.axis()}
            x={X(k)}
            y={H - 8}
            textAnchor={k === 40 ? "end" : "middle"}
          >
            {k === 40 ? "40 kn" : k}
          </text>
        ),
      )}
      <path className={c.line()} d={path} strokeWidth={1.8} />
      {[band.min, band.max].map((k) => (
        <line
          key={k}
          className={c.mark()}
          x1={X(k)}
          x2={X(k)}
          y1={Y(5)}
          y2={Y(0)}
          strokeDasharray="3 3"
        />
      ))}
      <text
        className={c.markText()}
        x={names.min}
        y={Y(5) - 5}
        textAnchor="end"
      >
        {minText}
      </text>
      <text
        className={c.markText()}
        x={names.sweet}
        y={Y(5) - 5}
        textAnchor="middle"
      >
        sweet spot
      </text>
      <text className={c.markText()} x={names.max} y={Y(5) - 5}>
        {maxText}
      </text>
      {hover !== null && (
        <g aria-hidden="true">
          <line
            className={c.cursor()}
            x1={X(hover)}
            x2={X(hover)}
            y1={Y(5)}
            y2={Y(0)}
          />
          <circle
            className={c.dot()}
            cx={X(hover)}
            cy={Y(windStars(hover, band))}
            r={3}
          />
          <text
            className={c.readout()}
            x={X(hover) > W - 120 ? X(hover) - 6 : X(hover) + 6}
            y={Y(0) - 6}
            textAnchor={X(hover) > W - 120 ? "end" : "start"}
          >
            {hover} kn → {at(hover)}★
          </text>
        </g>
      )}
    </svg>
  );
}

/**
 * The hours the stars were agreed on (25 October 2026), a steady wind and a
 * wind with its gusts, rated live: ours, and the rider's own beside them.
 */
const GUST_EXAMPLES: readonly { wind: number; gust: number | null }[] = [
  { wind: 15, gust: 25 },
  { wind: 20, gust: 25 },
  { wind: 20, gust: 30 },
  { wind: 25, gust: 30 },
  { wind: 30, gust: null },
  { wind: 22, gust: 35 },
  { wind: 32, gust: null },
  { wind: 10, gust: null },
];

function GustTable({ rider }: { rider: Rider }) {
  const s = styles();
  const cols = columns(rider);
  return (
    <>
      <table className={s.table()} data-gust-table>
        <thead>
          <tr>
            <th className={s.th({ className: s.when() })}>Wind</th>
            {cols.map((column) => (
              <th
                key={column.key}
                className={s.th({
                  className: column.you && cols.length > 1 ? s.you() : "",
                })}
              >
                {column.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {GUST_EXAMPLES.map(({ wind, gust }) => {
            const what =
              gust === null
                ? `${wind} kn${wind === 32 ? " or more" : ""}, steady`
                : `${wind} kn gusting ${gust}`;
            return (
              <tr key={what}>
                <td className={s.td()}>{what}</td>
                {cols.map((column) => {
                  const rated = rateHour(
                    { windKn: wind, gustKn: gust, from: null, daylight: true },
                    { facing: null },
                    column.rider,
                  )!;
                  const outlined = rated.potential - rated.stars;
                  return (
                    <td
                      key={column.key}
                      className={s.td({
                        className: [
                          s.num(),
                          s.wraps(),
                          column.you && cols.length > 1 ? s.you() : "",
                        ],
                      })}
                      data-rated={column.key}
                      data-example-stars={rated.stars}
                      data-example-potential={rated.potential}
                    >
                      <span className={s.rated()}>
                        <StarGlyphs
                          stars={rated.stars}
                          potential={rated.potential}
                          size={12}
                          label={starsText(rated)}
                        />
                        <span aria-hidden="true">
                          {rated.stars}
                          {outlined > 0 && ` + ${outlined} empty`}
                        </span>
                      </span>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className={s.figures()}>
        All in knots, before we take anything off for wind direction.
      </p>
    </>
  );
}

/** The five ways the wind meets a beach, as stars.ts `shoreAngle` cuts them. */
const SECTORS = [
  {
    from: 0,
    to: 30,
    name: "onshore",
    key: "onshore",
    words: "Onshore",
    away: false,
    tint: 0.55,
  },
  {
    from: 30,
    to: 70,
    name: "cross-on",
    key: "crossOn",
    words: "Cross-onshore",
    away: false,
    tint: 0.32,
  },
  {
    from: 70,
    to: 110,
    name: "cross",
    key: "cross",
    words: "Cross-shore",
    away: false,
    tint: 0.16,
  },
  {
    from: 110,
    to: 150,
    name: "cross-off",
    key: "crossOff",
    words: "Cross-offshore",
    away: true,
    tint: 0.22,
  },
  {
    from: 150,
    to: 180,
    name: "offshore",
    key: "offshore",
    words: "Offshore",
    away: true,
    tint: 0.42,
  },
] as const;

/**
 * Stars off as the table sets them: "−1 star", "none", "never". A
 * non-breaking space holds each figure to its word, so a phone's narrow
 * column can wrap a cost but never ends a line on "−1".
 */
function starsOff(off: number): string {
  if (!off) return "no change";
  if (off >= NEVER) return "no stars";
  return `−${off} star${off === 1 ? "" : "s"}`;
}

const sectorStyles = tv({
  slots: {
    sea: "fill-sea-3",
    land: "fill-land",
    toward: "fill-depth stroke-card",
    away: "fill-pen stroke-card",
    shore: "stroke-ink",
    deg: "fill-ink-muted font-body text-label tabular-nums",
    name: "fill-ink stroke-card font-body text-body font-medium",
    seaWord: "fill-depth font-body text-label font-medium",
    landWord: "fill-relief font-body text-label font-medium",
    beach: "fill-ink",
    beachWord: "fill-ink font-body text-label font-medium",
    arrow: "fill-none stroke-ink",
  },
});

/**
 * The beach from above, sea up and land down, as Settings draws it: each wind
 * stands where it would carry a rider, an arrow its way, so offshore is out on
 * the sea and onshore in on the land (the owner's ruling of 2026-11-07).
 */
function Sectors({ width }: { width: number }) {
  const c = sectorStyles();
  const R = 118;
  // The sea and the land reach this far past the dial, room for its degrees
  // and their names; the figure is drawn to hold all of that, so "SEA" and
  // "0°" are not cut off at its top.
  const PAD = 24;
  const cx = 160;
  const cy = R + PAD;
  const H = 2 * (R + PAD);
  const D = Math.PI / 180;
  // `a` is measured from straight onshore, which blows down onto the land.
  const pt = (a: number, r: number) =>
    [cx + Math.sin(a * D) * r, cy + Math.cos(a * D) * r] as const;
  const wedge = (a0: number, a1: number) => {
    const [x0, y0] = pt(a0, R);
    const [x1, y1] = pt(a1, R);
    return `M${cx} ${cy}L${x0.toFixed(1)} ${y0.toFixed(1)}A${R} ${R} 0 0 0 ${x1.toFixed(1)} ${y1.toFixed(1)}Z`;
  };
  /** A wind's arrow, out from the beach the way it would carry a rider. */
  const arrow = (a: number) => {
    const [x0, y0] = pt(a, R * 0.8);
    const [x1, y1] = pt(a, R * 0.97);
    const [lx, ly] = pt(a - 3.5, R * 0.89);
    const [rx, ry] = pt(a + 3.5, R * 0.89);
    const n = (v: number) => v.toFixed(1);
    return `M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}M${n(lx)} ${n(ly)}L${n(x1)} ${n(y1)}L${n(rx)} ${n(ry)}`;
  };
  const size = Math.min(380, width);
  return (
    <svg
      className={styles().chart({ className: "mx-auto" })}
      width={size}
      height={(size * H) / 320}
      viewBox={`0 0 320 ${H}`}
      role="img"
      aria-label="Where each wind carries you from the beach, measured from straight onshore: onshore within 30 degrees, in to the land; cross-onshore 30 to 70; cross-shore 70 to 110, along the beach; cross-offshore 110 to 150; offshore from 150 to 180, out to sea."
      data-sectors
    >
      <rect
        className={c.sea()}
        x={cx - R - 30}
        y={cy - R - PAD}
        width={2 * R + 60}
        height={R + PAD}
      />
      <rect
        className={c.land()}
        x={cx - R - 30}
        y={cy}
        width={2 * R + 60}
        height={R + PAD}
      />
      {SECTORS.map((sector) =>
        [wedge(sector.from, sector.to), wedge(-sector.to, -sector.from)].map(
          (d, i) => (
            <path
              key={`${sector.name}-${i}`}
              className={sector.away ? c.away() : c.toward()}
              d={d}
              fillOpacity={sector.tint}
              strokeWidth={1}
            />
          ),
        ),
      )}
      <line
        className={c.shore()}
        x1={cx - R - 30}
        x2={cx + R + 30}
        y1={cy}
        y2={cy}
        strokeWidth={2}
      />
      {[0, 30, 70, 110, 150, 180].flatMap((a) =>
        (a === 0 || a === 180 ? [a] : [a, -a]).map((b) => {
          const [x, y] = pt(b, R + 11);
          return (
            <text
              key={b}
              className={c.deg()}
              x={x}
              y={y + 3}
              textAnchor="middle"
            >
              {a}°
            </text>
          );
        }),
      )}
      {SECTORS.map((sector) => {
        const [x, y] = pt((sector.from + sector.to) / 2, R * 0.66);
        // Cross-shore's middle is the beach line itself: its name sits just
        // above it, on the sea, rather than on the line, struck through.
        const below = sector.name === "cross" ? -5 : 4;
        return (
          <text
            key={sector.name}
            className={c.name()}
            x={x}
            y={y + below}
            textAnchor="middle"
            paintOrder="stroke"
            strokeWidth={3}
          >
            {sector.name}
          </text>
        );
      })}
      {SECTORS.flatMap((sector) => {
        const a = (sector.from + sector.to) / 2;
        return (a === 0 || a === 180 ? [a] : [a, -a]).map((b) => (
          <path
            key={`${sector.name}-arrow-${b}`}
            className={c.arrow()}
            d={arrow(b)}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ));
      })}
      <text className={c.seaWord()} x={cx - R - 24} y={cy - R - 10}>
        Sea
      </text>
      <text className={c.landWord()} x={cx - R - 24} y={cy + R + 18}>
        Land
      </text>
      <circle className={c.beach()} cx={cx} cy={cy} r={3} />
      <text className={c.beachWord()} x={cx + 8} y={cy - 6}>
        beach
      </text>
    </svg>
  );
}

function ShoreTable({ rider }: { rider: Rider }) {
  const s = styles();
  const cols = columns(rider);
  return (
    <table className={s.table()} data-shore-table>
      <thead>
        <tr>
          <th className={s.th()}>Wind</th>
          {cols.map((column) => (
            <th
              key={column.key}
              className={s.th({
                className: column.you && cols.length > 1 ? s.you() : undefined,
              })}
            >
              {column.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {SECTORS.map((sector) => (
          <tr key={sector.name}>
            <td className={s.td()}>
              <span className={s.sector()}>{sector.words}</span>
              <span className={s.degrees()}>
                {sector.from}–{sector.to}°
              </span>
            </td>
            {cols.map((column) => (
              <td
                key={column.key}
                className={s.td({
                  className: [
                    s.num(),
                    s.wraps(),
                    column.you && cols.length > 1 ? s.you() : "",
                  ],
                })}
              >
                {starsOff(directionCosts(column.rider)[sector.key])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** What else there is to an hour, and what it does to the stars: for everyone alike. */
function OtherTable() {
  const s = styles();
  const rows: [string, string][] = [
    ["An orange or red Met Éireann warning", "we show the warning instead"],
    ["A yellow warning", "no change"],
    ["People are told not to swim there", "we show the notice instead"],
    ["Any other water quality notice", "no change"],
    ["The forecast models disagree", "no change"],
    ["How far upwind you can ride", "no change"],
    ["Your weight or your wings", "no change"],
  ];
  return (
    <table className={s.table()} data-other-table>
      <thead>
        <tr>
          <th className={s.th({ className: s.when() })}>If</th>
          <th className={s.th()}>Stars</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([when, cost]) => (
          <tr key={when}>
            <td className={s.td()}>{when}</td>
            <td className={s.td({ className: [s.num(), s.wraps()] })}>
              {cost}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type Example =
  | { kind: "loading" }
  | { kind: "none"; message: string }
  | { kind: "ready"; spot: RidingSpot; forecast: SpotForecast };

/** The forecast for the example's place, the next two days, hourly. */
function useExample(spotId: string, choice: StarsChoice | undefined): Example {
  const [state, setState] = useState<Example>({ kind: "loading" });
  // The choice by its value: the rider is read afresh on every change, and
  // the example is read again only when the model changes.
  const chosen = JSON.stringify(choice ?? null);
  useEffect(() => {
    let live = true;
    (async () => {
      const source = siteSource();
      const spots = await loadSpots(source);
      const spot =
        spots.find((place) => place.id === spotId) ??
        findSpot(spots, DEFAULT_SPOT).spot;
      if (!spot)
        return {
          kind: "none",
          message: "We can't show an example right now.",
        } as const;
      const now = Date.now();
      const from = Math.floor(now / HOUR) * HOUR;
      const forecast = await spotForecast(
        source,
        spot,
        { from, to: from + 48 * HOUR, stepHours: 1 },
        { now, from: starsFromAt(choice) },
      );
      return { kind: "ready", spot, forecast } as const;
    })().then(
      (next) => live && setState(next),
      () =>
        live &&
        setState({
          kind: "none",
          message: "We couldn't load the forecast. Try again in a few minutes.",
        }),
    );
    return () => {
      live = false;
    };
  }, [spotId, chosen]);
  return state;
}

/**
 * The hour to work through: one that lost a star to something, so there is
 * something to show; else the best; else the first daylight hour.
 */
function pickHour(forecast: SpotForecast, facing: number | null, rider: Rider) {
  const worked = forecast.hours.flatMap((hour) => {
    if (!hour.daylight || !hour.wind) return [];
    const w = hour.wind;
    const result = ledger(
      {
        windKn: w.wind_kn,
        gustKn: w.gust_kn,
        from: w.direction_deg,
        agreement: w.agreement,
      },
      facing,
      rider,
    );
    return result ? [{ hour, result }] : [];
  });
  const cut = worked.filter(
    ({ result }) => result.stars > 0 && result.stars < result.potential,
  );
  const pool = cut.length ? cut : worked;
  return pool.reduce<(typeof pool)[number] | null>(
    (best, x) => (!best || x.result.stars > best.result.stars ? x : best),
    null,
  );
}

function WorkedExample({ spotId, rider }: { spotId: string; rider: Rider }) {
  const s = styles();
  const example = useExample(spotId, rider.starsFrom);
  const facing = example.kind === "ready" ? shoreFacing(example.spot.id) : null;
  const picked = useMemo(
    () =>
      example.kind === "ready"
        ? pickHour(example.forecast, facing, rider)
        : null,
    [example, facing, rider],
  );
  if (example.kind === "loading")
    return <Skeleton shape="block" className="min-h-40" />;
  if (example.kind === "none")
    return <p className={s.small()}>{example.message}</p>;
  if (!picked)
    return (
      <p className={s.small()}>
        There is no daytime forecast for {example.spot.name} in the next two
        days, so we can&rsquo;t show an example.
      </p>
    );
  const { hour, result } = picked;
  const time = Date.parse(hour.time);
  const w = hour.wind!;
  const now = Date.now();
  return (
    <>
      <LedgerTable
        title={`${example.spot.name}, ${dayNames(dublinDate(time), now).short} ${clock(time)}`}
        reading={`${w.direction} ${w.wind_kn.toFixed(1)} g${w.gust_kn === null ? "–" : w.gust_kn.toFixed(1)} kn`}
        ledger={result}
      />
      <p className={s.figures()}>
        <StarGlyphs
          stars={result.rating.stars}
          potential={result.rating.potential}
          size={14}
          label={starsText(result.rating)}
        />{" "}
        See the full forecast for{" "}
        <Link href={spotHref(example.spot.id)}>{example.spot.name}</Link>.
      </p>
    </>
  );
}

function LedgerTable({
  title,
  reading,
  ledger: worked,
}: {
  title: string;
  reading: string;
  ledger: Ledger;
}) {
  const s = styles();
  return (
    <table className={s.table()} data-ledger>
      <tbody>
        <tr>
          <th
            scope="row"
            className={s.td({ className: "text-left font-normal" })}
          >
            {title}
          </th>
          <td className={s.td({ className: [s.num(), s.right()] })}>
            {reading}
          </td>
        </tr>
        {worked.lines.map((line) => (
          <tr key={line.what}>
            <th
              scope="row"
              className={s.td({
                className: [
                  "text-left font-normal",
                  line.total ? s.total() : "",
                ],
              })}
            >
              {line.what}
            </th>
            <td
              className={s.td({
                className: [s.num(), s.right(), line.total ? s.total() : ""],
              })}
            >
              {line.figure}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
