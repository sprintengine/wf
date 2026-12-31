/**
 * A row of patches in small coloured squares, a name and a note under each:
 * the picture that every part of Our model, explained is drawn in. A patch's
 * share of the width means something (days), or they are all alike.
 */
import type { ReactNode } from "react";
import { tv } from "../../../ui/tv";
import { useWidth } from "../useWidth";

export const patchStyles = tv({
  slots: {
    row: "grid gap-1.5",
    title: "font-body text-body font-medium text-ink-2",
    parts: "flex gap-1.5",
    part: "grid content-start gap-1",
    strip: "block w-0 min-w-full rounded-mark",
    name: "font-body text-label font-medium text-ink max-wide:text-caption",
    note: "font-body text-label text-ink-muted tabular-nums max-wide:text-caption",
  },
  variants: {
    // Names that may break over two lines, so the shares are kept to.
    wraps: { true: { part: "min-w-0" }, false: { part: "min-w-max" } },
  },
  defaultVariants: { wraps: false },
});

/** The stars' squares, by how many: written out whole for the theme's scan. */
export const PINK = [
  "fill-well",
  "fill-stars-1",
  "fill-stars-2",
  "fill-stars-3",
  "fill-stars-4",
  "fill-stars-5",
] as const;
export const GREEN = [
  "fill-well",
  "fill-wave-stars-1",
  "fill-wave-stars-2",
  "fill-wave-stars-3",
  "fill-wave-stars-4",
  "fill-wave-stars-5",
] as const;

export interface Patch {
  name: string;
  note: string;
  /** Its part of the width, against the others'. */
  share: number;
  /** The side of its squares, in pixels. */
  cell: number;
  /** A square's colour, from where it is in the patch: 0 to 1 each way, up. */
  fill: (x: number, y: number) => string;
  /** A small drawing over the patch. */
  mark?: ReactNode;
}

export function Patches({
  title,
  patches,
  high = 56,
  wraps,
}: {
  title?: string;
  patches: readonly Patch[];
  high?: number;
  wraps?: boolean;
}) {
  const s = patchStyles({ wraps });
  const [ref, width] = useWidth<HTMLDivElement>(700, 200);
  const all = patches.reduce((sum, patch) => sum + patch.share, 0);
  return (
    <div className={s.row()} ref={ref}>
      {title && <span className={s.title()}>{title}</span>}
      <div className={s.parts()}>
        {patches.map((patch) => {
          const wide = (patch.share / all) * width;
          const cols = Math.max(1, Math.round(wide / patch.cell));
          const rows = Math.max(1, Math.round(high / patch.cell));
          const [w, h] = [wide / cols, high / rows];
          // One path for each colour, however many squares it has.
          const paths = new Map<string, string>();
          for (let c = 0; c < cols; c++)
            for (let r = 0; r < rows; r++) {
              const fill = patch.fill((c + 0.5) / cols, 1 - (r + 0.5) / rows);
              paths.set(
                fill,
                `${paths.get(fill) ?? ""}M${(c * w).toFixed(1)} ${(r * h).toFixed(1)}h${(w - 0.7).toFixed(1)}v${(h - 0.7).toFixed(1)}h${(0.7 - w).toFixed(1)}z`,
              );
            }
          return (
            <div
              key={patch.name}
              className={s.part()}
              style={{ flex: `${patch.share} 1 0` }}
              data-patch={patch.name}
            >
              {patch.mark}
              <svg
                className={s.strip()}
                height={high}
                viewBox={`0 0 ${wide.toFixed(1)} ${high}`}
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {[...paths].map(([fill, d]) => (
                  <path key={fill} className={fill} d={d} />
                ))}
              </svg>
              <span className={s.name()}>{patch.name}</span>
              <span className={s.note()}>{patch.note}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
