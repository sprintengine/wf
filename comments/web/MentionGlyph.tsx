/** The glyph of what a comment names: an activity's track, a spot's wind. */
import { CalendarDays, UserRound } from "lucide-react";
import { ChartGlyph } from "../../shared/web/ChartGlyph";
import {
  lostFound,
  market,
  track,
  wind,
  type GlyphDef,
} from "../../shared/web/glyphSet";
import type { Mentionable } from "../shared/types";

const DRAWN: Partial<Record<Mentionable["kind"], GlyphDef>> = {
  activities: track,
  spots: wind,
  listings: market,
  "lost-found": lostFound,
};

export function MentionGlyph({
  kind,
  size = 16,
  className,
}: {
  kind: Mentionable["kind"];
  size?: number;
  className?: string;
}) {
  const glyph = DRAWN[kind];
  if (glyph)
    return <ChartGlyph glyph={glyph} size={size} className={className} />;
  const Icon = kind === "events" ? CalendarDays : UserRound;
  return (
    <Icon
      size={size}
      strokeWidth={1.75}
      className={className}
      aria-hidden="true"
    />
  );
}
