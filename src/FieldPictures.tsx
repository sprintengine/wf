import { Button } from "../ui/Button";
import { Pressable } from "../ui/Pressable";
import { tv } from "../ui/tv";
import { SKY_STOPS, WAVE_STOPS } from "../force5/src/fieldStops";
import {
  FIELD_NAMES,
  type FieldId,
  type MapField,
} from "../force5/src/mapField";
import { windCss } from "../force5/src/windCss";

/*
 * What colours the map, chosen by its colours: a small picture for each field
 * the map can draw, a band of the field's own colours over its name, two by
 * two, the chosen one edged in ink. With Off the map has no colours. The bands are the map's own (the wind's scale at four winds, the
 * waves' and the sky's stops, the tidal depth from edge to deep), so the
 * picture is what the sea turns to.
 */
const styles = tv({
  slots: {
    head: "flex min-h-8 items-center justify-between font-body text-body text-ink-muted",
    grid: "grid grid-cols-2 gap-2 pb-2",
    picture: [
      "block overflow-hidden rounded-surface bg-well text-center",
      "border-2 border-transparent hover:bg-sunken aria-pressed:border-ink",
    ],
    bands: "flex h-8",
    band: "flex-1",
    name: "block py-2 font-body text-body font-semibold text-ink",
  },
});

const token = (name: string) => `var(${name})`;
const BANDS: Record<FieldId, readonly string[]> = {
  wind: [7, 12, 18, 26].map(windCss),
  waves: WAVE_STOPS.slice(1, 5).map((stop) => token(stop.token)),
  weather: SKY_STOPS.slice(0, 4).map((stop) => token(stop.token)),
  tide: [
    "--map-foil-dry",
    "--map-foil-shallow",
    "--map-foil-enough",
    "--map-foil-deep",
  ].map(token),
};

export default function FieldPictures({
  field,
  offered,
  onField,
}: {
  /** The field the map draws, and the fields with a source to draw them. */
  field: MapField;
  offered: readonly FieldId[];
  onField: (field: MapField) => void;
}) {
  const s = styles();
  return (
    <div role="group" aria-label="Colour the sea by">
      <div className={s.head()}>
        <span aria-hidden="true">Colour the sea by</span>
        <Button
          variant="quiet"
          size="sm"
          className="-mr-2.5"
          pressed={field === "none"}
          onClick={() => onField("none")}
        >
          Off
        </Button>
      </div>
      <div className={s.grid()}>
        {offered.map((id) => (
          <Pressable
            key={id}
            className={s.picture()}
            aria-pressed={field === id}
            onClick={() => onField(id)}
            data-field-picture={id}
          >
            <span className={s.bands()} aria-hidden="true">
              {BANDS[id].map((colour) => (
                <i
                  key={colour}
                  className={s.band()}
                  style={{ background: colour }}
                />
              ))}
            </span>
            <span className={s.name()}>{FIELD_NAMES[id]}</span>
          </Pressable>
        ))}
      </div>
    </div>
  );
}
