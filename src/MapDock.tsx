import type { WaveUnits } from "../force5/src/units";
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

/** Under this width the chips fold into one button, so the hours keep the row. */
const FOLD_UNDER = 520;
/** The widths the row's parts take: the chips, the least of the hours, a legend. */
const CHIPS_W = 236;
const HOURS_W = 260;
const LEGEND_W = { one: 262, two: 452 };
/** How long the legend stays after a field is chosen, where it has no room in the row. */
const KEY_MS = 3200;

/**
 * The Spot finder's map dock, one row floating on the map's foot: what the
 * map is coloured with, when, and what the colours mean. (The full chart
 * chooses its field in its Layers sheet, src/LayersSheet.tsx, and has no
 * dock.) Each part is its own pill that the map shows through a little.
 *
 * At the left the fields' lit chips (ui/Chip.tsx `lit`), at most one on: each
 * is its glyph, and the one that is on has its word beside it. In the middle,
 * where the page has one, the strip of hours (src/TimeStrip.tsx). At the
 * right the legend (src/MapScales.tsx), where the row has room for it; where
 * it has not, the legend stands over the row for a moment after a field is
 * chosen, and while the pointer or the focus is on the chips. Tide, the
 * shallows coloured by their depth at the hour, is a first visit's; pressing
 * the chip that is on turns it off, to the plain map with no legend.
 *
 * On a narrow dock (a phone) the chips fold into one round button, the glyph
 * of the field that is on, so the hours keep the row. Pressing it opens the
 * chips along the row in the hours' place, each with its word, and the
 * legend over them; choosing one closes them again, and so do Escape and a
 * press anywhere else.
 *
 * The chips are one group with one stop on Tab: the arrows walk them, Home
 * and End go to the ends, Space or Enter presses, and Escape turns the field
 * off (or, folded, closes the chips).
 */
export default function MapDock({
  field,
  offered,
  onField,
  note = null,
  waveUnits = "ft",
  onRoom,
  children,
}: {
  /** The field the map draws. */
  field: MapField;
  /** The wave scale's unit (Settings). */
  waveUnits?: WaveUnits;
  /** The fields with a chip: those with a source to draw them. */
  offered: readonly FieldId[];
  onField: (field: MapField) => void;
  /** Why the field draws nothing just now, said quietly in the legend. */
  note?: string | null;
  /**
   * The room it takes at the map's foot, from its top to the foot of the box
   * it stands in, as it changes: the map keeps what it fits clear of it.
   */
  onRoom?: (px: number) => void;
  /** The strip of hours, where the page has one. */
  children?: ReactNode;
}) {
  const dock = useRef<HTMLDivElement>(null);
  const room = useRef(onRoom);
  room.current = onRoom;
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = dock.current;
    const holder = el?.offsetParent;
    if (!el || !holder) return;
    const measure = () => {
      setWidth(el.clientWidth);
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
  const folded = width > 0 && width < FOLD_UNDER;
  // The legend has the row's right end where the hours keep their least
  // beside it; Weather's is two ramps wide.
  const inRow =
    width >=
    CHIPS_W + HOURS_W + (field === "weather" ? LEGEND_W.two : LEGEND_W.one);

  /** Folded, the chips are open along the row. */
  const [open, setOpen] = useState(false);
  /** The legend over the row: for a moment after a choice, or while the chips are pointed at. */
  const [flash, setFlash] = useState(false);
  const [pointed, setPointed] = useState(false);
  const flashTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);
  const showKey = () => {
    setFlash(true);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(false), KEY_MS);
  };
  if (!folded && open) setOpen(false);
  const chipsShown = !folded || open;
  const keyOver = !inRow && (flash || pointed || (folded && open));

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
    else if (folded) fold.current?.focus({ preventScroll: true });
  }, [open, folded]);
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
      if (folded) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        return;
      }
      if (field === "none") return;
      event.preventDefault();
      // The map's own Escape (a spot let go) waits for the next one.
      event.stopPropagation();
      onField("none");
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
  const legend = field !== "none" && (inRow || keyOver) && (
    <div
      className="md-key map-float"
      data-map-key={inRow ? "row" : "over"}
      data-map-wall
    >
      <MapScales field={field} note={note} waveUnits={waveUnits} />
    </div>
  );
  return (
    <div
      ref={dock}
      className="map-dock"
      data-map-dock="finder"
      data-field={field}
      data-folded={folded ? (open ? "open" : "shut") : undefined}
      role="group"
      aria-label="Map"
    >
      {chipsShown ? (
        <div
          ref={chips}
          className="md-chips map-float"
          role="group"
          aria-label="Map layer, one at a time"
          onKeyDown={keys}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") setPointed(true);
          }}
          onPointerLeave={() => setPointed(false)}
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
      ) : (
        <Button
          ref={fold}
          variant="quiet"
          icon
          className="md-fold map-float"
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
      )}
      {/* The hours stay mounted under the open chips: the strip keeps its place. */}
      <div className="md-hours" hidden={folded && open}>
        {children}
      </div>
      {legend}
    </div>
  );
}
