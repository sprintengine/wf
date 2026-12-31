import { describe, expect, it } from "vitest";
import cover from "../../tests/fixtures/sky-cover.json";
import { mixWeather, seenCloud, skyCode, type MixStep } from "./weatherMix";

const HOUR = 3600000;
const step = (
  hour: number,
  values: MixStep["values"],
  hours: number | null = 1,
): MixStep => ({ time: hour * HOUR, hours, values });
const layers = (clcl: number, clcm = 0, clch = 0) => ({ clcl, clcm, clch });

describe("cloud as it is seen", () => {
  it.each(cover.cases)("$name", ({ low, medium, high, seen }) => {
    expect(Math.round(seenCloud(layers(low, medium, high))!)).toBe(seen);
  });
  it("is the model's total where it gives no layers, and unknown with neither", () => {
    expect(seenCloud({ clct: 70 })).toBe(70);
    expect(seenCloud({ clct: null })).toBeNull();
    expect(seenCloud(undefined)).toBeNull();
  });
});

describe("the weather mix", () => {
  const lead = [
    step(0, { ...layers(100), t2m: 6, precip: null, ww: 3 }, null),
    step(1, { ...layers(100), t2m: 6, precip: 0, ww: 3, pmsl: 1000 }),
    step(2, { ...layers(100), t2m: 7, precip: 0.3, ww: 61 }),
    step(3, { ...layers(100), t2m: 8, precip: 3, ww: 63 }),
  ];
  // Three-hourly, as ECMWF's: nothing falls in its interval.
  const coarse = [
    step(0, { ...layers(0), t2m: 3, precip: null }, null),
    step(3, { ...layers(0), t2m: 6, precip: 0 }, 3),
  ];

  it("averages the cloud and the air, reading a coarser run between its steps", () => {
    const mixed = mixWeather(lead, [lead, coarse]);
    expect(mixed.map((s) => s.values.clct)).toEqual([50, 50, 50, 50]);
    // The coarse run's air is 3, 4, 5 and 6 at the four hours.
    expect(mixed.map((s) => s.values.t2m)).toEqual([4.5, 5, 6, 7]);
    // What the mix does not touch is the lead's own.
    expect(mixed[1].values.pmsl).toBe(1000);
  });
  it("averages the rain over the lead's interval, a longer total spread over it", () => {
    const wet = [step(0, {}, null), step(3, { precip: 1.5 }, 3)];
    expect(mixWeather(lead, [lead, wet]).map((s) => s.values.precip)).toEqual([
      null,
      0.3,
      0.4,
      1.8,
    ]);
  });
  it("grades a dry sky from the mixed cloud, and keeps rain the models have", () => {
    const mixed = mixWeather(lead, [lead, coarse, coarse, coarse]);
    // Slight rain in one model of four, under 0.1 mm an hour over them, is a dry hour.
    expect(mixed.map((s) => s.values.ww)).toEqual([1, 1, 1, 63]);
  });
  it("never takes away fog, snow, ice or thunder", () => {
    for (const ww of [45, 66, 71, 95])
      expect(
        mixWeather(
          [step(3, { ...layers(100), precip: 0.2, ww })],
          [[step(3, { ...layers(100), precip: 0.2, ww })], coarse, coarse],
        )[0].values.ww,
      ).toBe(ww);
  });
  it("leaves out a run that does not reach the hour, and keeps the lead alone", () => {
    const short = [step(0, layers(0)), step(1, layers(0))];
    expect(mixWeather(lead, [lead, short]).map((s) => s.values.clct)).toEqual([
      50, 50, 100, 100,
    ]);
    const alone = mixWeather(
      [step(1, { ...layers(0, 0, 100), clct: 100, ww: 3 })],
      [[step(1, { ...layers(0, 0, 100), clct: 100, ww: 3 })]],
    );
    // A veil of high cloud and nothing under it is not an overcast day.
    expect(alone[0].values).toMatchObject({ clct: 50, ww: 2 });
  });
  it("reads across no gap wider than six hours", () => {
    const gappy = [step(0, layers(0)), step(9, layers(0))];
    expect(mixWeather(lead, [lead, gappy])[2].values.clct).toBe(100);
  });
  it("grades the sky at one and a half, three and a half and six and a half oktas", () => {
    expect([0, 18, 19, 43, 44, 81, 82, 100].map(skyCode)).toEqual([
      0, 0, 1, 1, 2, 2, 3, 3,
    ]);
  });
});
