/** A session in words, the same on its own page and on the map. */
import type { Board, Period, SessionFigures } from "./types.js";

function length(minutes: number) {
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${minutes % 60}` : String(minutes);
}

/** The session's figures: each one's name, its value and its unit. */
export const sessionFigures = ({
  km,
  minutes,
  topKnots,
  jibes,
}: Pick<SessionFigures, "km" | "minutes" | "topKnots"> &
  Partial<Pick<SessionFigures, "jibes">>) =>
  [
    ["Distance", km.toFixed(1), "km"],
    ["On the water", length(minutes), "min"],
    ...(topKnots === null
      ? []
      : [["Top speed", topKnots.toFixed(1), "kn"] as const]),
    ...(jibes ? [["Jibes", String(jibes), undefined] as const] : []),
  ] as const;

const KM_IN_A_MILE = 1.852;

/** Those, and the average: what the card on the map says. */
export const allFigures = (session: Parameters<typeof sessionFigures>[0]) => {
  const { km, minutes } = session;
  return [
    ...sessionFigures(session),
    ...(minutes > 0
      ? [
          [
            "Average speed",
            (km / KM_IN_A_MILE / (minutes / 60)).toFixed(1),
            "kn",
          ] as const,
        ]
      : []),
  ];
};

/** A session in a line: "1 h 23 min, top 20.4 kn". */
export const sessionLine = ({
  minutes,
  topKnots,
}: Pick<SessionFigures, "minutes" | "topKnots">) =>
  `${length(minutes)} min${topKnots === null ? "" : `, top ${topKnots.toFixed(1)} kn`}`;

/** The speeds each of a track's colours stands for, slowest first: "0–7". */
export const bandSpeeds = (topKnots: number, bands = 3) =>
  Array.from({ length: bands }, (_, i) => {
    const edge = (n: number) => Math.round((topKnots * n) / bands);
    return `${edge(i)}–${edge(i + 1)}${i === bands - 1 ? " kn" : ""}`;
  });

const dayWords = new Intl.DateTimeFormat("en-IE", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** "Tue 29 Dec", of 2026-12-29. */
export const sessionDay = (day: string) =>
  dayWords.format(Date.parse(day)).replace(",", "");

/** A session's name: "Dollymount, Tue 29 Dec". */
export const sessionName = ({
  spotName,
  day,
}: {
  spotName: string | null;
  day: string;
}) => `${spotName ?? "Activity"}, ${sessionDay(day)}`;

/** How long a session has left on the map: "23 hours left". */
export function timeLeft(until: string, now: number): string {
  const minutes = Math.max(1, Math.ceil((Date.parse(until) - now) / 60_000));
  const [n, unit] =
    minutes < 60
      ? [minutes, "minute"]
      : [Math.min(24, Math.round(minutes / 60)), "hour"];
  return `${n} ${unit}${n === 1 ? "" : "s"} left`;
}

/** What each leaderboard is won for, its unit, and its value in digits. */
export const BOARD_WORDS: Record<
  Board,
  { top: string; won: string; unit?: string; digits: number }
> = {
  speed: { top: "for speed", won: "Fastest rider", unit: "kn", digits: 1 },
  distance: {
    top: "for total distance",
    won: "Furthest in total",
    unit: "km",
    digits: 0,
  },
  longest: {
    top: "for distance in one activity",
    won: "Furthest in one activity",
    unit: "km",
    digits: 1,
  },
  jibes: { top: "for jibes", won: "Most jibes", digits: 0 },
};

export const PERIOD_WORDS: Record<Period, string> = {
  month: "This month",
  year: "This year",
  all: "All time",
};

export const placeWords = (place: number) => ["1st", "2nd", "3rd"][place - 1];

const thousands = new Intl.NumberFormat("en-IE");
/** A figure as a leaderboard or a dashboard says it: "1,204", "24.6". */
export const boardValue = (board: Board, value: number) => {
  const { digits } = BOARD_WORDS[board];
  return digits ? value.toFixed(digits) : thousands.format(Math.round(value));
};
/** That, and its unit. */
export const boardFigure = ({
  board,
  value,
}: {
  board: Board;
  value: number;
}) => [boardValue(board, value), BOARD_WORDS[board].unit ?? ""] as const;
