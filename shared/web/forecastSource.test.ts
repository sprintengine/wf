import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearManifestCache,
  loadAnyManifest,
} from "../../force5/src/manifests";
import { siteSource } from "./forecastSource";

const pointer = (base: string) => ({
  schemaVersion: 2,
  model: "ecmwf",
  runTime: "2026-01-01T00:00:00Z",
  base,
  frames: [],
  horizonHours: 48,
  spots: { url: "spots/{square}.json", squares: [], keys: ["spotForecasts"] },
});

/** The published files, and how often each was asked for. */
function published(answer: () => Response) {
  const asked: string[] = [];
  vi.stubGlobal("fetch", (url: string) => {
    asked.push(url);
    return Promise.resolve(answer());
  });
  return asked;
}

vi.mock("../../force5/src/weather", async (original) => ({
  ...(await original<typeof import("../../force5/src/weather")>()),
  // The contract has tests of its own; here only who asks matters.
  validateManifest: (manifest: unknown) => manifest,
}));

afterEach(() => {
  clearManifestCache();
  vi.unstubAllGlobals();
});

describe("the site's forecast source", () => {
  it("shares a model's pointer with the map, whichever reads it first", async () => {
    const asked = published(() => Response.json(pointer("a/")));
    const source = siteSource();
    const shown = await source.json("weather/ecmwf.json");
    expect(await loadAnyManifest("ecmwf")).toBe(shown);
    expect(await source.json("weather/ecmwf.json")).toBe(shown);
    expect(asked).toHaveLength(1);
  });

  it("asks again for a pointer it was told to forget", async () => {
    let base = "a/";
    const asked = published(() => Response.json(pointer(base)));
    const source = siteSource();
    await source.json("weather/ecmwf.json");
    base = "b/";
    source.forget!("weather/ecmwf.json");
    expect(await source.json("weather/ecmwf.json")).toMatchObject({ base });
    expect(asked).toHaveLength(2);
  });

  it("reads for itself a pointer the map refuses", async () => {
    // The map holds a pointer to its catalogue's model.
    const odd = { ...pointer("a/"), model: "other" };
    published(() => Response.json(odd));
    await expect(loadAnyManifest("ecmwf")).rejects.toThrow();
    expect(await siteSource().json("weather/ecmwf.json")).toEqual(odd);
  });

  it("is null for a model not published, and fails for any other answer", async () => {
    let status = 404;
    const asked = published(() => new Response("", { status }));
    const source = siteSource();
    expect(await source.json("weather/ecmwf.json")).toBeNull();
    expect(await source.json("weather/ecmwf.json")).toBeNull();
    expect(asked).toHaveLength(1);
    source.forget!("weather/ecmwf.json");
    status = 503;
    await expect(source.json("weather/ecmwf.json")).rejects.toThrow();
  });
});
