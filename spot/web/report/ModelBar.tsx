/**
 * What every model says at the hour read out, held with the days at the top of
 * its graph while the graph is on screen: the wind's over the Wind graph, the
 * waves' over the Waves graph. Each model keeps its place and its width from
 * hour to hour, a dash where it has nothing, so only the figures change.
 */
import { tv } from "../../../ui/tv";

/** An arrow pointing up, turned to a bearing: the wind's, the sea's, the water's. */
export const ARROW = "M0 6V-6M-3.5 -2.5L0 -6.5l3.5 4";
/** The dashes of a global model's line, on the graph and its keys alike. */
export const DASH = "5 3";

const styles = tv({
  slots: {
    root: "flex items-center border-0 border-b border-line p-1 wide:gap-2 wide:p-1.5",
    // The hour and the unit, on a desktop; a phone has them beside the days.
    hour: "grid w-24 shrink-0 gap-0.5 pl-1 font-body text-body font-semibold whitespace-nowrap text-ink tabular-nums max-wide:hidden",
    unit: "text-caption font-normal text-ink-muted",
    // On a phone each is as wide as its name needs, and a share of the rest.
    cell: "grid gap-0.5 rounded-control px-1 py-1 max-slim:px-0.5 max-wide:min-w-10 max-wide:flex-auto wide:min-w-0 wide:flex-1 wide:px-2.5",
    // The one the page's figures are from.
    cellOn: "bg-line",
    name: "flex min-w-0 items-center gap-1.5 font-body text-caption whitespace-nowrap text-ink-2 wide:text-label",
    mark: "h-2 w-4 shrink-0 max-wide:hidden",
    // No say in the width on a phone, so no model moves as the hour does.
    figures:
      "flex h-5 max-wide:w-0 items-center gap-1 font-body text-body font-semibold whitespace-nowrap text-ink tabular-nums wide:gap-1.5 wide:text-prose",
    beside: "text-caption font-medium wide:text-body",
    arrow: "size-3.5 shrink-0 max-wide:hidden",
  },
});

export interface ModelCell {
  id: string;
  name: React.ReactNode;
  /** The model's line as the graph draws it: its hue, or its stroke's class. */
  hue?: string;
  stroke?: string;
  dashed?: boolean;
  /** Its figure at the hour, or null where it has none. */
  figure: string | null;
  /** Its gust or its period, quieter. */
  beside?: string | null;
  /** The way it comes from, in degrees. */
  from?: number | null;
  /** Whether the page's own figures are this model's at the hour. */
  on: boolean;
}

export function ModelBar({
  of,
  hour,
  unit,
  cells,
}: {
  of: "wind" | "waves";
  /** The hour read out: "Now", "Mon 14:00". */
  hour: string;
  unit: string;
  cells: readonly ModelCell[];
}) {
  const s = styles();
  return (
    <div
      className={s.root()}
      role="group"
      aria-label={`${of === "wind" ? "Wind" : "Waves"} from each model, ${hour}`}
      data-model-bar={of}
    >
      <span className={s.hour()}>
        <span data-model-bar-hour>{hour}</span>
        <span className={s.unit()}>{unit}</span>
      </span>
      {cells.map((c) => (
        <div
          key={c.id}
          className={s.cell({ className: c.on ? s.cellOn() : undefined })}
          data-model-reading={c.id}
          data-on={c.on || undefined}
        >
          <span className={s.name()}>
            <svg className={s.mark()} viewBox="0 0 16 8" aria-hidden="true">
              <path
                d="M1 4H15"
                fill="none"
                stroke={c.hue}
                className={c.stroke}
                strokeWidth={2}
                strokeLinecap="round"
                strokeDasharray={c.dashed ? DASH : undefined}
              />
            </svg>
            {c.name}
          </span>
          <span className={s.figures()}>
            <span data-model-figure>{c.figure ?? "–"}</span>
            {c.figure !== null && c.beside && (
              <span
                className={s.beside({
                  className: of === "wind" ? "text-gust-ink" : "text-ink-muted",
                })}
              >
                {c.beside}
              </span>
            )}
            {c.figure !== null && c.from != null && (
              <svg
                className={s.arrow()}
                viewBox="-7 -7 14 14"
                aria-hidden="true"
              >
                <path
                  d={ARROW}
                  transform={`rotate(${c.from + 180})`}
                  className="fill-none stroke-ink-2"
                  strokeWidth={1.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}
