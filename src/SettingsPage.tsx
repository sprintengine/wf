/**
 * Settings, at /settings: everything a rider sets, one setting at a time. At
 * its left is every setting with what it stands at now ("Wind strength, 11 to
 * 35 kn"); beside that list, the chosen one alone, its name large, one line of
 * help and its control. On a phone the list is the first screen and a setting
 * the next, with an arrow back (docs/DESIGN_PRINCIPLES.md, 2027-01-01).
 *
 * Under a setting that moves the stars stands the rider's week at a spot of
 * theirs, a day a disc, rated again as a handle moves: what a setting does
 * is seen, not explained.
 *
 * What is set is kept at once, through src/settingsDraft.ts, in the
 * preferences the stars and every page read. Everyone starts from ours;
 * "Reset to ours" shows once anything the stars or the course are made of
 * differs from it. Notifications and who can find a rider are on their account.
 *
 * A bundle of its own, drawn over the map (src/PagesOverMap.tsx), which it has
 * the wind models and the week from (src/settingsData.ts).
 */
import "./settingsPage.css";
import {
  Suspense,
  lazy,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { ArrowLeft, ChevronRight, Moon, Sun } from "lucide-react";
import { modelEntry, waveModels } from "../force5/src/catalog";
import { WAVE_BLEND, waveLeadOrder } from "../force5/src/waves";
import {
  FORCE5,
  STARS_CHOICES,
  choiceName,
  choiceNote,
} from "../force5/src/lead";
import { MODEL_CATALOG, type ModelAvailability } from "../force5/src/manifests";
import { loadPrefs, savePrefs, type NightHours } from "../force5/src/prefs";
import { DOWNWIND_MAX, UPWIND_MAX } from "../force5/src/rideWedge";
import {
  ESTIMATE_WEIGHT_KG,
  NEVER,
  wingSize,
  type DirectionKey,
  type Rider,
} from "../force5/src/stars";
import {
  UNITS,
  WAVE_UNITS,
  beaufort,
  forceKn,
  type Units,
  type WaveUnits,
} from "../force5/src/units";
import {
  THEME_EVENT,
  chooseTheme,
  themeChoice,
  type ThemeChoice,
} from "../shared/web/theme";
import { FEATURES } from "../shared/web/features";
import {
  CHART_HREF,
  SETTINGS_HREF,
  hasNotifications,
  settingsHref,
} from "../force5/src/siteNav";
import {
  PREFS_EVENT,
  announcePrefs,
  type PrefsChange,
} from "../shared/web/riderSync";
import { useExactTitle } from "../shared/web/usePageTitle";
import { SETTINGS_TITLE } from "../site/shared/pageTitle";
import { SpotFrame } from "../spot/web/Frame";
import { NotificationSettings } from "../spot/web/notifications/NotificationSettings";
import { PrivacySettings } from "../spot/web/riders/PrivacySettings";
import { useReader } from "../spot/web/riders/useSessions";
import { useSettingsData } from "./settingsData";
import { BeaufortGlyph } from "../ui/BeaufortGlyph";
import { Button } from "../ui/Button";
import { Checkbox } from "../ui/Checkbox";
import { Force5 } from "../ui/Force5";
import { ChoiceName, ModelGlyph } from "../shared/web/ModelName";
import { NumberField } from "../ui/NumberField";
import { Segmented } from "../ui/Segmented";
import { SettingChoice, SettingRow, SettingRows } from "../ui/SettingRows";
import {
  WEB_DIRS,
  WEB_R,
  WIND_ENDS,
  WIND_TOP,
  forceTicks,
  knotsOf,
  moveWindEnd,
  offAt,
  polar,
  said,
  shoreLocked,
  shown,
  starRuns,
  stepped,
  unitScale,
  webRadius,
  type UnitScale,
} from "../spot/web/yourStars";
import {
  applyDraft,
  differsFromOurs,
  draftOf,
  draftRider,
  inUnits,
  offWords,
  resetToOurs,
  withBlendModel,
  withDownwind,
  withShore,
  withUpwind,
  type Draft,
} from "./settingsDraft";

const AccountRider = lazy(() => import("../shared/web/AccountRider"));

/** The settings, in the order the list gives them, each with its line of help. */
const PARTS = {
  wind: {
    title: "Wind strength",
    help: "Drag a circle to where the wind gets too light or too strong for you.",
  },
  shore: {
    title: "Wind direction",
    help: "Drag a dot towards the middle to give that wind direction fewer stars.",
  },
  upwind: {
    title: "Riding upwind",
    help: "Drag the circles to where you can ride. The map shows it. It does not change your stars.",
  },
  forecast: {
    title: "Forecast",
    help: "Which forecast your stars come from, and the hours you see.",
  },
  units: { title: "Units", help: "What the wind and the waves are read in." },
  about: { title: "About you", help: "How the site looks, and your weight." },
  notifications: { title: "Notifications", help: "What we tell you about." },
  privacy: { title: "Privacy", help: "What other riders can see." },
} as const;
type PartKey = keyof typeof PARTS;
/** What the rider rides and reads, then what is on their account. */
const PART_GROUPS: readonly { name: string; parts: readonly PartKey[] }[] = [
  {
    name: "Your forecast",
    parts: ["wind", "shore", "upwind", "forecast", "units", "about"],
  },
  {
    name: "Your account",
    parts: [
      ...(hasNotifications(FEATURES) ? (["notifications"] as const) : []),
      ...(FEATURES.sessions ? (["privacy"] as const) : []),
    ],
  },
];
/** The setting an address names (`/settings#wind`), or null for the list. */
const partOf = (hash: string): PartKey | null =>
  PART_GROUPS.flatMap((group) => group.parts).find(
    (key) => `#${key}` === hash,
  ) ?? null;
/** The one a wide screen opens on: what the stars are made of first. */
const OPENS_ON: PartKey = "wind";

/** The five wind directions, onshore first, as the list gives them. */
const SHORE_ORDER: readonly DirectionKey[] = [
  "onshore",
  "crossOn",
  "cross",
  "crossOff",
  "offshore",
];
const DIRECTION_NAME: Record<DirectionKey, string> = {
  onshore: "Onshore",
  crossOn: "Cross-onshore",
  cross: "Cross-shore",
  crossOff: "Cross-offshore",
  offshore: "Offshore",
};
const DIRECTION_LINE: Record<DirectionKey, string> = {
  onshore: "Blows straight onto the beach. Choppy, but it brings you back.",
  crossOn: "Blows in at an angle. The easiest wind to learn in.",
  cross: "Blows along the beach. Good for most riders.",
  crossOff: "Blows out at an angle. You drift away from the beach.",
  offshore: "Blows out to sea. We don't recommend going out in it.",
};
/** The picture's names, at the end of each spoke. */
const DIRECTION_SHORT: Record<DirectionKey, string> = {
  onshore: "onshore",
  crossOn: "cross-on",
  cross: "cross",
  crossOff: "cross-off",
  offshore: "offshore",
};

/** The week shown under a setting that moves the stars. */
export interface SettingsWeek {
  /** The spot's name. */
  spot: string;
  /** The days, by their short names, today first. */
  days: readonly string[];
  /** The most stars each day has for this rider; -1 with no forecast. */
  rate: (rider: Rider) => readonly number[];
}

/** How long after the last change the map and the account hear of it. */
const TELL_MS = 400;

/** The settings as the device has them, each change kept as it is made. */
function useKeptDraft() {
  const [draft, show] = useState<Draft>(() => draftOf(loadPrefs()));
  const telling = useRef<{ timer: number; change: PrefsChange } | null>(null);
  const tell = useRef(() => {
    const due = telling.current;
    telling.current = null;
    if (!due) return;
    window.clearTimeout(due.timer);
    announcePrefs(due.change);
  });
  useEffect(() => tell.current, []);
  useEffect(() => {
    const heard = (event: Event) => {
      if ((event as CustomEvent<PrefsChange>).detail === "account")
        show(draftOf(loadPrefs()));
    };
    window.addEventListener(PREFS_EVENT, heard);
    return () => window.removeEventListener(PREFS_EVENT, heard);
  }, []);
  const keep = (next: Draft) => {
    show(next);
    const was = loadPrefs();
    const prefs = applyDraft(was, next);
    savePrefs(prefs);
    window.clearTimeout(telling.current?.timer);
    telling.current = {
      timer: window.setTimeout(tell.current, TELL_MS),
      // The account has a copy of the stars alone.
      change:
        prefs.starsUpdatedAt !== was.starsUpdatedAt ||
        telling.current?.change === "device"
          ? "device"
          : "settings",
    };
  };
  return [draft, keep] as const;
}

export default function SettingsPage() {
  useExactTitle(SETTINGS_TITLE);
  const { models, week } = useSettingsData();
  const [draft, setDraft] = useKeptDraft();
  const reader = useReader();
  const unit = unitScale(draft.units);
  const id = useId();
  const phone = usePhone();
  const [theme, setTheme] = useThemeChoice();
  // The address says which: a phone with none shows the list, and a wide
  // screen, which has room for both, the wind.
  const [, moved] = useState(0);
  const named = partOf(window.location.hash);
  const part = named ?? (phone ? null : OPENS_ON);
  const pane = useRef<HTMLElement>(null);
  const list = useRef<HTMLElement>(null);
  // On a phone one screen takes the other's place, so the focus goes with it.
  const was = useRef(part);
  useEffect(() => {
    const from = was.current;
    was.current = part;
    if (from === part || !phone) return;
    if (part) pane.current?.querySelector<HTMLElement>("h2")?.focus();
    else
      list.current
        ?.querySelector<HTMLElement>(`[data-go="${from}"]`)
        ?.focus({ preventScroll: true });
  }, [part, phone]);
  // A wide screen changes the setting beside the list, in the same page; on a
  // phone it is the next page, and the browser's own way back is the list.
  const inPlace = (href: string) => (event: MouseEvent) => {
    event.preventDefault();
    window.history.replaceState(window.history.state, "", href);
    moved((n) => n + 1);
  };

  const rider = draftRider(draft, loadPrefs().rider);
  const values = partValues(draft, unit, theme);
  const rail = (
    <nav className="st-rail" aria-label="All settings" ref={list}>
      {PART_GROUPS.filter((group) => group.parts.length).map((group) => (
        <ul key={group.name} aria-label={group.name}>
          {group.parts.map((key) => (
            <li key={key}>
              <a
                className="st-go"
                href={settingsHref(key)}
                data-go={key}
                aria-current={part === key ? "true" : undefined}
                onClick={phone ? undefined : inPlace(settingsHref(key))}
              >
                <span>
                  <b>{PARTS[key].title}</b>
                  <small>{values[key]}</small>
                </span>
                <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      ))}
      {differsFromOurs(draft) && (
        <Button
          variant="quiet"
          size="sm"
          className="st-reset"
          onClick={() => setDraft(resetToOurs(draft))}
        >
          Reset to ours
        </Button>
      )}
    </nav>
  );

  return (
    <SpotFrame back={CHART_HREF}>
      <main className="st" data-settings>
        {(!phone || !part) && (
          <>
            <h1 className="st-title">Settings</h1>
            {rail}
          </>
        )}
        {part && (
          <section
            className="st-pane"
            data-part={part}
            aria-labelledby={`${id}h`}
            ref={pane}
          >
            {phone && (
              <Button
                variant="quiet"
                size="sm"
                className="st-back"
                href={SETTINGS_HREF}
                onClick={inPlace(SETTINGS_HREF)}
              >
                <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
                All settings
              </Button>
            )}
            <h2 className="st-h" id={`${id}h`} tabIndex={-1}>
              {PARTS[part].title}
            </h2>
            <p className="st-help">{PARTS[part].help}</p>
            {part === "about" ? (
              <AboutPart
                draft={draft}
                setDraft={setDraft}
                unit={unit}
                rider={rider}
                theme={theme}
                onTheme={setTheme}
              />
            ) : part === "units" ? (
              <UnitsPart draft={draft} setDraft={setDraft} unit={unit} />
            ) : part === "forecast" ? (
              <ForecastPart draft={draft} setDraft={setDraft} models={models} />
            ) : part === "wind" ? (
              <WindPart draft={draft} setDraft={setDraft} unit={unit} />
            ) : part === "shore" ? (
              <ShorePart draft={draft} setDraft={setDraft} />
            ) : part === "upwind" ? (
              <UpwindPart draft={draft} setDraft={setDraft} />
            ) : part === "notifications" ? (
              <NotificationSettings reader={reader} />
            ) : (
              <PrivacySettings reader={reader} />
            )}
            {week && (part === "wind" || part === "shore") && (
              <WeekCard week={week} rider={rider} />
            )}
          </section>
        )}
      </main>
      {reader.asked && (
        <Suspense fallback={null}>
          <AccountRider />
        </Suspense>
      )}
    </SpotFrame>
  );
}

/** What each setting stands at, in the few words its row in the list has room for. */
function partValues(
  draft: Draft,
  unit: UnitScale,
  theme: ThemeChoice,
): Record<PartKey, string> {
  const { min, max } = draft.custom.wind;
  const never = SHORE_ORDER.filter(
    (key) => draft.custom.direction[key] >= NEVER,
  );
  return {
    about: `${draft.weightKg ?? ESTIMATE_WEIGHT_KG} kg, ${theme === "system" ? "auto" : theme}`,
    units: `${UNIT_NAMES[draft.units]}, ${WAVE_UNIT_NAMES[draft.waveUnits].toLowerCase()}`,
    forecast: choiceName(draft.model),
    wind: unit.force
      ? `${said(min, unit)} to ${shown(max, unit)}`
      : `${shown(min, unit)} to ${said(max, unit)}`,
    shore:
      never.length === 1
        ? `No ${DIRECTION_NAME[never[0]].toLowerCase()}`
        : `No stars in ${never.length} of ${SHORE_ORDER.length}`,
    upwind:
      UP_ANSWERS.find((answer) => answer.into === draft.upwind)?.name ??
      `${draft.upwind}° upwind`,
    notifications: "Replies, events and comments",
    privacy: "Who can find you",
  };
}

/**
 * The rider's next seven days at a spot of theirs, each the most stars it has
 * in its light, in a disc of their colour: rated from the draft, so it moves
 * with a handle.
 */
function WeekCard({ week, rider }: { week: SettingsWeek; rider: Rider }) {
  const key = JSON.stringify(rider.custom ?? null);
  const stars = useMemo(() => week.rate(rider), [week, key]);
  return (
    <section
      className="st-card st-week"
      aria-label={`Your week at ${week.spot}`}
      data-week
    >
      <div className="st-card-head">
        <h3>Your week at {week.spot}</h3>
        <span>Changes as you drag</span>
      </div>
      <ol>
        {week.days.map((day, i) => (
          <li key={day}>
            <span>{day}</span>
            <b
              className={`st-disc is-s${Math.max(0, stars[i])}`}
              data-stars={stars[i]}
            >
              {stars[i] < 0 ? "–" : stars[i]}
              <span className="sr-only">
                {stars[i] < 0
                  ? "no forecast"
                  : stars[i] === 1
                    ? "star"
                    : "stars"}
              </span>
            </b>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The width under which the list is a page of its own (src/settingsPage.css). */
const PHONE_QUERY = "(max-width: 719px)";

function usePhone(): boolean {
  const [phone, setPhone] = useState(
    () => window.matchMedia(PHONE_QUERY).matches,
  );
  useEffect(() => {
    const media = window.matchMedia(PHONE_QUERY);
    const change = () => setPhone(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return phone;
}

type PartProps = { draft: Draft; setDraft: (draft: Draft) => void };

/**
 * A picture with handles in it scrolls the page under a finger, as the
 * page's words do (`touch-action: pan-y` on it, src/settingsPage.css): only a
 * touch that lands on a handle is held for the handle, which a touch-action
 * of its own cannot say inside an SVG in every browser. Its pointer events
 * still come, so the drag is the handle's own as with a mouse.
 */
function useHandleTouch(
  host: { current: SVGElement | null },
  handle: string,
): void {
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const hold = (event: Event) => {
      if ((event.target as Element | null)?.closest?.(handle))
        event.preventDefault();
    };
    el.addEventListener("touchstart", hold, { passive: false });
    return () => el.removeEventListener("touchstart", hold);
  }, [host, handle]);
}

/**
 * A speed as a figure: the number, or in Force the old charts' glyph beside
 * the force (ui/BeaufortGlyph.tsx), `size` px tall.
 */
function Speed({
  kn,
  unit,
  size = 14,
}: {
  kn: number;
  unit: UnitScale;
  size?: number;
}) {
  return unit.force ? (
    <BeaufortGlyph force={beaufort(kn)} size={size} />
  ) : (
    <>{shown(kn, unit)}</>
  );
}

/* ---- about the rider ---- */

const APPEARANCE = [
  {
    value: "light",
    label: (
      <>
        <Sun size={15} strokeWidth={1.75} aria-hidden="true" />
        Light
      </>
    ),
  },
  {
    value: "dark",
    label: (
      <>
        <Moon size={15} strokeWidth={1.75} aria-hidden="true" />
        Dark
      </>
    ),
  },
  { value: "system", label: "Auto" },
] as const;

/** The rider's choice of light, dark or the device's, and how to change it. */
function useThemeChoice(): [ThemeChoice, (next: ThemeChoice) => void] {
  const [choice, setChoice] = useState<ThemeChoice>(themeChoice);
  useEffect(() => {
    const follow = () => setChoice(themeChoice());
    window.addEventListener(THEME_EVENT, follow);
    return () => window.removeEventListener(THEME_EVENT, follow);
  }, []);
  const choose = (next: ThemeChoice) => {
    chooseTheme(next);
    setChoice(next);
  };
  return [choice, choose];
}

/** The winds the card under the weight names a wing for, in knots. */
const WING_WINDS = [12, 16, 20, 25, 30] as const;

/**
 * How the site looks, kept on this device (shared/web/theme.ts) the moment it
 * is pressed (on a phone the top bar has no room for its theme button, so
 * this is the choice there), and the rider's weight, over what it is for: the
 * wing we suggest in each wind.
 */
function AboutPart({
  draft,
  setDraft,
  unit,
  rider,
  theme,
  onTheme,
}: PartProps & {
  unit: UnitScale;
  rider: Rider;
  theme: ThemeChoice;
  onTheme: (next: ThemeChoice) => void;
}) {
  const weight = draft.weightKg ?? ESTIMATE_WEIGHT_KG;
  return (
    <>
      <SettingRows>
        <SettingRow name="Appearance" data-setting="appearance">
          <Segmented
            aria-label="Appearance"
            options={APPEARANCE}
            value={theme}
            onChange={onTheme}
          />
        </SettingRow>
        <SettingRow name="Weight" data-setting="weight">
          <NumberField
            aria-label="Weight"
            value={weight}
            min={40}
            max={140}
            step={5}
            unit="kg"
            valueText={`${weight} kilograms`}
            less="Lighter"
            more="Heavier"
            onChange={(weightKg) => setDraft({ ...draft, weightKg })}
          />
        </SettingRow>
      </SettingRows>
      <section className="st-card st-readings" aria-label="Your wing">
        <div className="st-card-head">
          <h3>Your wing</h3>
          <span>The size we suggest</span>
        </div>
        <ol>
          {WING_WINDS.map((kn) => (
            <li key={kn}>
              <span>{said(kn, unit)}</span>
              <b>
                {wingSize(rider, kn)}
                <small> m²</small>
              </b>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

/* ---- the units ---- */

/** The units by name, as each row's list gives them. */
const UNIT_NAMES = Object.fromEntries(
  UNITS.map((u) => [u.id, u.id === "kn" ? u.name : u.label]),
) as Record<Units, string>;
const WAVE_UNIT_NAMES = Object.fromEntries(
  WAVE_UNITS.map((u) => [u.id, u.name]),
) as Record<WaveUnits, string>;
const HOURS_NAMES: Record<NightHours, string> = {
  show: "Day and night",
  hide: "Daylight only",
};

/** Four winds a rider knows by name, for the card that reads them out. */
const NAMED_WINDS = [
  { name: "Light", kn: 8 },
  { name: "Good", kn: 18 },
  { name: "Strong", kn: 28 },
  { name: "Gale", kn: 36 },
] as const;

/**
 * The units of the wind and the waves, over how they read: four winds in the
 * unit chosen, or in Force the old charts' notation with the knots each force
 * runs over.
 */
function UnitsPart({ draft, setDraft, unit }: PartProps & { unit: UnitScale }) {
  return (
    <>
      <SettingRows>
        <SettingRow name="Wind speed" data-setting="units">
          <SettingChoice<Units>
            name="Wind speed"
            value={draft.units}
            names={UNIT_NAMES}
            onChange={(units) => setDraft(inUnits({ ...draft, units }))}
          />
        </SettingRow>
        <SettingRow name="Wave height" data-setting="wave-units">
          <SettingChoice<WaveUnits>
            name="Wave height"
            value={draft.waveUnits}
            names={WAVE_UNIT_NAMES}
            onChange={(waveUnits) => setDraft({ ...draft, waveUnits })}
          />
        </SettingRow>
      </SettingRows>
      <section className="st-card st-readings" aria-label="How winds read">
        <div className="st-card-head">
          <h3>How winds read</h3>
        </div>
        {unit.force ? (
          <ul className="st-bf-key" aria-label="The forces in knots">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((force) => (
              <li key={force}>
                <BeaufortGlyph force={force} size={16} />
                <small>
                  {forceKn(force, "first")}–{forceKn(force, "last")} kn
                </small>
              </li>
            ))}
          </ul>
        ) : (
          <ol>
            {NAMED_WINDS.map(({ name, kn }) => (
              <li key={name}>
                <span>{name}</span>
                <b>
                  {shown(kn, unit)}
                  <small> {unit.label}</small>
                </b>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}

/* ---- the forecast ---- */

/** The wave model choice's default, Force 5: the finest model at each hour. */
const FINEST_WAVES = "finest";
/** The wave models a rider can pick, in the handover order, finest first. */
const waveChoices = () =>
  waveLeadOrder(null).flatMap((id) => {
    const entry = waveModels().find((m) => m.id === id);
    return entry ? [entry] : [];
  });

/**
 * The hours the forecast shows, the wind's and the waves' models, and the
 * models the spot page compares. A line under a name says only what the
 * control cannot: what the chosen models are.
 */
function ForecastPart({
  draft,
  setDraft,
  models: windModels,
}: PartProps & { models: readonly ModelAvailability[] }) {
  const models = Object.fromEntries(
    STARS_CHOICES.map((id) => [id, choiceName(id)]),
  ) as Record<string, string>;
  const waves = {
    [FINEST_WAVES]: FORCE5,
    ...Object.fromEntries(waveChoices().map((entry) => [entry.id, entry.name])),
    [WAVE_BLEND]: "Blend",
  } as Record<string, string>;
  const waveModel = draft.waveModel ?? FINEST_WAVES;
  return (
    <>
      <SettingRows>
        {/* Everywhere the forecast's hours are drawn: the chart's time,
            the spot page's graph and the spot finder's days
            (shared/web/afterDark.ts). */}
        <SettingRow name="Hours" data-setting="hours">
          <SettingChoice<NightHours>
            name="Hours"
            value={draft.nightHours}
            names={HOURS_NAMES}
            onChange={(nightHours) => setDraft({ ...draft, nightHours })}
          />
        </SettingRow>
        <SettingRow
          name="Model"
          note={choiceNote(draft.model)}
          noteProps={{ "data-model-detail": true }}
          data-setting="model"
        >
          <SettingChoice
            name="Model"
            value={draft.model}
            names={models}
            faces={{ [draft.model]: <ChoiceName id={draft.model} /> }}
            onChange={(model) => setDraft({ ...draft, model })}
          />
        </SettingRow>
        {/* The spot page's waves: one model's own at each hour, the blend
            beside them (spot/web/report/blends.ts). */}
        <SettingRow
          name="Wave model"
          note={
            draft.waveModel === WAVE_BLEND
              ? "The middle value of all the wave forecasts."
              : waveModel !== FINEST_WAVES
                ? `${modelEntry(waveModel)?.detail}, then another model for later days.`
                : "Our version: Met Office for the first 2½ days, then SWAN, IBI and ECMWF."
          }
          noteProps={{ "data-wave-model-detail": true }}
          data-setting="wave-model"
        >
          <SettingChoice
            name="Wave model"
            value={waveModel}
            names={waves}
            faces={{
              [FINEST_WAVES]: <Force5 />,
              ...(draft.waveModel && {
                [draft.waveModel]: (
                  <ChoiceName id={draft.waveModel}>
                    {waves[draft.waveModel]}
                  </ChoiceName>
                ),
              }),
            }}
            onChange={(id) =>
              setDraft({
                ...draft,
                waveModel: id === FINEST_WAVES ? null : id,
              })
            }
            data-wave-model
          />
        </SettingRow>
      </SettingRows>
      <div className="st-compare">
        <h3>Models to compare</h3>
        <BlendPart draft={draft} setDraft={setDraft} models={windModels} />
      </div>
    </>
  );
}

/* ---- the wind ---- */

/** The wind scale's end, in knots: past the highest top a handle can reach. */
const SCALE_TO = 50;
/** A figure under the scale every this many of the rider's unit. */
const TICK: Record<Units, number> = {
  kn: 10,
  mph: 10,
  "km/h": 20,
  "m/s": 5,
  bft: 1,
};
/** The width a run of stars needs to have its count in it, in pixels. */
const RUN_ROOM = 18;
const HANDLES = {
  min: {
    slider: "Too light below",
    label: "Too light",
    field: "Lowest wind",
    less: "Lower the lowest wind",
    more: "Raise the lowest wind",
  },
  max: {
    slider: "Too strong in gusts above",
    label: "Too strong",
    field: "Highest gust",
    less: "Lower the highest gust",
    more: "Raise the highest gust",
  },
} as const;

/** The scale with its two handles, and the same two figures a step at a time. */
function WindPart({ draft, setDraft, unit }: PartProps & { unit: UnitScale }) {
  const move = (key: "min" | "max", kn: number) =>
    setDraft({
      ...draft,
      custom: moveWindEnd(draft.custom, key, kn, draft.units),
    });
  const wind = draft.custom.wind;
  return (
    <>
      <WindRange wind={wind} units={draft.units} unit={unit} onMove={move} />
      <div className="st-ends">
        {WIND_ENDS.map((key) => {
          const value = Number(shown(wind[key], unit));
          return (
            <div key={key} data-end={key}>
              <span>{HANDLES[key].field}</span>
              <NumberField
                aria-label={HANDLES[key].field}
                value={value}
                min={0}
                max={Number(shown(WIND_TOP, unit))}
                unit={unit.force ? undefined : unit.label}
                valueText={said(wind[key], unit)}
                less={HANDLES[key].less}
                more={HANDLES[key].more}
                onChange={(next) =>
                  move(key, stepped(wind[key], next - value, unit))
                }
              />
            </div>
          );
        })}
      </div>
    </>
  );
}

/**
 * One scale: the stars each steady wind has, in their own colours with their
 * counts, and the rider's two ends on it, too light and too strong, which a
 * gust may not pass. Two handles, dragged or moved a step at a time from the
 * keyboard; where they may go, and the sweet spot between them, are
 * yourStars.ts's (`moveWindEnd`), on whole figures of the rider's unit.
 */
function WindRange({
  wind,
  units,
  unit,
  onMove,
}: {
  wind: Draft["custom"]["wind"];
  units: Units;
  unit: UnitScale;
  onMove: (key: "min" | "max", kn: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const words = useRef<Record<"min" | "max", HTMLSpanElement | null>>({
    min: null,
    max: null,
  });
  const [width, setWidth] = useState(0);
  const [wide, setWide] = useState({ min: 60, max: 70 });
  useLayoutEffect(() => {
    const el = host.current!;
    const seen = new ResizeObserver(() => setWidth(el.clientWidth));
    seen.observe(el);
    setWidth(el.clientWidth);
    setWide({
      min: words.current.min?.offsetWidth ?? 60,
      max: words.current.max?.offsetWidth ?? 70,
    });
    return () => seen.disconnect();
  }, []);
  const pc = (kn: number) => (Math.min(kn, SCALE_TO) / SCALE_TO) * 100;
  const x = (kn: number) => (pc(kn) / 100) * width;
  const at = (clientX: number) => {
    const box = host.current!.getBoundingClientRect();
    return ((clientX - box.left) / box.width) * SCALE_TO;
  };
  const ticks = unit.force
    ? forceTicks(0, SCALE_TO).map(({ kn, force }) => ({
        kn,
        label: String(force),
      }))
    : Array.from(
        {
          length: Math.floor((SCALE_TO * unit.perKn) / TICK[units] + 1e-9) + 1,
        },
        (_, i) => ({
          kn: (i * TICK[units]) / unit.perKn,
          label: String(i * TICK[units]),
        }),
      );
  // Each label over its handle, and beside the other where the two are close.
  const apart = (wide.min + wide.max) / 2 + 12;
  const spare = Math.max(0, apart - (x(wind.max) - x(wind.min))) / 2;
  const over = { min: x(wind.min) - spare, max: x(wind.max) + spare };
  // The stars by steady wind, a run of one count at a time, each run from
  // half a knot before its first to half a knot past its last.
  const runs = starRuns(wind, SCALE_TO).filter((r) => r.stars);
  return (
    <div className="st-range" ref={host}>
      <div
        className="st-track"
        data-star-strip
        role="img"
        aria-label={`Your stars for each wind speed: none below ${said(wind.min, unit)}, five from ${said(wind.sweetLow, unit)} to ${said(wind.sweetHigh, unit)}, none past ${said(wind.max - 3, unit)}.`}
      >
        {runs.map((r) => {
          const left = pc(Math.max(0, r.from - 0.5));
          const right = pc(Math.min(SCALE_TO, r.to + 0.5));
          return (
            <i
              key={r.from}
              className={`st-run is-s${r.stars}`}
              data-stars={r.stars}
              style={{ left: `${left}%`, width: `${right - left}%` }}
            >
              {((right - left) / 100) * width >= RUN_ROOM ? r.stars : ""}
            </i>
          );
        })}
      </div>
      {WIND_ENDS.map((key) => {
        const v = wind[key];
        return (
          <span key={key}>
            <span
              className="st-over"
              ref={(el) => {
                words.current[key] = el;
              }}
              style={{ left: over[key] }}
              aria-hidden="true"
            >
              {HANDLES[key].label}
            </span>
            <span
              role="slider"
              tabIndex={0}
              aria-label={HANDLES[key].slider}
              aria-valuemin={2}
              aria-valuemax={WIND_TOP}
              aria-valuenow={v}
              aria-valuetext={said(v, unit)}
              className="st-knob"
              style={{ left: x(v) }}
              onPointerDown={(event) => {
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                event.currentTarget.focus();
              }}
              onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId))
                  onMove(key, knotsOf(at(event.clientX) * unit.perKn, unit));
              }}
              onKeyDown={(event) => {
                const by = (
                  {
                    ArrowLeft: -1,
                    ArrowDown: -1,
                    ArrowRight: 1,
                    ArrowUp: 1,
                    PageDown: -5,
                    PageUp: 5,
                  } as Record<string, number>
                )[event.key];
                if (!by) return;
                event.preventDefault();
                onMove(key, stepped(v, by, unit));
              }}
            >
              <Speed kn={v} unit={unit} size={20} />
            </span>
          </span>
        );
      })}
      <div className="st-ticks" aria-hidden="true">
        {ticks.map((t, i) => (
          <span key={t.kn} style={{ left: `${pc(t.kn)}%` }}>
            {t.label}
            {i === ticks.length - 1 && !unit.force ? ` ${unit.label}` : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---- stars by wind direction ---- */

/** The padlock beside offshore's "No stars": no dot moves it. */
function Lock() {
  return (
    <svg className="st-lock" viewBox="0 0 12 12" aria-hidden="true">
      <rect x="2.5" y="5.5" width="7" height="5" rx="1" />
      <path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" />
    </svg>
  );
}

function ShorePart({ draft, setDraft }: PartProps) {
  const off = draft.custom.direction;
  return (
    <div className="st-shore">
      <ShoreWeb
        off={off}
        onChange={(key, value) => setDraft(withShore(draft, key, value))}
      />
      <ul className="st-dirs">
        {SHORE_ORDER.map((key) => {
          const lock = shoreLocked(key);
          return (
            <li
              key={key}
              data-direction={key}
              className={lock ? "is-locked" : undefined}
            >
              <b>{DIRECTION_NAME[key]}</b>
              <span
                className={`st-cost${off[key] >= NEVER ? " is-never" : ""}`}
              >
                {offWords(off[key])}
                {lock && <Lock />}
              </span>
              <small>{DIRECTION_LINE[key]}</small>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The spokes round the web, clockwise from straight out to sea. */
const SPOKES = WEB_DIRS.flatMap((d) => d.at.map((a) => ({ key: d.key, a })));
/** The ring the shape is drawn round, in the spokes' order round the web. */
const RING = [...SPOKES].sort(
  (p, q) => ((p.a + 360) % 360) - ((q.a + 360) % 360),
);
const f1 = (n: number) => n.toFixed(1);

/**
 * The beach from above, sea up and land down (spot/web/yourStars.ts's web),
 * and a spoke for each way of wind, its arrow pointing the way the wind
 * blows: offshore out over the sea, onshore in over the land. The dot on a
 * spoke is what that wind costs, in whole stars: on the rim nothing, a star
 * a ring, in the middle no stars. Offshore sits in the middle, locked. The two
 * sides are one setting, so a dot moves its mirror. Each dot is a slider for
 * the keyboard.
 */
function ShoreWeb({
  off,
  onChange,
}: {
  off: Record<DirectionKey, number>;
  onChange: (key: DirectionKey, off: number) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  useHandleTouch(svg, "[data-dot]");
  const dragging = useRef<DirectionKey | null>(null);
  const R = WEB_R;
  const at = (event: { clientX: number; clientY: number }) => {
    const el = svg.current!;
    const point = el.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    return point.matrixTransform(el.getScreenCTM()!.inverse());
  };
  const grab =
    (key: DirectionKey) => (event: ReactPointerEvent<SVGGElement>) => {
      event.preventDefault();
      (
        event.currentTarget.closest("[data-dot]") as SVGGElement | null
      )?.focus?.();
      if (shoreLocked(key)) return;
      dragging.current = key;
      svg.current!.setPointerCapture(event.pointerId);
    };
  const move = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragging.current) return;
    const p = at(event);
    onChange(dragging.current, offAt(p.x, p.y));
  };
  const stop = () => {
    dragging.current = null;
  };
  const arrow = (a: number) => {
    const [tx, ty] = polar(a, R + 1);
    const [hx, hy] = polar(a, R + 12);
    const [lx, ly] = polar(a - 3.5, R + 7);
    const [rx, ry] = polar(a + 3.5, R + 7);
    return `M${f1(tx)} ${f1(ty)}L${f1(hx)} ${f1(hy)}M${f1(lx)} ${f1(ly)}L${f1(hx)} ${f1(hy)}L${f1(rx)} ${f1(ry)}`;
  };
  const label = (key: DirectionKey, a: number) => {
    const side = Math.abs(a) === 90;
    // Along the beach: under its dot and the ring round it. Straight out and
    // straight in: centred past the arrow. On a slant: the
    // name beside the arrow, running away from it, so the longer names clear it.
    const slant = !side && a % 180 !== 0;
    const [x, y] = polar(a, side ? R + 10 : slant ? R + 14 : R + 19);
    const out = a > 0 ? 1 : -1;
    return (
      <text
        key={`l${a}`}
        className={`st-web-name${key === "offshore" || key === "crossOff" ? " is-danger" : ""}`}
        x={f1(slant ? x + out * 8 : x)}
        y={f1(side ? 23 : y + 3)}
        textAnchor={side || slant ? (out > 0 ? "start" : "end") : "middle"}
      >
        {DIRECTION_SHORT[key]}
      </text>
    );
  };
  return (
    <svg
      ref={svg}
      className="st-web"
      viewBox="-158 -140 316 284"
      role="group"
      aria-label="Stars by wind direction"
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
      data-direction-web
    >
      <rect className="st-web-sea" x="-158" y="-140" width="316" height="140" />
      <rect className="st-web-land" x="-158" y="0" width="316" height="144" />
      <line className="st-web-beach" x1="-158" x2="158" y1="0" y2="0" />
      <text className="st-web-word" x="-150" y="-128">
        Sea
      </text>
      <text className="st-web-word" x="-150" y="124">
        Land
      </text>
      <circle className="st-web-rim" r={R} />
      {[1, 2, 3, 4].map((n) => (
        <circle key={n} className="st-web-ring" r={webRadius(n)} />
      ))}
      <text className="st-web-step" x="4" y={-R + 12}>
        0★
      </text>
      <text className="st-web-step" x="4" y={f1(-webRadius(2) + 12)}>
        −2★
      </text>
      {SPOKES.map(({ key, a }) => {
        const [x, y] = polar(a, R);
        const danger = key === "offshore" || key === "crossOff";
        return (
          <g key={`s${a}`}>
            <line className="st-web-spoke" x2={f1(x)} y2={f1(y)} />
            <path
              className={`st-web-arrow${danger ? " is-danger" : ""}`}
              d={arrow(a)}
            />
            {label(key, a)}
          </g>
        );
      })}
      <polygon
        className="st-web-shape"
        points={RING.map(({ key, a }) =>
          polar(a, webRadius(off[key])).map(f1).join(","),
        ).join(" ")}
      />
      <circle className="st-web-never" r="12" />
      {SPOKES.map(({ key, a }) => {
        const [x, y] = polar(a, webRadius(off[key]));
        const first = WEB_DIRS.find((d) => d.key === key)!.at[0] === a;
        const never = off[key] >= NEVER;
        const lock = shoreLocked(key);
        const dot = (
          <>
            <circle className="st-dot-hit" cx={f1(x)} cy={f1(y)} r="14" />
            <circle className="st-ring" cx={f1(x)} cy={f1(y)} r="13.5" />
            <circle
              className={`st-dot-face${never ? " is-never" : ""}`}
              cx={f1(x)}
              cy={f1(y)}
              r={lock ? "6.5" : "9.5"}
            />
          </>
        );
        return first ? (
          <g
            key={`d${a}`}
            className={`st-dot${lock ? " is-locked" : ""}`}
            data-dot={key}
            tabIndex={lock ? -1 : 0}
            role="slider"
            aria-label={`${DIRECTION_NAME[key]}: stars taken off`}
            aria-valuemin={0}
            aria-valuemax={NEVER}
            aria-valuenow={off[key]}
            aria-valuetext={offWords(off[key])}
            aria-readonly={lock || undefined}
            onPointerDown={grab(key)}
            onKeyDown={(event) => {
              const to = (
                {
                  ArrowUp: off[key] + 1,
                  ArrowRight: off[key] + 1,
                  ArrowDown: off[key] - 1,
                  ArrowLeft: off[key] - 1,
                  Home: 0,
                  End: NEVER,
                } as Record<string, number>
              )[event.key];
              if (to === undefined) return;
              event.preventDefault();
              onChange(key, to);
            }}
          >
            {dot}
          </g>
        ) : (
          <g
            key={`d${a}`}
            className={`st-dot${lock ? " is-locked" : ""}`}
            data-dot={key}
            aria-hidden="true"
            onPointerDown={grab(key)}
          >
            {dot}
          </g>
        );
      })}
      <text className="st-web-word" x="0" y="138" textAnchor="middle">
        Arrows show which way the wind blows
      </text>
    </svg>
  );
}

/* ---- upwind ---- */

/**
 * The three quick answers, in degrees into the wind past straight across it
 * (force5/src/rideWedge.ts `upwindOf`). The picture's handles fine-tune
 * from there.
 */
const UP_ANSWERS = [
  {
    into: 0,
    name: "Not yet",
    line: "I can ride across the wind without losing ground.",
  },
  {
    into: 5,
    name: "A little",
    line: "I can gain a little ground into the wind.",
  },
  { into: 20, name: "Yes", line: "I can ride upwind with no trouble." },
] as const;

/** The upwind picture's frame: the board at the middle, the wind from the top. */
const UP = { cx: 150, cy: 168, r: 118, vx: -36, vw: 372, vh: 310 };

/**
 * "Can you ride upwind?": the three answers across the top, the chosen one's
 * line under them, then the picture, the width of the part, and the two
 * angles said under it. Degrees into the wind (counted from straight across
 * it) and degrees below across that the course runs to, used in every wind
 * and moving no star. The picture draws them as the loupe will: the no-go
 * hatched into the wind ("Can't ride here"), the two courses ("Ride"), and past
 * the course downwind the drift, where they lose ground. Each angle is set by
 * its handles on the course's edges, dragged round the circle, or a degree
 * at a time from the keyboard on the right-hand one (the owner's ruling of
 * 2026-10-28 took the two sliders away for them).
 */
function UpwindPart({ draft, setDraft }: PartProps) {
  const id = useId().replace(/[^\w-]/g, "");
  const svg = useRef<SVGSVGElement>(null);
  useHandleTouch(svg, "[data-edge]");
  const into = draft.upwind;
  const down = draft.downwind;
  // The latest draft, for a drag that outlives the render it began in.
  const latest = useRef(draft);
  latest.current = draft;
  const { cx, cy, r } = UP;
  const up = 90 - into;
  const deep = 90 + down;
  /** A point `rr` out on a heading `a` degrees off the wind, clockwise from the top. */
  const p = (a: number, rr: number): [number, number] => [
    cx + rr * Math.sin((a * Math.PI) / 180),
    cy - rr * Math.cos((a * Math.PI) / 180),
  ];
  const xy = (a: number, rr: number) =>
    p(a, rr)
      .map((n) => n.toFixed(1))
      .join(" ");
  const sector = (a1: number, a2: number, rr: number) =>
    `M${cx} ${cy}L${xy(a1, rr)}A${rr} ${rr} 0 ${a2 - a1 > 180 ? 1 : 0} 1 ${xy(a2, rr)}Z`;
  /** Dragging an edge: its angle for the pointer, either side. */
  const grab =
    (kind: "into" | "down") => (event: ReactPointerEvent<SVGGElement>) => {
      event.preventDefault();
      const move = (m: PointerEvent) => {
        const box = svg.current?.getBoundingClientRect();
        if (!box) return;
        const k = UP.vw / box.width;
        const x = Math.abs((m.clientX - box.left) * k + UP.vx - cx);
        const y = (m.clientY - box.top) * k - cy;
        // Degrees off the wind, 0 to 180.
        const off = (Math.atan2(x, -y) * 180) / Math.PI;
        setDraft(
          kind === "into"
            ? withUpwind(latest.current, 90 - off)
            : withDownwind(latest.current, off - 90),
        );
      };
      const end = () => {
        removeEventListener("pointermove", move);
        removeEventListener("pointerup", end);
        removeEventListener("pointercancel", end);
      };
      addEventListener("pointermove", move);
      addEventListener("pointerup", end);
      addEventListener("pointercancel", end);
    };
  /** The keys for an angle: a degree, five, or to either end. */
  const keyed = (kind: "into" | "down", event: ReactKeyboardEvent) => {
    const value = kind === "into" ? into : down;
    const max = kind === "into" ? UPWIND_MAX : DOWNWIND_MAX;
    const to = (
      {
        ArrowLeft: value - 1,
        ArrowDown: value - 1,
        ArrowRight: value + 1,
        ArrowUp: value + 1,
        PageDown: value - 5,
        PageUp: value + 5,
        Home: 0,
        End: max,
      } as Record<string, number>
    )[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setDraft(kind === "into" ? withUpwind(draft, to) : withDownwind(draft, to));
  };
  const handle = (side: 1 | -1, kind: "into" | "down") => {
    const [x, y] = p(side * (kind === "into" ? up : deep), r);
    const value = kind === "into" ? into : down;
    // The right-hand handle of each pair is the slider; its mirror is the
    // same angle, for a pointer only.
    const slider =
      side > 0
        ? {
            role: "slider",
            tabIndex: 0,
            "aria-label":
              kind === "into"
                ? "How far upwind you can ride"
                : "How far downwind you will ride",
            "aria-valuemin": 0,
            "aria-valuemax": kind === "into" ? UPWIND_MAX : DOWNWIND_MAX,
            "aria-valuenow": value,
            "aria-valuetext": value
              ? `${value}° ${kind === "into" ? "upwind" : "downwind"}`
              : "straight across the wind",
            onKeyDown: (event: ReactKeyboardEvent) => keyed(kind, event),
          }
        : { "aria-hidden": true };
    return (
      <g
        className={`st-up-edge${kind === "down" ? " is-down" : ""}`}
        data-edge={`${kind}-${side > 0 ? "right" : "left"}`}
        onPointerDown={grab(kind)}
        {...slider}
      >
        <circle cx={x} cy={y} r="18" className="st-up-edge-hit" />
        <circle cx={x} cy={y} r="15" className="st-ring" />
        <circle cx={x} cy={y} r="9" className="st-up-edge-dot" />
      </g>
    );
  };
  const angle = (side: 1 | -1) => {
    const rr = r * 0.82;
    const [x1, y1] = p(side * 90, rr);
    const out: ReactNode[] = [];
    if (into) {
      const [x2, y2] = p(side * up, rr);
      const [lx, ly] = p(side * (up - 9), r + 14);
      out.push(
        <path
          key="ia"
          className="st-up-angle"
          d={`M${x1.toFixed(1)} ${y1.toFixed(1)}A${rr} ${rr} 0 0 ${side > 0 ? 0 : 1} ${x2.toFixed(1)} ${y2.toFixed(1)}`}
        />,
        <text
          key="id"
          className="st-up-deg"
          x={lx}
          y={ly + 4}
          textAnchor={side > 0 ? "start" : "end"}
        >
          {into}°
        </text>,
      );
    }
    if (down) {
      const [x2, y2] = p(side * deep, rr);
      const [lx, ly] = p(side * (deep + 9), r + 14);
      out.push(
        <path
          key="da"
          className="st-up-angle is-down"
          d={`M${x1.toFixed(1)} ${y1.toFixed(1)}A${rr} ${rr} 0 0 ${side > 0 ? 1 : 0} ${x2.toFixed(1)} ${y2.toFixed(1)}`}
        />,
        <text
          key="dd"
          className="st-up-deg is-down"
          x={lx}
          y={ly + 8}
          textAnchor={side > 0 ? "start" : "end"}
        >
          {down}°
        </text>,
      );
    }
    return <g key={`angle${side}`}>{out}</g>;
  };
  /** RIDE in each course: inside it when it is wide, haloed over its edge when not. */
  const rideLabel = (side: 1 | -1) => {
    const wide = deep - up >= 30;
    const [x, y] = p((side * (up + deep)) / 2, wide ? r * 0.6 : r * 0.56);
    return (
      <text
        key={`ride${side}`}
        className={`st-lab is-strong${wide ? "" : " is-halo"}`}
        x={x.toFixed(1)}
        y={(y + (wide ? 3 : -8)).toFixed(1)}
        textAnchor="middle"
      >
        Ride
      </text>
    );
  };
  const answer = UP_ANSWERS.find((a) => a.into === into);
  return (
    <>
      <span className="st-kick st-ask">Can you ride upwind?</span>
      <Segmented<string>
        aria-label="Can you ride upwind?"
        className="st-up-answers"
        options={UP_ANSWERS.map((a) => ({
          value: String(a.into),
          label: <span title={a.line}>{a.name}</span>,
        }))}
        value={answer ? String(answer.into) : ""}
        onChange={(value) => setDraft(withUpwind(draft, Number(value)))}
      />
      <p className="st-answer" data-answer>
        {answer?.line ?? "Set by the circles below."}
      </p>
      <div className="st-up">
        <svg
          ref={svg}
          className="st-up-pic"
          viewBox={`${UP.vx} 0 ${UP.vw} ${UP.vh}`}
          role="group"
          aria-label="Your courses across the wind"
        >
          <defs>
            <pattern
              id={`${id}h`}
              width="5"
              height="5"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line className="st-hatch" x1="0" y1="0" x2="0" y2="5" />
            </pattern>
          </defs>
          <circle className="st-up-face" cx={cx} cy={cy} r={r} />
          <path
            className="st-up-nogo"
            d={sector(-up, up, r)}
            style={{ fill: `url(#${id}h)` }}
          />
          {deep - up > 0.5 ? (
            <>
              <path className="st-up-course" d={sector(up, deep, r)} />
              <path className="st-up-course" d={sector(-deep, -up, r)} />
            </>
          ) : (
            <path
              className="st-up-course"
              d={`M${cx} ${cy}L${xy(up, r)}M${cx} ${cy}L${xy(-up, r)}`}
            />
          )}
          <path className="st-up-drift" d={sector(deep, 360 - deep, r)} />
          <line
            className="st-up-across"
            x1={cx - r - 8}
            x2={cx + r + 8}
            y1={cy}
            y2={cy}
          />
          {/* Clear of the handles' rings, which stand on the line when the
            rider rides straight across. */}
          <text className="st-lab" x={cx + r + 22} y={cy + 3}>
            Across
          </text>
          <text className="st-lab" x={cx - r - 22} y={cy + 3} textAnchor="end">
            Across
          </text>
          <text
            className="st-lab is-strong"
            x={cx}
            y={cy - r * 0.62}
            textAnchor="middle"
          >
            Can&rsquo;t ride here
          </text>
          {rideLabel(1)}
          {rideLabel(-1)}
          <text
            className="st-lab is-strong"
            x={cx}
            y={cy + r * 0.55}
            textAnchor="middle"
          >
            Drift
          </text>
          <text
            className="st-lab"
            x={cx}
            y={cy + r * 0.55 + 14}
            textAnchor="middle"
          >
            You lose ground
          </text>
          {angle(1)}
          {angle(-1)}
          <path className="st-up-wind" d={`M${cx} 6V${cy - r - 12}`} />
          <path
            className="st-up-wind-head"
            d={`M${cx - 6} ${cy - r - 14}L${cx + 6} ${cy - r - 14}L${cx} ${cy - r - 3}Z`}
          />
          <text className="st-lab is-strong" x={cx + 10} y="18">
            Wind
          </text>
          <path
            className="st-up-board"
            d={`M${cx} ${cy - 12}C${cx + 5} ${cy - 4} ${cx + 5} ${cy + 8} ${cx} ${cy + 12}C${cx - 5} ${cy + 8} ${cx - 5} ${cy - 4} ${cx} ${cy - 12}Z`}
          />
          {handle(1, "down")}
          {handle(-1, "down")}
          {handle(1, "into")}
          {handle(-1, "into")}
        </svg>
        <div className="st-angles">
          <div className="st-into" data-upwind>
            <output>{into}°</output>
            <span>upwind</span>
          </div>
          <div className="st-into is-down" data-downwind>
            <output>{down}°</output>
            <span>downwind</span>
          </div>
        </div>
      </div>
    </>
  );
}

/* ---- the models in the blend ---- */

/** The models the blend weighs, each with its colour and its reach. */
function BlendPart({
  draft,
  setDraft,
  models,
}: PartProps & { models: readonly ModelAvailability[] }) {
  const planned = MODEL_CATALOG.filter(
    (entry) => entry.planned && entry.kind === "wind",
  );
  return (
    <ul className="st-models" aria-label="Models to compare">
      {models.map((model) => (
        <li key={model.id}>
          <Checkbox
            data-model-toggle={model.id}
            checked={draft.blendModels.includes(model.id)}
            disabled={!model.available}
            onChange={(event) =>
              setDraft(withBlendModel(draft, model.id, event.target.checked))
            }
          >
            <ModelGlyph id={model.id} className="st-mark" />
            {model.entry.name}
            <small>{model.available ? model.entry.detail : "no data"}</small>
          </Checkbox>
        </li>
      ))}
      {planned.map((entry) => (
        <li key={entry.id}>
          <Checkbox disabled checked={false} readOnly>
            <ModelGlyph id={entry.id} className="st-mark" />
            {entry.name}
            <small>coming</small>
          </Checkbox>
        </li>
      ))}
    </ul>
  );
}
