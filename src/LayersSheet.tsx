import type { ReactNode } from "react";
import { ChevronDown, Minus, Plus } from "lucide-react";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Segmented } from "../ui/Segmented";
import { Select } from "../ui/Select";
import { Switch } from "../ui/Switch";
import {
  CHART_MODELS,
  CHART_MODEL_NAMES,
  CHART_WAVE_MODELS,
  isChartModel,
  parseChartWaveModel,
  type ChartModel,
  type ChartWaveModel,
} from "../force5/src/chartModel";
import {
  FIELD_NAMES,
  type FieldId,
  type MapField,
} from "../force5/src/mapField";
import {
  parseSatelliteOption,
  type SatelliteOption,
} from "../force5/src/satellite";
import type { LayerSwitch } from "./layerGroups";

/** The chart's wave models by name. */
const WAVE_MODEL_NAMES: Record<ChartWaveModel, string> = {
  "ecmwf-wave": "ECMWF",
  "mi-swan": "Irish Shelf SWAN",
};

/** The satellite photo under the chart, by name. */
const SATELLITE_NAMES: Record<SatelliteOption, string> = {
  off: "Off",
  high: "High tide",
  low: "Low tide",
};

/**
 * A choice from a few on a row: what is chosen in words at the row's right,
 * a chevron after it, and the platform's own list behind them
 * (ui/Select.tsx `face`).
 */
function Choice<T extends string>({
  name,
  value,
  names,
  onChange,
}: {
  name: string;
  value: T;
  /** Every answer by name, in the order the list shows them. */
  names: Record<T, string>;
  onChange: (value: string) => void;
}) {
  return (
    <Select
      aria-label={name}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      face={
        <span className="ls-value">
          {names[value]}
          <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
        </span>
      }
    >
      {(Object.keys(names) as T[]).map((id) => (
        <option key={id} value={id}>
          {names[id]}
        </option>
      ))}
    </Select>
  );
}

/** One row: its name, a line under it where there is one, its control. */
function Row({
  name,
  note,
  children,
  ...rest
}: {
  name: string;
  note?: ReactNode;
  children: ReactNode;
  "data-layers-row": string;
}) {
  return (
    <div className="ls-row" {...rest}>
      <div className="ls-words">
        <span>{name}</span>
        {note && (
          <span className="ls-note" data-layer-note={rest["data-layers-row"]}>
            {note}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

/**
 * The full chart's Layers: a sheet from the foot of a phone's screen, a box
 * under the Layers button on a wider one (ui/Dialog.tsx, as the spot page's
 * "Model & rows" sheet is). What colours the map (the field: Wind, Waves,
 * Weather or Tide, or none) is one control across its head, every answer in
 * sight, because the map changes behind the sheet as it is pressed. Under it
 * is a row for each thing else, its name on the left and its control on the
 * right: the wind model the chart draws (force5/src/chartModel.ts: the
 * chart's own, never the stars'), the wave model while the Waves colour the
 * map, the satellite photo under the chart, a switch for each layer
 * (src/layerGroups.tsx), and a step of zoom out or in, for a finger that
 * cannot pinch. No headings: each row names itself.
 *
 * The map stays in sight behind it, unblurred, so what a choice does is
 * seen as it is made (map.css `.layers-sheet`).
 */
export default function LayersSheet({
  open,
  onClose,
  field,
  offered,
  onField,
  model,
  onModel,
  starsModel,
  waveModel,
  onWaveModel,
  switches,
  satellite,
  onSatellite,
  onZoom,
}: {
  open: boolean;
  onClose: () => void;
  /** The field the map draws, and the fields with a source to draw them. */
  field: MapField;
  offered: readonly FieldId[];
  onField: (field: MapField) => void;
  /** The chart's wind model. */
  model: ChartModel;
  onModel: (model: ChartModel) => void;
  /** The rider's own model, which rates the stars, by name. */
  starsModel: string;
  /** The wave model the chart's Waves field draws. */
  waveModel: ChartWaveModel;
  onWaveModel: (model: ChartWaveModel) => void;
  /** The layers, a switch each (src/layerGroups.tsx). */
  switches: readonly LayerSwitch[];
  /** The satellite image under the chart: off, or which tide's. */
  satellite: SatelliteOption;
  onSatellite: (option: SatelliteOption) => void;
  /**
   * The map zoomed a step out or in. The chart has no zoom buttons over it
   * (a finger pinches, a wheel turns, the keys zoom the focused map): these
   * are the one way to zoom out with a single finger and no gesture.
   */
  onZoom: (by: 1 | -1) => void;
}) {
  const wind = Object.fromEntries(
    CHART_MODELS.map((id) => [id, CHART_MODEL_NAMES[id]]),
  ) as Record<ChartModel, string>;
  const waves = Object.fromEntries(
    CHART_WAVE_MODELS.map((id) => [id, WAVE_MODEL_NAMES[id]]),
  ) as Record<ChartWaveModel, string>;
  return (
    <Dialog
      open={open}
      title="Layers"
      onClose={onClose}
      className="layers-sheet"
    >
      <div className="ls-body" data-layers-sheet>
        <Segmented<MapField>
          aria-label="Map colours"
          full
          value={field}
          onChange={onField}
          options={[
            ...offered.map((id) => ({ value: id, label: FIELD_NAMES[id] })),
            { value: "none" as const, label: "Off" },
          ]}
        />
        <div className="ls-rows">
          <Row
            name="Wind model"
            // Said only where the two differ: the chart draws one model, and
            // the stars are rated from another.
            note={
              CHART_MODEL_NAMES[model] === starsModel
                ? null
                : `Your stars use ${starsModel}, set in Settings.`
            }
            data-layers-row="model"
          >
            <Choice
              name="Wind model"
              value={model}
              names={wind}
              onChange={(id) => {
                if (isChartModel(id)) onModel(id);
              }}
            />
          </Row>
          {/* The wave model is the Waves colours' alone. */}
          {field === "waves" && (
            <Row name="Wave model" data-layers-row="wave-model">
              <Choice
                name="Wave model"
                value={waveModel}
                names={waves}
                onChange={(id) => onWaveModel(parseChartWaveModel(id))}
              />
            </Row>
          )}
          <Row name="Satellite photo" data-layers-row="satellite">
            <Choice
              name="Satellite photo"
              value={satellite}
              names={SATELLITE_NAMES}
              onChange={(id) => onSatellite(parseSatelliteOption(id))}
            />
          </Row>
          {switches.map((layer) => (
            <Row
              key={layer.id}
              name={layer.name}
              note={layer.on ? layer.note : null}
              data-layers-row={layer.id}
            >
              <Switch
                checked={layer.on}
                onChange={layer.press}
                aria-label={layer.name}
                data-layer={layer.id}
              />
            </Row>
          ))}
          <Row name="Zoom" data-layers-row="zoom">
            <div className="ls-zoom" role="group" aria-label="Zoom">
              <Button
                icon
                size="sm"
                aria-label="Zoom out"
                onClick={() => onZoom(-1)}
              >
                <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
              </Button>
              <Button
                icon
                size="sm"
                aria-label="Zoom in"
                onClick={() => onZoom(1)}
              >
                <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </div>
          </Row>
        </div>
      </div>
    </Dialog>
  );
}
