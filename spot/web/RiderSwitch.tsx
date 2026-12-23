/**
 * Who the stars are rated for, said as two short sentences with their
 * controls inside them: whose stars they are (ours, or the rider's own) and
 * the model they come from, behind a fold; the weight and wings that size the
 * wing, behind another, which never move a star; and the way to Settings,
 * where the stars are changed. There are no small names over the controls:
 * the sentences say what each one is. The same rider as Settings', read and
 * written through the same preference (force5.prefs.v1) and the same
 * validation, so a change here is the rider the map rates for too.
 *
 * The stars come from one model, the one the rider picks to see (HARMONIE
 * unless they pick another), and ECMWF's past the end of its run, with no
 * setting for it (force5/src/lead.ts).
 */
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import {
  BLEND_MODEL,
  DEFAULT_MODEL,
  FALLBACK_MODEL,
  STARS_CHOICES,
  chosenModel,
  modelName,
} from "../../force5/src/lead";
import { parseRider, withRiderModel } from "../../force5/src/prefs";
import { SETTINGS_HREF } from "../../force5/src/siteNav";
import {
  ESTIMATE_WEIGHT_KG,
  MAX_WEIGHT_KG,
  MIN_WEIGHT_KG,
  type Rider,
} from "../../force5/src/stars";
import { Button, Segmented, TextInput } from "../../ui";
import { MONO_LABEL, tv } from "../../ui/tv";
import * as starsCopy from "../../copy/stars";
import { fill } from "../../copy/fillNodes";

const styles = tv({
  slots: {
    base: "flex flex-col gap-2",
    // Two sentences, the folds and the link inline in them.
    line: "m-0 max-w-reading font-body text-prose text-ink-2",
    whose: "font-medium text-ink",
    fold: "gap-0.5 align-baseline text-prose tabular-nums",
    fields: "grid max-w-form grid-cols-2 gap-3",
    field: "flex min-w-0 flex-col gap-1",
    label: ["text-ink-muted", MONO_LABEL],
    note: "m-0 max-w-reading font-body text-body text-ink-muted",
    choices: "flex flex-col gap-3",
    // The models' names in one capsule, which scrolls on a phone too narrow for it.
    models: "max-w-full self-start overflow-x-auto",
  },
});

/** The chevron after a fold's name: down shut, up open. */
function Fold({ open }: { open: boolean }) {
  return (
    <ChevronDown
      size={14}
      strokeWidth={1.75}
      aria-hidden="true"
      className={[
        "transition-transform duration-fast motion-reduce:transition-none",
        open ? "rotate-180" : "",
      ].join(" ")}
    />
  );
}

/** "~80 kg" until a weight is given, as the dock's star row says it. */
export const weightText = (rider: Rider) =>
  `${rider.weightKg === null ? "~" : ""}${rider.weightKg ?? ESTIMATE_WEIGHT_KG} kg`;

export function RiderSwitch({
  rider,
  onChange,
}: {
  rider: Rider;
  onChange: (rider: Rider) => void;
}) {
  const s = styles();
  const panel = useId();
  const starsPanel = useId();
  // One fold open at a time: the weight and wings, or the model.
  const [fold, setFold] = useState<"rider" | "stars" | null>(null);
  const open = fold === "rider";
  const model = chosenModel(rider.starsFrom);
  // The fields keep what is being typed ("5." on the way to "5.5"); the rider
  // only ever holds what parses, as in Settings.
  const [weight, setWeight] = useState(
    rider.weightKg === null ? "" : String(rider.weightKg),
  );
  const [wings, setWings] = useState(rider.wings.join(", "));
  const set = (change: Partial<Rider>) =>
    onChange(parseRider({ ...rider, ...change }));
  return (
    <div className={s.base()} role="group" aria-labelledby={`${panel}-for`}>
      <p className={s.line()}>
        {fill(starsCopy.whoseStarsUsingForecastWingSizesAre, {
          whoseStars: (
            <span id={`${panel}-for`} className={s.whose()} data-stars-whose>
              {rider.custom
                ? starsCopy.starsSetByYou
                : starsCopy.ourStandardStars}
            </span>
          ),
          forecast: (
            <Button
              variant="link"
              size="sm"
              className={s.fold()}
              aria-expanded={fold === "stars"}
              aria-controls={starsPanel}
              data-stars-from-chip
              onClick={() =>
                setFold((was) => (was === "stars" ? null : "stars"))
              }
            >
              <span data-stars-from-summary>{modelName(model)}</span>
              <Fold open={fold === "stars"} />
              <span className="sr-only">
                {fold === "stars"
                  ? ": close the list of forecast models"
                  : ": choose a forecast model"}
              </span>
            </Button>
          ),
          weight: (
            <Button
              variant="link"
              size="sm"
              className={s.fold()}
              aria-expanded={open}
              aria-controls={panel}
              data-rider-chip
              onClick={() =>
                setFold((was) => (was === "rider" ? null : "rider"))
              }
            >
              <span data-rider-summary>{weightText(rider)}</span>
              {rider.wings.length > 0 && (
                <span>· {rider.wings.join(", ")} m²</span>
              )}
              <Fold open={open} />
              <span className="sr-only">
                {open
                  ? ": close your weight and wings"
                  : ": change your weight and wings"}
              </span>
            </Button>
          ),
          settings: (
            <Button
              variant="link"
              size="sm"
              className={s.fold()}
              href={SETTINGS_HREF}
              data-settings-link
            >
              {starsCopy.settings}
            </Button>
          ),
        })}
      </p>
      {fold === "stars" && (
        <div id={starsPanel} className={s.choices()}>
          <Segmented<string>
            aria-label={starsCopy.model}
            className={s.models()}
            value={model}
            onChange={(id) => onChange(withRiderModel(rider, id))}
            options={STARS_CHOICES.map((id) => ({
              value: id,
              label: modelName(id),
            }))}
          />
          <p className={s.note()}>
            {model === BLEND_MODEL ? (
              <>
                {fill(starsCopy.theWindAndTheStarsAre, {
                  defaultModel: modelName(DEFAULT_MODEL),
                })}
              </>
            ) : (
              <>
                {fill(starsCopy.theWindAndTheStarsUse, {
                  model: modelName(model),
                  thenAnother:
                    model === FALLBACK_MODEL
                      ? ""
                      : `. It doesn’t cover all fifteen days, so we use ${modelName(FALLBACK_MODEL)} for the rest`,
                })}
              </>
            )}
          </p>
        </div>
      )}
      {open && (
        <div id={panel} className={s.base()}>
          <div className={s.fields()}>
            <label className={s.field()}>
              <span className={s.label()}>{starsCopy.weightKg}</span>
              <TextInput
                type="number"
                inputMode="numeric"
                data-rider="weight"
                min={MIN_WEIGHT_KG}
                max={MAX_WEIGHT_KG}
                placeholder={`~${ESTIMATE_WEIGHT_KG}`}
                value={weight}
                onChange={(event) => {
                  setWeight(event.target.value);
                  const value = event.target.valueAsNumber;
                  set({ weightKg: Number.isFinite(value) ? value : null });
                }}
              />
            </label>
            <label className={s.field()}>
              <span className={s.label()}>{starsCopy.yourWingsM}</span>
              <TextInput
                type="text"
                inputMode="decimal"
                data-rider="wings"
                placeholder="e.g. 4, 5.5"
                value={wings}
                onChange={(event) => {
                  setWings(event.target.value);
                  set({
                    wings: (
                      event.target.value.match(/\d+(?:\.\d+)?/g) ?? []
                    ).map(Number),
                  });
                }}
              />
            </label>
          </div>
          <p className={s.note()}>{starsCopy.weUseTheseToSuggestA}</p>
        </div>
      )}
    </div>
  );
}
