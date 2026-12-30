import { Minus, Plus } from "lucide-react";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Heading } from "../ui/Heading";
import { SettingChoice, SettingRow, SettingRows } from "../ui/SettingRows";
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
import type { FieldId, MapField } from "../force5/src/mapField";
import {
  parseSatelliteOption,
  type SatelliteOption,
} from "../force5/src/satellite";
import FieldPictures from "./FieldPictures";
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
 * What is on the full chart, "On the map": a sheet from the foot of a phone's screen, a box
 * under its button on a wider one (ui/Dialog.tsx, as the spot page's
 * "Model and rows" sheet is). What colours the map (the field: Wind, Waves,
 * Weather or Tide, or none) is chosen by its picture at the head
 * (src/FieldPictures.tsx), because the map changes behind the sheet as it is
 * pressed. Under it is a row for each thing else, its name on the left and
 * its control on the right: a switch for each layer (src/layerGroups.tsx),
 * the satellite photo under the chart, the wind model the chart draws
 * (force5/src/chartModel.ts: the chart's own, never the stars'), the wave
 * model while the Waves colour the map, and a step of zoom out or in, for a
 * finger that cannot pinch. Each row names itself; the one heading is over
 * what riders put on the map themselves, "Show on the map".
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
  starsChoice,
  waveModel,
  onWaveModel,
  switches,
  shown = [],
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
  /** What the rider picked for their stars, as Settings names it: "Force 5". */
  starsChoice: string;
  /** The wave model the chart's Waves field draws. */
  waveModel: ChartWaveModel;
  onWaveModel: (model: ChartWaveModel) => void;
  /** The layers, a switch each (src/layerGroups.tsx). */
  switches: readonly LayerSwitch[];
  /** What riders put on the map, each to show or not. */
  shown?: readonly LayerSwitch[];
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
      title="On the map"
      onClose={onClose}
      className="layers-sheet"
    >
      <div className="ls-body" data-layers-sheet>
        <FieldPictures field={field} offered={offered} onField={onField} />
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
            // Said only where the two differ: the chart draws one model, and
            // the stars are rated from another.
            note={
              CHART_MODEL_NAMES[model] === starsModel
                ? null
                : `Your stars use ${starsChoice}. You can change that in Settings.`
            }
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
        {shown.length > 0 && (
          <section className="ls-shown" aria-labelledby="ls-shown">
            <Heading level="card" id="ls-shown">
              Show on the map
            </Heading>
            <SettingRows>{shown.map(switchRow)}</SettingRows>
          </section>
        )}
      </div>
    </Dialog>
  );
}
