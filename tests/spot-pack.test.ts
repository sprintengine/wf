import { gunzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { publishRun } from "../scripts/runs.mjs";
import { readPart } from "../shared/web/forecastSource";
import {
  loadOneSpot,
  loadSpotSquares,
  type RunPointer,
} from "../force5/src/spotData";

const spots = [
  { id: "a-strand", lat: 53.3, lon: -6.1 },
  { id: "b-strand", lat: 53.4, lon: -6.2 },
  { id: "c-strand", lat: 53.5, lon: -6.3 },
];
const run = publishRun(
  {
    schemaVersion: 1,
    model: "gfs-weather",
    run: "2026123106",
    kind: "weather",
    frames: [],
    spotSeries: Object.fromEntries(
      spots.map(({ id }, i) => [id, [{ hour: 0, values: [i, i + 1] }]]),
    ),
    spotCoverage: { "a-strand": 1, "c-strand": 3 },
  },
  "gfs-weather-2026123106-0h-v1",
  [],
  spots,
) as { pointer: RunPointer; files: [string, Buffer][] };
const files = new Map(run.files);
const square = "n52w008";
const at = "weather/gfs-weather.json";

const read = () =>
  vi.fn(async (path: string) => JSON.parse(files.get(path)!.toString()));
const part = () =>
  vi.fn(async (path: string, start: number, length: number) =>
    JSON.parse(
      gunzipSync(files.get(path)!.subarray(start, start + length)).toString(),
    ),
  );

describe("a spot's own bytes of a run", () => {
  it("are that spot as its square has it, and nothing else is read", async () => {
    for (const { id } of spots) {
      const whole = read();
      const one = await loadOneSpot(whole, part(), at, run.pointer, square, id);
      expect(whole).not.toHaveBeenCalled();
      const all = await loadSpotSquares(read(), at, run.pointer, [square]);
      expect(one.spotSeries).toEqual({ [id]: all.spotSeries![id] });
      expect(one.spotCoverage?.[id]).toEqual(all.spotCoverage![id]);
    }
  });

  it("give way to the square when they cannot be read, so no run is left out", async () => {
    const bad = [
      async () => {
        throw new Error("no ranges here");
      },
      // Another spot's bytes.
      async (path: string) => {
        const { ids, sizes } = run.pointer.spots.packs!.squares[square];
        expect(ids[0]).toBe("a-strand");
        return part()(path, 0, sizes[0]);
      },
    ];
    for (const broken of bad) {
      const whole = read();
      const one = await loadOneSpot(
        whole,
        broken,
        at,
        run.pointer,
        square,
        "b-strand",
      );
      expect(whole).toHaveBeenCalledTimes(1);
      expect(one.spotSeries!["b-strand"]).toBeDefined();
    }
  });

  it("are not asked for from a run without packs", async () => {
    const { packs: _, ...old } = run.pointer.spots;
    const parts = part();
    const one = await loadOneSpot(
      read(),
      parts,
      at,
      { ...run.pointer, spots: old },
      square,
      "a-strand",
    );
    expect(parts).not.toHaveBeenCalled();
    expect(one.spotSeries!["a-strand"]).toBeDefined();
  });

  it("are cut from the whole file where the host answers no ranges", async () => {
    const [path, body] = run.files.find(([name]) => name.endsWith(".pack"))!;
    const { sizes } = run.pointer.spots.packs!.squares[square];
    const answers = [
      () => new Response(new Uint8Array(body)),
      () =>
        new Response(
          new Uint8Array(body.subarray(sizes[0], sizes[0] + sizes[1])),
          { status: 206 },
        ),
    ];
    for (const answer of answers) {
      const got = await readPart(path, sizes[0], sizes[1], async () =>
        answer(),
      );
      expect(Object.keys((got as { spotSeries: object }).spotSeries)).toEqual([
        "b-strand",
      ]);
    }
    await expect(
      readPart(
        path,
        0,
        sizes[0],
        async () => new Response("no", { status: 404 }),
      ),
    ).rejects.toThrow();
  });
});
