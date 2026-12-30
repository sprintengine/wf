import type { Units, WaveUnits } from "../force5/src/units";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Layers } from "lucide-react";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import {
  FIELD_NAMES,
  pressField,
  type FieldId,
  type MapField,
} from "../force5/src/mapField";
import MapScales from "./MapScales";
import { ReadingGlyph } from "../shared/web/readingGlyphs";

/**
 * Each field's glyph on its chip, the one the site names it by everywhere
 * (shared/web/readingGlyphs.tsx): lines of wind, waves, the sun and a cloud,
 * and for Tide the tidal depth's own glyph (the water's height over a
 * shelving bed). The chip's word stands beside it.
 */
const ICONS: Record<FieldId, ReactNode> = {
  wind: <ReadingGlyph of="wind" />,
  waves: <ReadingGlyph of="waves" />,
  weather: <ReadingGlyph of="sky" />,
  tide: <ReadingGlyph of="tide" />,
};

/** How long a phone's legend stays, as the map opens and after a field is chosen. */
const KEY_MS = 3200;

/**
 * The Spot finder's map dock, a bar along the whole foot of the map: the hour
 * the map is at. (The full chart chooses its field in its Layers sheet,
 * src/LayersSheet.tsx, and has no dock.) It is as opaque as the page, so the
 * map ends at its edge and no colour of the map's is dimmed under it.
 *
 * The bar is the day's hours alone (src/DayScrub.tsx). What the map is
 * coloured with stands over its right end: the fields' one round button, and
 * the legend (src/MapScales.tsx). Beside the list the legend stays there over
 * the button (`keyStays`); on a phone's map, which has not the room, it stands
 * over the bar's left end for a moment as the map opens and after a field is
 * chosen, then goes.
 *
 * The button is the glyph of the field that is on. Pressing it opens the
 * fields' lit chips (ui/Chip.tsx `lit`) in its place, one above the other,
 * each with its word, at most one on. Choosing one closes them again, and
 * Escape and a press anywhere else close them too. Wind is a first visit's;
 * pressing the chip that is on turns it off, to the plain map with no legend.
 * The page's own round buttons for the map (`side`, the locate button) stand
 * above it.
 *
 * The open chips are one group with one stop on Tab: the arrows walk them,
 * Home and End go to the ends, and Space or Enter presses.
 */
export default function MapDock({
  field,
  offered,
  onField,
  note = null,
  source = null,
  waveUnits = "ft",
  units = "kn",
  onRoom,
  side,
  keyStays = false,
  children,
}: {
  /** The field the map draws. */
  field: MapField;
  /** The wave scale's unit (Settings). */
  waveUnits?: WaveUnits;
  /** The wind scale's unit (Settings). */
  units?: Units;
  /** The fields with a chip: those with a source to draw them. */
  offered: readonly FieldId[];
  onField: (field: MapField) => void;
  /** Why the field draws nothing just now, said quietly in the legend. */
  note?: string | null;
  /** The model the coloured wind is drawn from, by name. */
  source?: string | null;
  /**
   * The room it takes at the map's foot, from its top to the foot of the box
   * it stands in, as it changes: the map keeps what it fits clear of it.
   */
  onRoom?: (px: number) => void;
  /** The page's round buttons for the map, over the bar's right end. */
  side?: ReactNode;
  /** The legend stays, over the fields' button; else it goes after a moment. */
  keyStays?: boolean;
  /** The day's hours, once the page has them. */
  children?: ReactNode;
}) {
  const dock = useRef<HTMLDivElement>(null);
  const room = useRef(onRoom);
  room.current = onRoom;
  useLayoutEffect(() => {
    const el = dock.current;
    const holder = el?.offsetParent;
    if (!el || !holder) return;
    const measure = () => {
      room.current?.(
        Math.round(
          holder.getBoundingClientRect().bottom -
            el.getBoundingClientRect().top,
        ),
      );
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    watch.observe(holder);
    return () => {
      watch.disconnect();
      room.current?.(0);
    };
  }, []);
  /** The chips are open, in the button's place. */
  const [open, setOpen] = useState(false);
  /** The legend over the bar, for a moment as the map opens and after a choice. */
  const [flash, setFlash] = useState(true);
  const flashTimer = useRef(0);
  const showKey = () => {
    setFlash(true);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(false), KEY_MS);
  };
  useEffect(() => {
    showKey();
    return () => window.clearTimeout(flashTimer.current);
  }, []);
  // Not while the chips are open: on a phone they would stand on it.
  const keyOver = keyStays || (!open && flash);

  const chips = useRef<HTMLDivElement>(null);
  const fold = useRef<HTMLButtonElement>(null);
  // Opened, the focus goes to the chip that is on; closed, back to the button.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open === wasOpen.current) return;
    wasOpen.current = open;
    if (open)
      chips.current
        ?.querySelector<HTMLButtonElement>('[tabindex="0"]')
        ?.focus({ preventScroll: true });
    else fold.current?.focus({ preventScroll: true });
  }, [open]);
  // A press anywhere else closes the open chips.
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!dock.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [open]);

  // The chip Tab stops on: the last one the keys were on, else the one on,
  // else the first.
  const [current, setCurrent] = useState<FieldId | null>(null);
  const stop =
    current && offered.includes(current)
      ? current
      : field !== "none" && offered.includes(field)
        ? field
        : offered[0];
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = [
      ...(chips.current?.querySelectorAll<HTMLButtonElement>(
        "[data-map-field]",
      ) ?? []),
    ];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    if (event.key === "Escape") {
      event.preventDefault();
      // The map's own Escape (a spot let go) waits for the next one.
      event.stopPropagation();
      setOpen(false);
      return;
    }
    const last = buttons.length - 1;
    const to =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? at === last
          ? 0
          : at + 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? at === 0
            ? last
            : at - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (to === null) return;
    event.preventDefault();
    event.stopPropagation();
    buttons[to].focus();
  };
  const legend = field !== "none" && keyOver && (
    <div
      className="md-key map-float"
      data-map-key={keyStays ? "stays" : "over"}
      data-map-wall
    >
      <MapScales
        field={field}
        note={note}
        source={source}
        waveUnits={waveUnits}
        units={units}
      />
    </div>
  );
  const chipGroup = (
    <div
      ref={chips}
      className="md-chips map-float"
      data-map-wall
      role="group"
      aria-label="Map layer, one at a time"
      onKeyDown={keys}
    >
      {offered.map((id) => (
        <Chip
          key={id}
          variant="lit"
          glow={id}
          icon={ICONS[id]}
          pressed={field === id}
          title={FIELD_NAMES[id]}
          tabIndex={id === stop ? 0 : -1}
          onFocus={() => setCurrent(id)}
          onClick={() => {
            onField(pressField(field, id));
            setOpen(false);
            showKey();
          }}
          data-map-field={id}
        >
          <span className="md-word">{FIELD_NAMES[id]}</span>
        </Chip>
      ))}
    </div>
  );
  const foldButton = (
    <Button
      ref={fold}
      variant="quiet"
      icon
      className="md-round md-fold map-float"
      data-map-wall
      aria-label={
        field === "none"
          ? "Map layer: none. Choose one"
          : `Map layer: ${FIELD_NAMES[field]}. Choose another`
      }
      aria-expanded={false}
      onClick={() => setOpen(true)}
      data-map-fold={field}
    >
      {field === "none" ? (
        <Layers size={18} strokeWidth={1.75} aria-hidden="true" />
      ) : (
        ICONS[field]
      )}
    </Button>
  );
  return (
    <div
      ref={dock}
      className="map-dock"
      data-map-dock="finder"
      data-field={field}
      data-folded={open ? "open" : "shut"}
      role="group"
      aria-label="Map"
    >
      <div className="md-side">
        {side}
        {keyStays && legend}
        {open ? chipGroup : foldButton}
      </div>
      <div className="md-hours">{children}</div>
      {!keyStays && legend}
    </div>
  );
}
