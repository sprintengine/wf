/**
 * How the conditions were at a spot, from its page: the stars, the wind and
 * the water at an hour of today, beside what we forecast for it, and then the
 * points it earns. The API keeps it with the hour's forecast (points/api).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { RidingSpot, SpotForecast } from "../../../mcp/api/forecast";
import { shoreFacing } from "../../../force5/src/shoreFacing";
import type { Rider } from "../../../force5/src/stars";
import type { Units } from "../../../force5/src/units";
import {
  RATE_BACK_HOURS,
  type Rated,
  type RatingInput,
  type Water,
  type Wind,
} from "../../../points/shared/types";
import { request, said } from "../../../shared/web/http";
import {
  Button,
  Card,
  Chip,
  Dialog,
  Field,
  Pressable,
  Select,
  StarGlyphs,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import { SignInFirst, type AskSignIn } from "../SignInFirst";
import { clock, dublinDate, HOUR, spotRows, windWords } from "../spot";
import { Award } from "./Award";

/** Opens this on a spot's page: /spot/kilcrea?rate */
export const RATE_PARAM = "rate";

const styles = tv({
  slots: {
    card: "grid justify-items-center gap-3",
    stars: "relative",
    presses: "absolute -inset-y-3 inset-x-0 grid grid-cols-5",
    quiet: "m-0 text-body text-ink-muted",
    chips: "flex flex-wrap gap-2",
    error: "m-0 text-body text-warn",
  },
});

const WIND: readonly [Wind, string][] = [
  ["lighter", "Lighter"],
  ["as-forecast", "As forecast"],
  ["stronger", "Stronger"],
];
const WATER: readonly [Water, string][] = [
  ["flat", "Flat"],
  ["choppy", "Choppy"],
  ["waves", "Waves"],
];
const starWords = (n: number) => `${n} ${n === 1 ? "star" : "stars"}`;

export default function RateDialog({
  spot,
  forecast,
  rider,
  units,
  now,
  open,
  onClose,
  addWebcam,
  ...asking
}: {
  spot: RidingSpot;
  forecast: SpotForecast;
  rider: Rider;
  units: Units;
  now: number;
  open: boolean;
  onClose: () => void;
  /** On to a video of it. */
  /** The page that adds a webcam here. */
  addWebcam: string;
} & AskSignIn) {
  const s = styles();
  const { auth } = asking;
  const [at, setAt] = useState<number | null>(null);
  const [stars, setStars] = useState(0);
  const [wind, setWind] = useState<Wind | null>(null);
  const [water, setWater] = useState<Water | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rated, setRated] = useState<Rated | null>(null);
  const session = useRef(auth);
  session.current = auth;

  useEffect(() => {
    if (!open) return;
    setAt(null);
    setStars(0);
    setWind(null);
    setWater(null);
    setError(null);
    setRated(null);
  }, [open]);

  // Today's hours so far, and just after midnight the evening's.
  const rows = useMemo(
    () => spotRows(forecast.hours, now, shoreFacing(spot.id), rider),
    [forecast.hours, now, spot.id, rider],
  );
  const hours = useMemo(() => {
    const last = Math.floor(now / HOUR) * HOUR;
    const all = Array.from(
      { length: RATE_BACK_HOURS },
      (_, i) => last - i * HOUR,
    );
    const today = all.filter((t) => dublinDate(t) === dublinDate(now));
    return today.length >= 6 ? today : all.slice(0, 6);
  }, [now]);
  const hour = at ?? hours[0];
  const row = rows.find(({ time }) => time === hour);
  const forecastWords = [
    row?.rating && starWords(row.rating.stars),
    row?.hour.wind && windWords(row.hour.wind.wind_kn, units),
  ].filter(Boolean);

  const send = () => {
    setBusy(true);
    setError(null);
    const rating: RatingInput = {
      spotId: spot.id,
      at: new Date(hour).toISOString(),
      stars,
      wind,
      water,
    };
    request<Rated>(
      {
        prefix: "/api/points",
        subject: "Your rating",
        getToken: async () => (await session.current?.getToken()) ?? null,
      },
      "POST",
      "/ratings",
      rating,
    )
      .then(setRated, (reason: unknown) => setError(said(reason)))
      .finally(() => setBusy(false));
  };

  const signedIn = Boolean(auth?.signedIn);
  return (
    <Dialog
      open={open}
      title={rated ? "Thanks" : `How was ${spot.name}?`}
      busy={busy}
      onClose={onClose}
      actions={
        rated ? (
          <>
            <Button href={addWebcam}>Add a webcam</Button>
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </>
        ) : signedIn ? (
          <Button variant="primary" disabled={busy || !stars} onClick={send}>
            {busy ? "Sending…" : "Send"}
          </Button>
        ) : undefined
      }
    >
      {rated ? (
        <Award earned={rated.earned} points={rated.points}>
          {`Thanks for rating ${spot.name}`}
        </Award>
      ) : !signedIn ? (
        <SignInFirst {...asking} param={RATE_PARAM}>
          Sign in to rate it
        </SignInFirst>
      ) : (
        <>
          <Select
            aria-label="When"
            value={String(hour)}
            onChange={(event) => setAt(Number(event.target.value))}
          >
            {hours.map((time) => (
              <option key={time} value={time}>
                {dublinDate(time) === dublinDate(now) ? "Today" : "Yesterday"},{" "}
                {clock(time)}
              </option>
            ))}
          </Select>
          <Card className={s.card()}>
            <div
              className={s.stars()}
              role="group"
              aria-label="How good it was"
            >
              <StarGlyphs stars={stars} size={40} rest="faint" label="" />
              <div className={s.presses()}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable
                    key={n}
                    aria-label={starWords(n)}
                    aria-pressed={n === stars}
                    onClick={() => setStars(n)}
                  />
                ))}
              </div>
            </div>
            {forecastWords.length > 0 && (
              <p className={s.quiet()}>
                We forecast {forecastWords.join(" and ")}
              </p>
            )}
          </Card>
          <Choice
            label="The wind was"
            options={WIND}
            value={wind}
            onChange={setWind}
          />
          <Choice
            label="The water was"
            options={WATER}
            value={water}
            onChange={setWater}
          />
          {error !== null && (
            <p className={s.error()} role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </Dialog>
  );
}

/** One of a few, or none: pressed again, it is let go. */
function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly [T, string][];
  value: T | null;
  onChange: (value: T | null) => void;
}) {
  return (
    <Field label={label}>
      <div className={styles().chips()} role="group" aria-label={label}>
        {options.map(([id, words]) => (
          <Chip
            key={id}
            pressed={id === value}
            onClick={() => onChange(id === value ? null : id)}
          >
            {words}
          </Chip>
        ))}
      </div>
    </Field>
  );
}
