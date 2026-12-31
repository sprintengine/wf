import { Minus, Plus } from "lucide-react";
import { Button } from "../ui/Button";
import { Disclosure } from "../ui/Disclosure";
import { Dialog } from "../ui/Dialog";
import { SettingChoice, SettingRow, SettingRows } from "../ui/SettingRows";
import { Switch } from "../ui/Switch";
import {
  CHART_MODELS,
  CHART_WAVE_MODELS,
  isChartModel,
  parseChartWaveModel,
  type ChartModel,
  type ChartWaveModel,
} from "../force5/src/chartModel";
import { modelName } from "../force5/src/lead";
import type { FieldId, MapField } from "../force5/src/mapField";
import {
  parseSatelliteOption,
  type SatelliteOption,
} from "../force5/src/satellite";
import FieldPictures from "./FieldPictures";
import type { LayerSwitch } from "./layerGroups";
import MapScales from "./MapScales";
import type { Units, WaveUnits } from "../force5/src/units";
import type { ReactNode } from "react";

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
 * What the full chart draws, "Layers": a sheet from the foot of a phone's screen, a box
 * under its button on a wider one (ui/Dialog.tsx, as the spot page's
 * "Model and rows" sheet is). What colours the map (the field: Wind, Waves,
 * Weather or Tide, or none) is chosen by its picture at the head
 * (src/FieldPictures.tsx), because the map changes behind the sheet as it is
 * pressed, and what its colours mean is under the pictures: the chart itself
 * carries no legend (the owner's ruling of 2026-12-31). Under it is a row for each thing else, its name on the left and
 * its control on the right: a switch for each layer (src/layerGroups.tsx),
 * the satellite photo under the chart, the wind model the chart draws
 * (force5/src/chartModel.ts: the chart's own, never the stars'), the wave
 * model while the Waves colour the map, and a step of zoom out or in, for a
 * finger that cannot pinch. Each row names itself. Whose data it all is comes
 * last, opened by whoever asks.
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
  modelNote,
  waveModel,
  onWaveModel,
  switches,
  satellite,
  onSatellite,
  onZoom,
  legend,
  sources,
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
  /** What to say of the run drawn: another model from an hour on, or not the latest. */
  modelNote: string | null;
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
  /** The units the legend is in, and why the field draws nothing just now. */
  legend: { note: string | null; units: Units; waveUnits: WaveUnits };
  /** Whose data the chart is drawn from. */
  sources: ReactNode;
}) {
  const wind = Object.fromEntries(
    CHART_MODELS.map((id) => [id, modelName(id)]),
  ) as Record<ChartModel, string>;
  const waves = Object.fromEntries(
    CHART_WAVE_MODELS.map((id) => [id, WAVE_MODEL_NAMES[id]]),
  ) as Record<ChartWaveModel, string>;
  const switchRow = (layer: LayerSwitch) => (
    <SettingRow
      key={layer.id}
      name={layer.name}
      note={layer.note}
      noteProps={{ "data-layer-note": layer.id }}
      data-layers-row={layer.id}
    >
      <Switch
        checked={layer.on}
        onChange={layer.press}
        aria-label={layer.name}
        data-layer={layer.id}
      />
    </SettingRow>
  );
  return (
    <Dialog
      open={open}
      title="Layers"
      onClose={onClose}
      className="layers-sheet"
    >
      <div className="ls-body" data-layers-sheet>
        <FieldPictures field={field} offered={offered} onField={onField} />
        <MapScales field={field} flat {...legend} />
        <SettingRows>
          {switches.map(switchRow)}
          <SettingRow name="Satellite photo" data-layers-row="satellite">
            <SettingChoice
              name="Satellite photo"
              value={satellite}
              names={SATELLITE_NAMES}
              onChange={(id) => onSatellite(parseSatelliteOption(id))}
            />
          </SettingRow>
          <SettingRow
            name="Wind model"
            note={modelNote}
            noteProps={{ "data-layer-note": "model" }}
            data-layers-row="model"
          >
            <SettingChoice
              name="Wind model"
              value={model}
              names={wind}
              onChange={(id) => {
                if (isChartModel(id)) onModel(id);
              }}
            />
          </SettingRow>
          {/* The wave model is the Waves colours' alone. */}
          {field === "waves" && (
            <SettingRow name="Wave model" data-layers-row="wave-model">
              <SettingChoice
                name="Wave model"
                value={waveModel}
                names={waves}
                onChange={(id) => onWaveModel(parseChartWaveModel(id))}
              />
            </SettingRow>
          )}
          <SettingRow name="Zoom" data-layers-row="zoom">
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
          </SettingRow>
        </SettingRows>
        <Disclosure
          title="Where our data comes from"
          as="h3"
          small
          data-disclosure="sources"
        >
          {sources}
        </Disclosure>
      </div>
    </Dialog>
  );
}
