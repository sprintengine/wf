// Which one model an hour's stars come from.
//
// The ruling of 19 October 2026: the stars come from one model, the rider's
// choice, never from a blend of several. Since 23 October 2026 that choice is
// the one model the rider picks to see: every spot's wind is from it, and the
// stars rate it (HARMONIE unless they pick another). The maps draw a model of
// their own since 30 December 2026 (force5/src/chartModel.ts). Past the end of its run ECMWF takes over, on its own and with no
// setting for it, because ECMWF runs fifteen days and HARMONIE some two and a
// half; ECMWF itself has nothing to hand over to. Every hour is rated from
// the first of those two that reaches it, on its own wind, gust and
// direction; an hour neither reaches has no stars. Where the handover falls is
// still marked, quietly, on the hours. The other models stay on the page as
// context — the blend, the agreement, the range, the faint ticks — and never
// move a star.
//
// The ruling of 4 November 2026 adds one choice that is no model: the blend
// (`BLEND_MODEL`). A rider who picks it has every hour rated from the blend
// of every model that reaches it, each model's own wind, gust and direction
// weighted as the chart's blend weights it (force5/src/windBlend.ts). It
// reaches as far as any model does, so it hands over to nothing. The default
// stays HARMONIE, then ECMWF.
//
// Since 31 December 2026 the default is called Force 5 where a rider picks it,
// and HARMONIE is a choice of its own beside it (`HARMONIE_ALONE`), which hands
// over to nothing: past its run an hour has no wind and no stars.
//
// Plain data and arithmetic with no imports beyond the catalogue, so the map,
// the dock, the spot page, the forecast server (mcp/api, compiled on its own),
// the alerts and the app all read the same rule.
import { MODEL_CATALOG } from "./catalog.js";

/**
 * The model that rates an hour, and the one that takes over where its run
 * ends: always `leadFor` a chosen model, never a choice of its own.
 */
export interface StarsFrom {
  model: string;
  then: string;
}

/** What the rider has chosen: the one model they see, and so the one the stars rate. */
export interface StarsChoice {
  model: string;
}

/**
 * The choice a rider starts on, Force 5: HARMONIE, Met Éireann's 2 km model,
 * then ECMWF. It is stored and published under the model that leads it.
 */
export const DEFAULT_MODEL = "harmonie";

/** HARMONIE and nothing after it, as a choice: not a model's id, but a rider's. */
export const HARMONIE_ALONE = "harmonie-only";

/**
 * Force 5's model in Britain, where HARMONIE's published area does not reach:
 * the Met Office's 2 km UKV. It gives a wind at Britain's places alone
 * (force5/ingest/fetch_ukv.py), so standing between HARMONIE and ECMWF it rates
 * every British hour of its run and never an Irish one. No choice of its own.
 */
export const BRITISH_MODEL = "ukv";

/** The model that takes over past the end of any other's run: ECMWF, fifteen days. */
export const FALLBACK_MODEL = "ecmwf";

/**
 * The models to rate an hour from for a choice: its model, then ECMWF past its
 * run. The blend reaches as far as any model, so it is its own fallback, and
 * HARMONIE alone has none.
 */
export const leadFor = (choice: string): StarsFrom =>
  choice === HARMONIE_ALONE
    ? { model: DEFAULT_MODEL, then: DEFAULT_MODEL }
    : {
        model: choice,
        then: choice === BLEND_MODEL ? BLEND_MODEL : FALLBACK_MODEL,
      };

/**
 * The blend as a choice: no model's own, but every model's (`STARS_MODELS`)
 * weighted together at each hour (force5/src/windBlend.ts `blendHour`).
 */
export const BLEND_MODEL = "blend";

/** HARMONIE while it reaches the hour, then ECMWF. */
export const DEFAULT_STARS_FROM: StarsFrom = Object.freeze(
  leadFor(DEFAULT_MODEL),
);

/**
 * The models a rider can pick: every published wind model that is one
 * forecast rather than an ensemble's members.
 */
export const STARS_MODELS: readonly string[] = MODEL_CATALOG.filter(
  (entry) =>
    entry.kind === "wind" &&
    !entry.planned &&
    !entry.retired &&
    !entry.ensemble,
).map((entry) => entry.id);

export const isStarsModel = (id: unknown): id is string =>
  typeof id === "string" && STARS_MODELS.includes(id);

/**
 * What a rider can pick to see and rate, in the order every picker has: Force
 * 5, HARMONIE alone, each other model, then the blend of them all.
 */
export const STARS_CHOICES: readonly string[] = [
  DEFAULT_MODEL,
  HARMONIE_ALONE,
  ...STARS_MODELS.filter((id) => id !== DEFAULT_MODEL),
  BLEND_MODEL,
];

export const isStarsChoice = (id: unknown): id is string =>
  typeof id === "string" && STARS_CHOICES.includes(id);

/** The model's name as the site prints it: "HARMONIE", "ECMWF", "GFS", "Blend". */
export const modelName = (id: string): string =>
  id === BLEND_MODEL
    ? "Blend"
    : (MODEL_CATALOG.find((entry) => entry.id === id)?.name ??
      id.toUpperCase());

/** The site's own version of the forecast: the name of the default choice alone. */
export const FORCE5 = "Force 5";

/**
 * What a choice is called where a rider picks or reads it. An hour or a line
 * that is one model's keeps that model's own name (`modelName`).
 */
export const choiceName = (choice: string): string =>
  choice === DEFAULT_MODEL
    ? FORCE5
    : choice === HARMONIE_ALONE
      ? modelName(DEFAULT_MODEL)
      : modelName(choice);

/** The line under a choice: what it is made of, and how far it reaches; at a British place, there. */
export const choiceNote = (choice: string, british = false): string => {
  const detail = MODEL_CATALOG.find((entry) => entry.id === choice)?.detail;
  const then = modelName(FALLBACK_MODEL);
  if (british && choice === DEFAULT_MODEL)
    return `Our version: the Met Office’s ${modelName(BRITISH_MODEL)} for the first 2 days, then ${then}.`;
  if (british && choice === HARMONIE_ALONE)
    return "Met Éireann’s forecast. It covers Ireland only.";
  switch (choice) {
    case DEFAULT_MODEL:
      return `Our version: ${modelName(DEFAULT_MODEL)} for the first 2½ days, then ${then}.`;
    case HARMONIE_ALONE:
      return "Met Éireann’s forecast. It stops after 2½ days.";
    case BLEND_MODEL:
      return "An average of all the forecast models.";
    case FALLBACK_MODEL:
      return `${detail}.`;
    default:
      return `${detail}, then ${then} for later days.`;
  }
};

/** The choice that `from` is the models of. */
export const choiceOf = (from: StarsFrom): string =>
  from.model === DEFAULT_MODEL && from.then === DEFAULT_MODEL
    ? HARMONIE_ALONE
    : from.model;

/** What the rider picked (`STARS_CHOICES`), Force 5 if they never did. */
export const chosenModel = (choice: StarsChoice | null | undefined): string =>
  choice?.model ?? DEFAULT_MODEL;

/**
 * The models an hour is worked out from for `from`: the chosen one and the one
 * after it, or for the blend every model it blends.
 */
export const leadModels = (from: StarsFrom): string[] =>
  from.model === BLEND_MODEL ? [...STARS_MODELS] : leadOrder(from);

/** What rates every spot for this rider: their model, then ECMWF past its run. */
export const starsFromAt = (
  choice: StarsChoice | null | undefined,
): StarsFrom => leadFor(chosenModel(choice));

export const sameStarsFrom = (
  a: StarsFrom | null | undefined,
  b: StarsFrom | null | undefined,
): boolean => !!a && !!b && a.model === b.model && a.then === b.then;

/** The chosen model, then ECMWF, once each: what a rider is told rates the hours. */
export const leadNames = (from: StarsFrom): string[] =>
  from.then === from.model ? [from.model] : [from.model, from.then];

/**
 * The models to try for an hour, in order: `leadNames`, with Britain's own
 * after HARMONIE where the choice is Force 5.
 */
export const leadOrder = (from: StarsFrom): string[] =>
  from.model === DEFAULT_MODEL && from.then !== DEFAULT_MODEL
    ? [from.model, BRITISH_MODEL, from.then]
    : leadNames(from);

/**
 * The one model that rates an hour: the chosen model where it has the hour,
 * else ECMWF where that has it, else none. `has` says whether a model gives a
 * wind for the hour.
 */
export function pickModel(
  from: StarsFrom,
  has: (model: string) => boolean,
): string | null {
  for (const model of leadOrder(from)) if (has(model)) return model;
  return null;
}

/**
 * A stored choice: its model kept while it is still one to pick, the default
 * otherwise. What the rider once chose for after the run's end (`then`) and
 * for spots of their own (`spots`) is no longer a choice and is dropped.
 * Undefined when what is left is the default, so a rider who never chose
 * stays as they always were.
 */
export function parseStarsChoice(value: unknown): StarsChoice | undefined {
  if (!value || typeof value !== "object") return undefined;
  const model = (value as Record<string, unknown>).model;
  return isStarsChoice(model) && model !== DEFAULT_MODEL
    ? { model }
    : undefined;
}

/** Whether a choice is the default: Force 5. */
export const isDefaultChoice = (
  choice: StarsChoice | null | undefined,
): boolean => chosenModel(choice) === DEFAULT_MODEL;

/** The choice of `model`, or undefined for the default. */
export const withModel = (model: string): StarsChoice | undefined =>
  parseStarsChoice({ model });

/** Where the model rating the hours changes: the column it changes at, and to whom. */
export interface Handover {
  /** The first column the new model rates. */
  at: number;
  from: string;
  to: string;
}

/**
 * Each change of model along a row of hours, `models[i]` being the model that
 * rated column i (null where none did, which neither starts nor ends a run).
 */
export function handovers(models: readonly (string | null)[]): Handover[] {
  const out: Handover[] = [];
  let last: string | null = null;
  models.forEach((model, at) => {
    if (model === null) return;
    if (last !== null && model !== last)
      out.push({ at, from: last, to: model });
    last = model;
  });
  return out;
}

/** "HARMONIE, then ECMWF", or just "ECMWF" where the two are one. */
export const leadText = (from: StarsFrom): string =>
  leadNames(from).map(modelName).join(", then ");
