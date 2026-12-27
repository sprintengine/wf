import { describe, expect, it, vi } from "vitest";
import type { ChartLayers } from "../force5/src/WindMap";
import {
  LAYER_DEFAULTS,
  layerSwitches,
  type LayerChoices,
} from "./layerGroups";

const LAYERS: ChartLayers = {
  depths: false,
  names: true,
  foil: true,
  currents: false,
  rain: false,
  live: false,
};

function choices(over: Partial<LayerChoices> = {}): LayerChoices {
  return {
    wind: { wash: false, particles: true },
    onWind: vi.fn(),
    layers: LAYERS,
    onLayersChange: vi.fn(),
    focusStyle: "off",
    onFocusStyle: vi.fn(),
    ...over,
  };
}

const item = (switches: ReturnType<typeof layerSwitches>, id: string) =>
  switches.find((entry) => entry.id === id)!;

describe("layerSwitches", () => {
  it("lists the layers by name, in the sheet's order", () => {
    // No Coloured wind, Tidal depth or Rain: the field is those. No names:
    // they are always drawn. No satellite: it is a choice of three.
    expect(
      layerSwitches(choices()).map((entry) => [entry.id, entry.name]),
    ).toEqual([
      ["live", "Measured wind"],
      ["currents", "Currents"],
      ["depths", "Depths"],
      ["wind-particles", "Moving wind lines"],
      ["focus-loupe", "Compass round your spot"],
    ]);
  });

  it("switches a chart part on and off", () => {
    const set = choices();
    item(layerSwitches(set), "currents").press();
    expect(set.onLayersChange).toHaveBeenCalledWith({
      ...LAYERS,
      currents: true,
    });
  });

  it("opens with the depths off, and switches them on", () => {
    expect(LAYER_DEFAULTS.layers.depths).toBe(false);
    const set = choices();
    const depths = item(layerSwitches(set), "depths");
    expect([depths.name, depths.on, depths.layer]).toEqual([
      "Depths",
      false,
      "depths",
    ]);
    depths.press();
    expect(set.onLayersChange).toHaveBeenCalledWith({
      ...LAYERS,
      depths: true,
    });
  });

  it("switches the particles alone: the coloured wind is the Wind field", () => {
    const set = choices();
    const particles = item(layerSwitches(set), "wind-particles");
    expect(particles.on).toBe(true);
    particles.press();
    expect(set.onWind).toHaveBeenLastCalledWith({
      wash: false,
      particles: false,
    });
    // Under Wind the coloured wind is kept as it is.
    const washed = choices({ wind: { wash: true, particles: false } });
    item(layerSwitches(washed), "wind-particles").press();
    expect(washed.onWind).toHaveBeenLastCalledWith({
      wash: true,
      particles: true,
    });
  });

  it("has the Measured wind layer, off on the full chart until asked for", () => {
    expect(LAYER_DEFAULTS.layers.live).toBe(false);
    const set = choices();
    const live = item(layerSwitches(set), "live");
    expect([live.name, live.on]).toEqual(["Measured wind", false]);
    live.press();
    expect(set.onLayersChange).toHaveBeenCalledWith({ ...LAYERS, live: true });
  });

  it("switches the loupe on and off", () => {
    const off = choices({ focusStyle: "off" });
    item(layerSwitches(off), "focus-loupe").press();
    expect(off.onFocusStyle).toHaveBeenLastCalledWith("loupe");
    const on = choices({ focusStyle: "loupe" });
    const loupe = item(layerSwitches(on), "focus-loupe");
    expect(loupe.on).toBe(true);
    loupe.press();
    expect(on.onFocusStyle).toHaveBeenLastCalledWith("off");
  });

  it("says what the currents cannot draw, while they are on", () => {
    const notes = { currents: "No currents at this hour" };
    expect(item(layerSwitches(choices({ notes })), "currents").note).toBe(
      "Drawn when you zoom in to a bay",
    );
    const on = choices({ layers: { ...LAYERS, currents: true }, notes });
    expect(item(layerSwitches(on), "currents").note).toBe(
      "No currents at this hour",
    );
  });
});
