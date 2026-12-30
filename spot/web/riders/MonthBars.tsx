/** The distance ridden in each of the last twelve months, as bars. */
import { useState } from "react";
import { Card, Figure, Heading } from "../../../ui";
import { tv } from "../../../ui/tv";
import type { Month } from "./totals";

const styles = tv({
  slots: {
    card: "grid content-between gap-4",
    plot: "m-0 flex h-40 list-none items-end gap-0.5 border-0 border-b border-line p-0",
    // The whole column is what a pointer finds, however short its bar.
    column: "flex h-full min-w-0 flex-1 items-end justify-center",
    bar: "w-full max-w-7 origin-bottom rounded-t-sm bg-ink-muted motion-safe:animate-rise",
    names: "mt-1.5 flex gap-0.5 text-caption text-ink-muted",
    name: "min-w-0 flex-1 text-center",
    hidden: "sr-only",
  },
  variants: { shown: { true: { bar: "bg-chart-magenta", name: "text-ink" } } },
});

const names = (month: string, style: "short" | "long") =>
  new Intl.DateTimeFormat("en-IE", {
    month: style,
    ...(style === "long" ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(Date.parse(`${month}-01`));

export function MonthBars({ months }: { months: readonly Month[] }) {
  const [over, setOver] = useState<number | null>(null);
  const shown = over ?? months.length - 1;
  const most = Math.max(...months.map((m) => m.km), 1);
  const s = styles();
  const { month, km, sessions } = months[shown];
  return (
    <Card className={s.card()}>
      <Heading
        level="card"
        as="h2"
        aside={
          <span aria-hidden="true">
            {names(month, "long")}, {sessions}{" "}
            {sessions === 1 ? "activity" : "activities"}{" "}
            <Figure size="sm" value={km.toFixed(0)} unit="km" />
          </span>
        }
      >
        Distance by month
      </Heading>
      <div onPointerLeave={() => setOver(null)}>
        <ul className={s.plot()}>
          {months.map((m, i) => (
            <li
              key={m.month}
              className={s.column()}
              onPointerEnter={() => setOver(i)}
              onPointerDown={() => setOver(i)}
            >
              <span className={s.hidden()}>
                {names(m.month, "long")}: {m.km.toFixed(0)} km
              </span>
              {m.km > 0 && (
                <span
                  className={styles({ shown: i === shown }).bar()}
                  style={{
                    height: `max(4px, ${(m.km / most) * 100}%)`,
                    animationDelay: `${i * 25}ms`,
                  }}
                />
              )}
            </li>
          ))}
        </ul>
        <div className={s.names()} aria-hidden="true">
          {months.map((m, i) => (
            <span
              key={m.month}
              className={styles({ shown: i === shown }).name()}
            >
              {names(m.month, "short").slice(0, 1)}
            </span>
          ))}
        </div>
      </div>
    </Card>
  );
}
