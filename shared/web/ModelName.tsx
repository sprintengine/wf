import type { ReactNode } from "react";
import { modelHue } from "../../force5/src/catalog";
import { BLEND_MODEL, modelName } from "../../force5/src/lead";
import { ChartGlyph } from "./ChartGlyph";
import {
  blend,
  gridEcmwf,
  gridGfs,
  gridHarmonie,
  gridIbi,
  gridIcon,
  gridMetOffice,
  gridSwan,
  model as anyModel,
  type GlyphDef,
} from "./glyphSet";

/** Each forecast's mark, and the colour of a wave model's line (ui/theme.css). */
const MARKS: Record<string, { glyph: GlyphDef; hue?: string }> = {
  [BLEND_MODEL]: { glyph: blend },
  harmonie: { glyph: gridHarmonie },
  "icon-eu": { glyph: gridIcon },
  ecmwf: { glyph: gridEcmwf },
  gfs: { glyph: gridGfs },
  "met-office-wave": {
    glyph: gridMetOffice,
    hue: "var(--color-wave-met-office)",
  },
  "mi-swan": { glyph: gridSwan, hue: "var(--color-wave-swan)" },
  "ibi-wave": { glyph: gridIbi, hue: "var(--color-wave-ibi)" },
  "gfs-wave": { glyph: gridGfs, hue: "var(--color-wave-gfs)" },
  "ecmwf-wave": { glyph: gridEcmwf, hue: "var(--color-wave-ecmwf)" },
};

/** A forecast's mark in its line's colour: ours, not the weather service's logo. */
export function ModelGlyph({
  id,
  size = 14,
  className = "",
}: {
  id: string;
  size?: number;
  className?: string;
}) {
  const mark = MARKS[id];
  return (
    <ChartGlyph
      glyph={mark?.glyph ?? anyModel}
      wind={mark?.hue ?? modelHue(id).wind}
      size={size}
      className={`shrink-0 ${className}`}
    />
  );
}

/** A forecast's mark and name, where a rider picks or reads it; `children` is another name for it. */
export function ModelName({
  id,
  children,
}: {
  id: string;
  children?: ReactNode;
}) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <ModelGlyph id={id} className="self-center" />
      {children ?? modelName(id)}
    </span>
  );
}
