/**
 * One hour's stars worked through line by line, for "How the stars work":
 * whose four numbers rate it, how many stars the steady wind gets, what the
 * gusts and the shore take off, down to the solid stars, or none at all for a
 * gust past too much or a wind the rider never rides. It restates rateHour's
 * arithmetic (force5/src/stars.ts) so every step can be shown with its
 * figures; ledger.test.ts holds the two to the same answer for every wind,
 * gust, shore and agreement, ours and a rider's own, so they cannot drift
 * apart unnoticed. The models' agreement is a line of its own, and takes
 * nothing off; so is the wing, which never moves a star.
 */
import {
  NEVER,
  SHORE_LABEL,
  directionCost,
  gustStars,
  gustsOverLimit,
  rateHour,
  shoreAngle,
  windBand,
  windStars,
  type Agreement,
  type HourRating,
  type Rider,
  type WindBand,
} from "../../force5/src/stars";
import * as starsCopy from "../../copy/stars";
import { say } from "../../copy/fill";

export interface LedgerLine {
  what: string;
  /** The figure, as the page sets it: "−1", "4.6, so 5", "4 solid, 1 outlined". */
  figure: string;
  /** The running total after this line, where it moves. */
  total?: boolean;
}

export interface Ledger {
  lines: LedgerLine[];
  /** The stars the ledger comes to, which rateHour must agree with. */
  stars: number;
  potential: number;
  rating: HourRating;
}

export interface LedgerHour {
  windKn: number;
  gustKn: number | null;
  from: number;
  agreement: Agreement | null;
}

const minus = (value: number) =>
  value === 0 ? starsCopy.noChange : `−${value}`;
const one = (value: number) => value.toFixed(1);
const knots = (value: number) => String(Number(value.toFixed(1)));

/** "11 · 15–22 · 35 kn": the four numbers, as Settings' slider has them. */
export const fourNumbers = (band: WindBand) =>
  `${knots(band.min)} · ${knots(band.sweetLow)}–${knots(band.sweetHigh)} · ${knots(band.max)} kn`;

/** The stars an hour comes to, as the ledger's total says them. */
const totalText = (stars: number, potential: number) =>
  potential > stars
    ? say(starsCopy.starsOf5PotentialTakenOff, {
        stars,
        potential: potential - stars,
      })
    : say(starsCopy.starsOf5, { stars });

/** Null in the dark or without wind, as rateHour is. */
export function ledger(
  hour: LedgerHour,
  facing: number | null,
  rider: Rider,
): Ledger | null {
  const rating = rateHour({ ...hour, daylight: true }, { facing }, rider);
  if (!rating) return null;
  const band = windBand(rider);
  const { windKn, gustKn } = hour;
  const wing = {
    what: starsCopy.suggestedWingSize,
    figure: `${rating.wing.own ?? rating.wing.recommended} m²`,
  };
  const lines: LedgerLine[] = [
    {
      what: rider.custom
        ? starsCopy.yourWindSettings
        : starsCopy.ourWindSettings,
      figure: fourNumbers(band),
    },
  ];
  const none = (line: LedgerLine): Ledger => {
    lines.push(
      line,
      { what: starsCopy.rating, figure: starsCopy.noStars, total: true },
      wing,
    );
    return { lines, stars: 0, potential: 0, rating };
  };

  const angle = facing === null ? null : shoreAngle(hour.from, facing);
  const cost = angle ? directionCost(rider, angle) : 0;
  const shoreLine = (figure: string): LedgerLine => {
    return {
      what: say(starsCopy.windDirectionDirection, {
        direction: SHORE_LABEL[angle!],
      }),
      figure,
    };
  };

  // A wind the rider never rides, offshore always: no stars, not even
  // outlined ones, whatever the wind.
  if (angle && cost >= NEVER) return none(shoreLine(starsCopy.noStars));

  // A gust past too much: no stars, not even outlined ones.
  if (gustsOverLimit(gustKn, rider))
    return none({
      what: say(starsCopy.gustsOfGustsKnOverYour, {
        gusts: one(gustKn!),
        limit: knots(band.max),
      }),
      figure: starsCopy.noStars,
    });

  const wind = windStars(windKn, band);
  const potential = Math.round(wind);
  lines.push({
    what: say(starsCopy.averageWindOfWindKnKn, { windKn: one(windKn) }),
    figure: say(starsCopy.potentialStarS, {
      potential,
      s: potential === 1 ? "" : "s",
    }),
  });

  const gust = gustStars(gustKn, band);
  // A gust so strong it leaves nothing, read lighter or not: no stars.
  if (gust < wind && Math.round(gust) === 0)
    return none({
      what: say(starsCopy.gustsOfGustsKnTooStrong, { gusts: one(gustKn!) }),
      figure: starsCopy.noStars,
    });
  const afterGust = Math.min(
    potential,
    Math.max(0, Math.round(Math.min(wind, gust))),
  );
  lines.push({
    what:
      gustKn === null
        ? starsCopy.noGustForecast
        : say(starsCopy.gustsOfGustKnKn, { gustKn: one(gustKn) }),
    figure: minus(potential - afterGust),
  });

  if (angle) lines.push(shoreLine(minus(cost)));
  else
    lines.push({
      what: starsCopy.weDontKnowWhichWayThis,
      figure: starsCopy.noChange,
    });

  // Context, not a cost: the stars are the one model's own.
  if (hour.agreement === "low")
    lines.push({
      what: starsCopy.theForecastModelsDisagree,
      figure: starsCopy.noChange,
    });
  else if (hour.agreement === "moderate")
    lines.push({
      what: starsCopy.theForecastModelsDifferALittle,
      figure: starsCopy.noChange,
    });

  // Taken off in rateHour's order: the gusts, then the shore.
  const stars = Math.max(0, afterGust - cost);
  lines.push({
    what: starsCopy.rating,
    figure: totalText(stars, potential),
    total: true,
  });
  lines.push(wing);
  return { lines, stars, potential, rating };
}
