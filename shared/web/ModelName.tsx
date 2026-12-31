import type { ReactNode } from "react";
import { modelHue } from "../../force5/src/catalog";
import {
  BLEND_MODEL,
  DEFAULT_MODEL,
  HARMONIE_ALONE,
  choiceName,
} from "../../force5/src/lead";
import { Force5 } from "../../ui/Force5";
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
  [HARMONIE_ALONE]: { glyph: gridHarmonie, hue: modelHue("harmonie").wind },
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

/**
 * What a rider picks or has picked: a forecast's mark and name, and Force 5 in
 * its own lettering. `children` is another name for it.
 */
export function ChoiceName({
  id,
  children,
}: {
  id: string;
  children?: ReactNode;
}) {
  if (id === DEFAULT_MODEL)
    // In a span of the text's own face, so its baseline is its neighbours'.
    return (
      <span>
        <Force5 />
      </span>
    );
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <ModelGlyph id={id} className="self-center" />
      {children ?? choiceName(id)}
    </span>
  );
}
