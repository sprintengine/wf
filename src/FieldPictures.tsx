import { Button } from "../ui/Button";
import { Pressable } from "../ui/Pressable";
import { tv } from "../ui/tv";
import {
  FIELD_NAMES,
  type FieldId,
  type MapField,
} from "../force5/src/mapField";
import tideDark from "./layer-pictures/tide-dark.webp";
import tideLight from "./layer-pictures/tide-light.webp";
import wavesDark from "./layer-pictures/waves-dark.webp";
import wavesLight from "./layer-pictures/waves-light.webp";
import weatherDark from "./layer-pictures/weather-dark.webp";
import weatherLight from "./layer-pictures/weather-light.webp";
import windDark from "./layer-pictures/wind-dark.webp";
import windLight from "./layer-pictures/wind-light.webp";

/*
 * What colours the map, chosen by its picture: a small map for each field the
 * chart can draw, over its name, two by two, the chosen one edged in ink. With
 * Off the map has no colours. Each is the chart itself with that field on, in
 * the theme the page is in: the wind, the waves and the sky over Ireland and
 * the sea to its west, and the tidal depth close in on an estuary, since it
 * draws nothing from further out. They are of one day, not of now
 * (scripts/layer-pictures.mjs takes them).
 */
const styles = tv({
  slots: {
    head: "flex min-h-8 items-center justify-between font-body text-body text-ink-muted",
    grid: "grid grid-cols-2 gap-2 pb-2",
    picture: [
      "block overflow-hidden rounded-surface bg-well text-center",
      "border-2 border-transparent hover:bg-sunken aria-pressed:border-ink",
    ],
    map: "aspect-video w-full object-cover",
    name: "block py-2 font-body text-body font-semibold text-ink",
  },
});

const MAPS: Record<FieldId, { light: string; dark: string }> = {
  wind: { light: windLight, dark: windDark },
  waves: { light: wavesLight, dark: wavesDark },
  weather: { light: weatherLight, dark: weatherDark },
  tide: { light: tideLight, dark: tideDark },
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
            {/* Lazy, so that the other theme's is never fetched. */}
            <img
              className={s.map({ className: "block dark:hidden" })}
              src={MAPS[id].light}
              alt=""
              loading="lazy"
            />
            <img
              className={s.map({ className: "hidden dark:block" })}
              src={MAPS[id].dark}
              alt=""
              loading="lazy"
            />
            <span className={s.name()}>{FIELD_NAMES[id]}</span>
          </Pressable>
        ))}
      </div>
    </div>
  );
}
