import { useEffect, useRef } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Dialog } from "../ui/Dialog";
import { Segmented } from "../ui/Segmented";
import {
  CHART_MODELS,
  CHART_WAVE_MODELS,
  type ChartModel,
  type ChartWaveModel,
} from "../force5/src/chartModel";
import {
  FIELD_NAMES,
  type FieldId,
  type MapField,
} from "../force5/src/mapField";
import type { SatelliteOption } from "../force5/src/satellite";
import type { LayerGroup } from "./layerGroups";

/** The chart's wind models by name, as the spot page names them. */
const MODEL_NAMES: Record<ChartModel, string> = {
  ecmwf: "ECMWF",
  harmonie: "HARMONIE",
  "icon-eu": "ICON-EU",
  gfs: "GFS",
};
/** The chart's wave models by name. */
const WAVE_MODEL_NAMES: Record<ChartWaveModel, string> = {
  "ecmwf-wave": "ECMWF",
  "mi-swan": "Irish Shelf SWAN",
};

/** Where the sheet opens: at its top, or at the chart's wind model. */
export type LayersPart = "top" | "model";

/**
 * The full chart's Layers: a sheet from the foot of a phone's screen, a box
 * under the Layers button on a wider one (ui/Dialog.tsx, as the spot page's
 * "Model & rows" sheet is), in plain groups. What colours the map (the
 * field: Wind, Waves, Weather or Tide, or none), the wind model the chart
 * draws and the wave model its Waves field draws (force5/src/chartModel.ts:
 * the chart's own, never the stars'), then the layers over the chart in
 * their groups (src/layerGroups.tsx): the wind's particles and live wind,
 * the sea's currents and depths, the satellite under the chart, and the
 * loupe round a chosen spot; last, a step of zoom out or in, for a finger
 * that cannot pinch.
 *
 * The map stays in sight behind it, unblurred, so what a choice does is
 * seen as it is made (map.css `.layers-sheet`).
 */
export default function LayersSheet({
  open,
  at,
  onClose,
  field,
  offered,
  onField,
  model,
  onModel,
  starsModel,
  waveModel,
  onWaveModel,
  groups,
  satellite,
  onSatellite,
  onZoom,
}: {
  open: boolean;
  /** The part it opens at. */
  at: LayersPart;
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
  /** The layers' groups (src/layerGroups.tsx). */
  groups: readonly LayerGroup[];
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
  const body = useRef<HTMLDivElement>(null);
  // Asked for at the chart's model (the model's name over the map): that
  // group in view, and its choice holding the focus.
  useEffect(() => {
    if (!open || at !== "model") return;
    const timer = window.setTimeout(() => {
      const group = body.current?.querySelector<HTMLElement>(
        '[data-layers-group="model"]',
      );
      group?.scrollIntoView({ block: "nearest" });
      group?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, at]);
  return (
    <Dialog
      open={open}
      title="Layers"
      onClose={onClose}
      className="layers-sheet"
    >
      <div ref={body} className="ls-body" data-layers-sheet>
        <section className="ls-group" data-layers-group="field">
          <h3 className="ls-name">Map colours</h3>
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
        </section>
        <section className="ls-group" data-layers-group="model">
          <h3 className="ls-name">Wind model</h3>
          <Segmented<ChartModel>
            aria-label="Wind model"
            full
            value={model}
            onChange={onModel}
            options={CHART_MODELS.map((id) => ({
              value: id,
              label: MODEL_NAMES[id],
            }))}
          />
          <p className="ls-note">
            What this chart draws. Your stars use {starsModel}, set in Settings.
          </p>
        </section>
        <section className="ls-group" data-layers-group="wave-model">
          <h3 className="ls-name">Wave model</h3>
          <Segmented<ChartWaveModel>
            aria-label="Wave model"
            full
            value={waveModel}
            onChange={onWaveModel}
            options={CHART_WAVE_MODELS.map((id) => ({
              value: id,
              label: WAVE_MODEL_NAMES[id],
            }))}
          />
          <p className="ls-note">For the Waves colours.</p>
        </section>
        {groups.map((group) => (
          <section
            key={group.id}
            className="ls-group"
            data-layers-group={group.id}
          >
            <h3 className="ls-name">{group.name}</h3>
            {group.id === "ground" ? (
              <Segmented<SatelliteOption>
                aria-label="Satellite"
                full
                value={satellite}
                onChange={onSatellite}
                options={[
                  { value: "off", label: "No satellite" },
                  { value: "high", label: "High tide" },
                  { value: "low", label: "Low tide" },
                ]}
              />
            ) : (
              <div className="ls-chips" role="group" aria-label={group.name}>
                {group.tiles.map((tile) => (
                  <Chip
                    key={tile.id}
                    pressed={tile.on}
                    icon={tile.glyph}
                    onClick={tile.press}
                    data-layer={tile.id}
                  >
                    {tile.name}
                  </Chip>
                ))}
              </div>
            )}
            {group.tiles.map((tile) =>
              tile.on && tile.note ? (
                <p key={tile.id} className="ls-note" data-layer-note={tile.id}>
                  {tile.note}
                </p>
              ) : null,
            )}
          </section>
        ))}
        <section className="ls-group" data-layers-group="zoom">
          <h3 className="ls-name">Zoom</h3>
          <div className="ls-chips" role="group" aria-label="Zoom">
            <Button icon aria-label="Zoom out" onClick={() => onZoom(-1)}>
              <Minus size={18} strokeWidth={1.75} aria-hidden="true" />
            </Button>
            <Button icon aria-label="Zoom in" onClick={() => onZoom(1)}>
              <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        </section>
      </div>
    </Dialog>
  );
}
