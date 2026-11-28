import { describe, expect, it, vi } from "vitest";
import type { ChartLayers } from "../force5/src/WindMap";
import { LAYER_DEFAULTS, layerGroups, type LayerChoices } from "./layerGroups";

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
    satellite: "off",
    onSatellite: vi.fn(),
    focusStyle: "off",
    onFocusStyle: vi.fn(),
    ...over,
  };
}

const item = (groups: ReturnType<typeof layerGroups>, id: string) =>
  groups.flatMap((group) => group.tiles).find((entry) => entry.id === id)!;

describe("layerGroups", () => {
  it("names its groups plainly, each layer with its glyph", () => {
    const groups = layerGroups(choices());
    expect(groups.map((group) => group.name)).toEqual([
      "Wind",
      "Sea",
      "Satellite photo",
      "Round your spot",
    ]);
    expect(
      groups.every((group) => group.tiles.every((entry) => entry.glyph)),
    ).toBe(true);
  });

  it("switches a chart part on and off", () => {
    const set = choices();
    const rail = layerGroups(set);
    item(rail, "currents").press();
    expect(set.onLayersChange).toHaveBeenCalledWith({
      ...LAYERS,
      currents: true,
    });
  });

  it("opens with the depths off, and switches them on under the sea", () => {
    expect(LAYER_DEFAULTS.layers.depths).toBe(false);
    const set = choices();
    const groups = layerGroups(set);
    const depths = groups
      .find((group) => group.id === "sea")!
      .tiles.find((tile) => tile.id === "depths")!;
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
    const rail = layerGroups(set);
    expect(rail[0].tiles.map((entry) => [entry.name, entry.on])).toEqual([
      ["Particles", true],
      ["Live wind", false],
    ]);
    item(rail, "wind-particles").press();
    expect(set.onWind).toHaveBeenLastCalledWith({
      wash: false,
      particles: false,
    });
    // Under Wind the coloured wind is kept as it is.
    const washed = choices({ wind: { wash: true, particles: false } });
    item(layerGroups(washed), "wind-particles").press();
    expect(washed.onWind).toHaveBeenLastCalledWith({
      wash: true,
      particles: true,
    });
  });

  it("has the Live wind layer under the wind, off on the full chart until asked for", () => {
    expect(LAYER_DEFAULTS.layers.live).toBe(false);
    const set = choices();
    const live = item(layerGroups(set), "live");
    expect([live.name, live.on]).toEqual(["Live wind", false]);
    live.press();
    expect(set.onLayersChange).toHaveBeenCalledWith({ ...LAYERS, live: true });
  });

  it("switches the loupe on, and off to the range ring", () => {
    const off = choices({ focusStyle: "off" });
    item(layerGroups(off), "focus-loupe").press();
    expect(off.onFocusStyle).toHaveBeenLastCalledWith("loupe");
    const on = choices({ focusStyle: "loupe" });
    const loupe = item(layerGroups(on), "focus-loupe");
    expect(loupe.on).toBe(true);
    loupe.press();
    expect(on.onFocusStyle).toHaveBeenLastCalledWith("off");
  });

  it("goes from high tide to low tide to no satellite", () => {
    const steps = [
      ["off", "high", "Satellite, high tide"],
      ["high", "low", "Satellite, high tide"],
      ["low", "off", "Satellite, low tide"],
    ] as const;
    for (const [now, next, name] of steps) {
      const set = choices({ satellite: now });
      const button = item(layerGroups(set), "satellite");
      expect(button.name).toBe(name);
      expect(button.on).toBe(now !== "off");
      button.press();
      expect(set.onSatellite).toHaveBeenLastCalledWith(next);
    }
  });

  it("has one switch for the depths, and none for the names: they are always drawn", () => {
    const ids = layerGroups(choices()).flatMap((group) =>
      group.tiles.map((entry) => entry.id),
    );
    // No Coloured wind, Tidal depth or Rain: the field is those.
    expect(ids).toEqual([
      "wind-particles",
      "live",
      "currents",
      "depths",
      "satellite",
      "focus-loupe",
    ]);
  });
});
