import { describe, expect, it } from "vitest";
import { DEFAULT_RIDER, type Rider } from "../../force5/src/stars";
import {
  irishZone,
  type ForecastHour,
  type HourWind,
} from "../../mcp/api/forecast";
import {
  HOUR,
  clock,
  clockZone,
  compass,
  darkRuns,
  dayLeadText,
  dayLeads,
  dayAhead,
  dayNames,
  daySun,
  foldText,
  dublinDate,
  dublinMidnight,
  goodWindArcs,
  forecastDays,
  groupDays,
  gustJumps,
  hoursZone,
  meanBearing,
  nextMidnight,
  bestHour,
  nextGoodWindow,
  type SpotRow,
  rowHours,
  rowWarning,
  rowWater,
  shadeBands,
  shoreSummary,
  skyStopsOn,
  spotRows,
  tideCurve,
  tideHeightAt,
  windArcs,
  gustShown,
  windIn,
  windSay,
  windWords,
  type TideTurn,
  type SpotDay,
  FACING_UNKNOWN,
  shoreHeading,
  shoreWords,
  summariseDay,
} from "./spot";

const wind = (knots: number, deg = 270, gust: number | null = null) =>
  ({
    wind_kn: knots,
    min_kn: knots - 1,
    max_kn: knots + 1,
    gust_kn: gust,
    gust_max_kn: gust,
    direction_deg: deg,
    direction: compass(deg),
    agreement: "high",
    models: 5,
    lead: "harmonie",
    gust_lead: null,
  }) satisfies HourWind;

const hour = (
  iso: string,
  knots: number | null,
  daylight = true,
  deg = 270,
): ForecastHour => ({
  time: iso,
  local: iso,
  daylight,
  wind: knots === null ? null : wind(knots, deg),
});

describe("Irish time", () => {
  it("dates an instant on the Irish calendar, across the clock change", () => {
    // 23:30 UTC on 10 Oct is 00:30 on the 11th in Irish summer time.
    expect(dublinDate(Date.parse("2026-10-10T23:30:00Z"))).toBe("2026-10-11");
    // After the clocks go back (25 Oct 2026), UTC and Irish time agree.
    expect(dublinDate(Date.parse("2026-11-10T23:30:00Z"))).toBe("2026-11-10");
    expect(clock(Date.parse("2026-10-11T12:00:00Z"))).toBe("13:00");
  });

  it("finds the instant an Irish day starts, and the next one", () => {
    expect(new Date(dublinMidnight("2026-10-11")).toISOString()).toBe(
      "2026-10-10T23:00:00.000Z",
    );
    expect(new Date(dublinMidnight("2026-11-11")).toISOString()).toBe(
      "2026-11-11T00:00:00.000Z",
    );
    // The day the clocks go back is 25 hours long.
    expect(nextMidnight("2026-10-25") - dublinMidnight("2026-10-25")).toBe(
      25 * HOUR,
    );
  });

  it("names the zone the clocks are on, across both changes", () => {
    const at = (iso: string) => Date.parse(iso);
    // The clocks go back at 01:00 UTC on Sun 25 Oct 2026: 01:59 IST, then
    // 01:00 GMT.
    expect(clockZone(at("2026-10-25T00:59:00Z"))).toBe("IST");
    expect(clockZone(at("2026-10-25T01:00:00Z"))).toBe("GMT");
    expect(clockZone(at("2026-10-26T13:00:00Z"))).toBe("GMT");
    expect(clockZone(at("2027-01-15T12:00:00Z"))).toBe("GMT");
    // And forward at 01:00 UTC on Sun 28 Mar 2027.
    expect(clockZone(at("2027-03-28T00:59:00Z"))).toBe("GMT");
    expect(clockZone(at("2027-03-28T01:00:00Z"))).toBe("IST");
    expect(clockZone(at("2026-07-11T12:00:00Z"))).toBe("IST");
    // Every hour for a year agrees with the MCP's label for it.
    for (
      let t = at("2026-03-01T00:00:00Z");
      t < at("2027-04-01T00:00:00Z");
      t += HOUR
    )
      expect(clockZone(t)).toBe(irishZone(t));
  });

  it("names a day's hours by the zone most of them are on", () => {
    const hours = (date: string) =>
      Array.from(
        { length: (nextMidnight(date) - dublinMidnight(date)) / HOUR },
        (_, i) => dublinMidnight(date) + i * HOUR,
      );
    expect(hoursZone(hours("2026-10-24"))).toBe("IST");
    // The day the clocks go back: two hours of IST, then twenty-three of GMT.
    const back = hours("2026-10-25");
    expect(back).toHaveLength(25);
    expect(back.filter((t) => clockZone(t) === "IST")).toHaveLength(2);
    expect(hoursZone(back)).toBe("GMT");
    expect(hoursZone(hours("2026-10-26"))).toBe("GMT");
    // The day they go forward: one hour of GMT, then IST.
    expect(hoursZone(hours("2027-03-28"))).toBe("IST");
    expect(hoursZone(hours("2027-03-27"))).toBe("GMT");
  });

  it("dates a day ahead from a week on, when an earlier day has the same name", () => {
    const at = Date.parse("2026-12-31T15:00:00Z");
    expect(dayAhead("2027-01-06", at)).toBe("Wed");
    expect(dayAhead("2027-01-07", at)).toBe("Thu 7 Jan");
    expect(dayAhead("2027-01-13", at)).toBe("Wed 13 Jan");
  });

  it("names today and tomorrow, then the weekday", () => {
    const now = Date.parse("2026-10-09T10:00:00Z"); // a Friday
    expect(dayNames("2026-10-09", now).relative).toBe("Today");
    expect(dayNames("2026-10-10", now).relative).toBe("Tomorrow");
    const sunday = dayNames("2026-10-11", now);
    expect(sunday.relative).toBe("Sunday");
    expect(sunday.short).toBe("Sun");
    expect(sunday.full).toBe("Sunday 11 October");
  });
});

describe("the shore", () => {
  it("finds the cross and cross-on arcs either side of onshore", () => {
    // A west-facing beach: WSW to WNW is onshore (within 30° of west), E
    // offshore; cross-on and cross run from 30° to 110° either side of west.
    const arcs = goodWindArcs(270);
    expect(arcs.map((a) => `${a.from}–${a.to}`)).toEqual(["S–SW", "NW–N"]);
  });

  it("keeps an arc whole when it runs through north", () => {
    // Facing north: onshore N, the arcs either side of it.
    const arcs = goodWindArcs(0);
    expect(arcs.map((a) => `${a.from}–${a.to}`)).toEqual(["NE–E", "W–NW"]);
    const wide = windArcs(0, ["onshore", "cross-on", "cross"]);
    expect(wide.map((a) => `${a.from}–${a.to}`)).toEqual(["W–E"]);
  });

  it("says it in one line, or nothing where the facing is unknown", () => {
    expect(shoreSummary(292.5)).toBe(
      "Faces WNW · best in SSW–WSW or NNW–NNE winds",
    );
    expect(shoreSummary(null)).toBeNull();
  });
});

describe("wind", () => {
  it("converts knots into the reader's units", () => {
    expect(windIn(15.4, "kn")).toBe(15);
    expect(windIn(19.44, "m/s")).toBe(10);
    expect(windIn(10, "km/h")).toBe(19);
  });

  it("writes a wind in Force as its force: a figure, a line, words", () => {
    expect(windIn(18, "bft")).toBe(5);
    expect(windSay(18, "bft")).toBe("F5");
    expect(windSay(18, "kn")).toBe("18");
    expect(windWords(18, "bft")).toBe("Force 5");
    expect(windWords(18, "kn")).toBe("18 kn");
  });

  it("leaves out a gust in the wind's own force, in Force only", () => {
    expect(gustShown(17, 20, "bft")).toBeNull();
    expect(gustShown(17, 23, "bft")).toBe(23);
    expect(gustShown(17, 20, "kn")).toBe(20);
    expect(gustShown(17, null, "kn")).toBeNull();
  });

  it("averages directions as vectors, weighted by speed", () => {
    expect(
      meanBearing([
        { deg: 350, weight: 1 },
        { deg: 10, weight: 1 },
      ]),
    ).toBeCloseTo(0, 5);
    expect(
      meanBearing([
        { deg: 225, weight: 10 },
        { deg: 270, weight: 10 },
      ]),
    ).toBeCloseTo(247.5, 5);
    expect(meanBearing([])).toBeNull();
  });
});

describe("rows", () => {
  const now = Date.parse("2026-10-09T10:20:00Z");
  const hours = Array.from({ length: 24 * 5 }, (_, i) =>
    hour(
      new Date(Date.parse("2026-10-08T23:00:00Z") + i * HOUR).toISOString(),
      14,
    ),
  );

  it("starts at today's Irish midnight, hourly for three days from now then three-hourly", () => {
    const rows = rowHours(hours, now);
    // 00:00 in Ireland, on summer time.
    expect(new Date(rows[0].time).toISOString()).toBe(
      "2026-10-08T23:00:00.000Z",
    );
    const fine = rows.filter((row) => row.step === 1);
    // 00:00 to 10:00 Irish time today, then the 72 hours from now.
    expect(fine.at(-1)!.time).toBe(Date.parse("2026-10-12T09:00:00Z"));
    expect(fine).toHaveLength(72 + 11);
    const coarse = rows.filter((row) => row.step === 3);
    expect(coarse.length).toBeGreaterThan(0);
    // Every coarse row sits on an Irish hour divisible by three.
    for (const row of coarse)
      expect(Number(clock(row.time).slice(0, 2)) % 3).toBe(0);
  });

  it("rates daylight rows only, and works out the shore angle for all", () => {
    const rows = spotRows(
      [
        hour("2026-10-09T11:00:00Z", 16, true, 225),
        hour("2026-10-09T21:00:00Z", 16, false, 225),
      ],
      now,
      270,
      DEFAULT_RIDER,
    );
    expect(rows[0].rating?.stars).toBeGreaterThan(0);
    expect(rows[0].shore).toBe("cross-on");
    expect(rows[1].rating).toBeNull();
    expect(rows[1].shore).toBe("cross-on");
  });
});

describe("Met Éireann warnings on the rows", () => {
  const now = Date.parse("2026-10-09T06:00:00Z");
  const warned = (
    iso: string,
    level: "yellow" | "orange" | "red" | null,
  ): ForecastHour => ({
    ...hour(iso, 16, true, 225),
    ...(level && {
      warning: { level, ids: [level], replaces_rating: level !== "yellow" },
    }),
  });

  it("takes the stars away under orange and red, and keeps them under yellow", () => {
    const rows = spotRows(
      [
        warned("2026-10-09T11:00:00Z", null),
        warned("2026-10-09T12:00:00Z", "yellow"),
        warned("2026-10-09T13:00:00Z", "orange"),
        warned("2026-10-09T14:00:00Z", "red"),
      ],
      now,
      270,
      DEFAULT_RIDER,
    );
    const stars = rows[0].rating!.stars;
    expect(stars).toBeGreaterThan(0);
    expect(rows.map((row) => row.rating?.stars ?? null)).toEqual([
      stars,
      stars,
      null,
      null,
    ]);
    expect(rows.map((row) => row.warning?.level ?? null)).toEqual([
      null,
      "yellow",
      "orange",
      "red",
    ]);
  });

  it("gives a three-hour row every warning over its three hours", () => {
    const byTime = new Map(
      [
        warned("2026-10-12T09:00:00Z", "yellow"),
        warned("2026-10-12T10:00:00Z", null),
        warned("2026-10-12T11:00:00Z", "orange"),
        warned("2026-10-12T12:00:00Z", null),
      ].map((h) => [Date.parse(h.time), h]),
    );
    const at = Date.parse("2026-10-12T09:00:00Z");
    expect(rowWarning(byTime, at, 3)).toEqual({
      level: "orange",
      ids: ["yellow", "orange"],
      replaces_rating: true,
    });
    expect(rowWarning(byTime, at, 1)).toEqual({
      level: "yellow",
      ids: ["yellow"],
      replaces_rating: false,
    });
    expect(rowWarning(byTime, at + HOUR, 1)).toBeNull();
  });
});

describe("bathing water notices on the rows", () => {
  const now = Date.parse("2026-10-09T06:00:00Z");
  const watered = (iso: string, replaces: boolean | null): ForecastHour => ({
    ...hour(iso, 16, true, 225),
    ...(replaces !== null && {
      water: { ids: [replaces ? "ban" : "may"], replaces_rating: replaces },
    }),
  });

  it("takes the stars under a prohibition, and keeps them beside any other notice", () => {
    const rows = spotRows(
      [
        watered("2026-10-09T11:00:00Z", null),
        watered("2026-10-09T12:00:00Z", false),
        watered("2026-10-09T13:00:00Z", true),
      ],
      now,
      270,
      DEFAULT_RIDER,
    );
    const stars = rows[0].rating!.stars;
    expect(stars).toBeGreaterThan(0);
    expect(rows.map((row) => row.rating?.stars ?? null)).toEqual([
      stars,
      stars,
      null,
    ]);
    expect(rows.map((row) => row.water?.replaces_rating ?? null)).toEqual([
      null,
      false,
      true,
    ]);
  });

  it("gives a three-hour row every notice over its three hours", () => {
    const byTime = new Map(
      [
        watered("2026-10-12T09:00:00Z", false),
        watered("2026-10-12T10:00:00Z", null),
        watered("2026-10-12T11:00:00Z", true),
      ].map((h) => [Date.parse(h.time), h]),
    );
    const at = Date.parse("2026-10-12T09:00:00Z");
    expect(rowWater(byTime, at, 3)).toEqual({
      ids: ["may", "ban"],
      replaces_rating: true,
    });
    expect(rowWater(byTime, at + HOUR, 1)).toBeNull();
  });
});

describe("days", () => {
  const now = Date.parse("2026-10-09T06:00:00Z");
  const rider: Rider = { ...DEFAULT_RIDER, wings: [] };
  // A Friday: dark until 07, light 12–18 kn from the SW, dark from 19.
  const friday = Array.from({ length: 18 }, (_, i) => {
    const h = 6 + i;
    const daylight = h >= 7 && h < 19;
    return hour(
      `2026-10-09T${String(h).padStart(2, "0")}:00:00Z`,
      daylight ? 12 + (h % 7) : 8,
      daylight,
      225,
    );
  });

  it("summarises each Irish day's wind from its daylight rows, and rates no day", () => {
    const days = groupDays(spotRows(friday, now, 270, rider));
    // 23:00 UTC is already Saturday in Ireland.
    expect(days.map((d) => d.date)).toEqual(["2026-10-09", "2026-10-10"]);
    const [day] = days;
    expect(day.windMin).toBe(12);
    expect(day.windMax).toBe(18);
    expect(compass(day.direction!)).toBe("SW");
    expect(day.rows.some((row) => row.rating && row.rating.stars > 0)).toBe(
      true,
    );
    expect(day).not.toHaveProperty("stars");
    expect(day).not.toHaveProperty("best");
    const saturday = days[1];
    expect(saturday.windMin).toBeNull();
  });

  it("folds the dark rows either side of the light ones", () => {
    const rows = spotRows(friday, now, 270, rider);
    const { before, light, after } = darkRuns(rows);
    expect(before).toHaveLength(1);
    expect(light).toHaveLength(12);
    expect(after).toHaveLength(5);
    expect(darkRuns(rows.slice(0, 1)).light).toEqual([]);
  });

  it("names the folds by the sun the stars are rated by, not by the rows", () => {
    const rows = spotRows(friday, now, 270, rider);
    const { before, after } = darkRuns(rows);
    const sun = {
      firstLight: Date.parse("2026-10-09T06:21:00Z"),
      sunrise: Date.parse("2026-10-09T06:55:00Z"),
      sunset: Date.parse("2026-10-09T17:59:00Z"),
      lastLight: Date.parse("2026-10-09T18:33:00Z"),
    };
    expect(foldText("before", before, sun, true)).toBe("Before sunrise 07:55");
    expect(foldText("after", after, sun, true)).toBe("After sunset 18:59");
    // Late today, nothing but night left: not "dark till midnight".
    expect(foldText("before", after, sun, false)).toBe(
      "Dark for the rest of the day",
    );
    // With no sun to go by, the rows' own edges.
    const none = {
      firstLight: null,
      sunrise: null,
      sunset: null,
      lastLight: null,
    };
    expect(foldText("before", before, none, true)).toBe("Dark till 08:00");
    expect(foldText("after", after, none, true)).toBe("Dark from 20:00");
  });
});

describe("the days there is a forecast for", () => {
  const day = (date: string, windMax: number | null, hasWind = true) => ({
    ...summariseDay(date, []),
    windMax,
    hasWind,
  });
  it("ends before a day whose wind stops before its first light", () => {
    const days = [
      day("2026-09-26", 9),
      day("2026-09-27", 15),
      day("2026-09-28", null),
    ];
    expect(forecastDays(days).map((d) => d.date)).toEqual([
      "2026-09-26",
      "2026-09-27",
    ]);
  });
  it("keeps the one day there is, though its daylight is over", () => {
    expect(forecastDays([day("2026-09-26", null)])).toHaveLength(1);
    expect(forecastDays([day("2026-09-26", null, false)])).toEqual([]);
  });
});

describe("tide", () => {
  const t = (iso: string) => Date.parse(iso);
  const turns: TideTurn[] = [
    { time: t("2026-10-09T03:00:00Z"), tide: "high", height: 4 },
    { time: t("2026-10-09T09:12:00Z"), tide: "low", height: 1 },
    { time: t("2026-10-09T15:24:00Z"), tide: "high", height: 4.2 },
  ];

  it("passes through every turn and half way at mid-tide", () => {
    expect(tideHeightAt(turns, turns[0].time)).toBeCloseTo(4);
    expect(tideHeightAt(turns, turns[1].time)).toBeCloseTo(1);
    expect(tideHeightAt(turns, t("2026-10-09T06:06:00Z"))).toBeCloseTo(2.5);
  });

  it("is flat at a turn and steepest at mid-tide (cosine, not straight lines)", () => {
    const near = tideHeightAt(turns, turns[1].time - 10 * 60000)!;
    const mid = tideHeightAt(turns, t("2026-10-09T06:06:00Z"))!;
    const midNext = tideHeightAt(turns, t("2026-10-09T06:16:00Z"))!;
    expect(near - 1).toBeLessThan(mid - midNext);
  });

  it("does not extrapolate past the published turns", () => {
    expect(tideHeightAt(turns, t("2026-10-09T02:00:00Z"))).toBeNull();
    expect(tideHeightAt(turns, t("2026-10-09T16:00:00Z"))).toBeNull();
    const curve = tideCurve(
      turns,
      t("2026-10-09T00:00:00Z"),
      t("2026-10-10T00:00:00Z"),
      30,
    );
    expect(curve[0].time).toBe(turns[0].time);
    expect(curve.at(-1)!.time).toBeLessThanOrEqual(turns[2].time);
  });
});

describe("daylight", () => {
  // Brandon Bay, on an October day.
  const sun = daySun(52.27, -10.0, "2026-10-09");

  it("orders first light, sunrise, sunset and last light", () => {
    expect(sun.firstLight).toBeLessThan(sun.sunrise!);
    expect(sun.sunrise).toBeLessThan(sun.sunset!);
    expect(sun.sunset).toBeLessThan(sun.lastLight!);
    expect(clock(sun.sunrise!)).toMatch(/^0[78]:/);
    expect(clock(sun.sunset!)).toMatch(/^1[89]:/);
  });

  it("shades night and twilight across the day, and nothing in daylight", () => {
    const start = dublinMidnight("2026-10-09");
    const end = nextMidnight("2026-10-09");
    const bands = shadeBands(sun, start, end);
    expect(bands.map((b) => b.kind)).toEqual([
      "night",
      "twilight",
      "twilight",
      "night",
    ]);
    expect(bands[0].from).toBe(start);
    expect(bands[3].to).toBe(end);
    expect(bands[1].to).toBe(sun.sunrise);
    expect(bands[2].from).toBe(sun.sunset);
  });

  it("shades the whole day when the sun never rises", () => {
    expect(
      shadeBands(
        { firstLight: null, sunrise: null, sunset: null, lastLight: null },
        0,
        10,
      ),
    ).toEqual([{ kind: "night", from: 0, to: 10 }]);
  });
});

describe("gusts", () => {
  it("marks a gust that jumps ten knots or sixty per cent", () => {
    expect(gustJumps(8, 13)).toBe(true);
    expect(gustJumps(20, 29)).toBe(false);
    expect(gustJumps(20, 30)).toBe(true);
    expect(gustJumps(12, null)).toBe(false);
  });
});

describe("the one model the stars come from", () => {
  const now = Date.parse("2026-10-21T06:00:00Z");
  const from = { model: "harmonie", then: "ecmwf" };
  // A Wednesday: HARMONIE's run ends at 21:00 UTC (22:00 Irish), ECMWF after.
  const led = (
    iso: string,
    lead: string | null,
    daylight = true,
  ): ForecastHour => {
    const h = hour(iso, lead === null ? null : 15, daylight);
    return lead === null || !h.wind ? h : { ...h, wind: { ...h.wind, lead } };
  };
  const hours = [
    led("2026-10-21T16:00:00Z", "harmonie"),
    led("2026-10-21T17:00:00Z", "harmonie"),
    led("2026-10-21T20:00:00Z", "harmonie", false),
    led("2026-10-21T21:00:00Z", "ecmwf", false),
    led("2026-10-21T22:00:00Z", null, false),
    led("2026-10-21T23:00:00Z", "ecmwf", false),
  ];
  const rows = spotRows(hours, now, 270, DEFAULT_RIDER);

  it("names who rates a day in its header only when it is not just the model chosen", () => {
    expect(dayLeads(rows, from)).toEqual([]);
    const later = spotRows(
      [
        led("2026-10-22T10:00:00Z", "harmonie"),
        led("2026-10-22T11:00:00Z", "ecmwf"),
        led("2026-10-22T12:00:00Z", "ecmwf"),
      ],
      Date.parse("2026-10-22T06:00:00Z"),
      270,
      DEFAULT_RIDER,
    );
    expect(dayLeads(later, from)).toEqual(["harmonie", "ecmwf"]);
    expect(dayLeadText(dayLeads(later, from))).toBe("HARMONIE, then ECMWF");
    expect(dayLeads(later.slice(1), from)).toEqual(["ecmwf"]);
    // A rider who chose ECMWF needs no saying of it.
    expect(dayLeads(later.slice(1), { model: "ecmwf", then: "ecmwf" })).toEqual(
      [],
    );
  });
});

describe("where the sky stops", () => {
  // A day of hours from 06:00 to 21:00, light from 08:00 to 18:00, with the
  // sky model's weather up to (not including) `sky` o'clock.
  const day = (date: string, sky: number) =>
    ({
      date,
      rows: Array.from({ length: 16 }, (_, i) => {
        const at = 6 + i;
        return {
          time: Date.parse(`${date}T${String(at).padStart(2, "0")}:00:00Z`),
          hour: {
            daylight: at >= 8 && at <= 18,
            weather: at < sky ? { air_c: 12 } : undefined,
          },
        };
      }),
    }) as unknown as SpotDay;

  it("is the first day whose light the sky no longer reaches", () => {
    const days = [day("2026-10-20", 24), day("2026-10-21", 14)];
    expect(skyStopsOn([...days, day("2026-10-22", 0)])).toBe("2026-10-21");
  });

  it("passes over a day whose sky runs out only after dark", () => {
    const days = [day("2026-10-21", 20), day("2026-10-22", 0)];
    expect(skyStopsOn([...days, day("2026-10-23", 0)])).toBe("2026-10-22");
  });

  it("is no day where the sky reaches them all", () => {
    expect(skyStopsOn([day("2026-10-20", 24), day("2026-10-21", 24)])).toBe(
      null,
    );
  });
});

describe("the header's shore", () => {
  it("gives a beach its facing and the winds it wants", () => {
    expect(shoreHeading("kilcrea")).toEqual({
      kind: "facing",
      facing: 163,
      best: ["ENE–ESE", "SSW–W"],
    });
  });

  it("says nothing of the shore at a spot on the water, like any other spot", () => {
    expect(shoreHeading("malahide-estuary")).toBeNull();
    expect(shoreWords(null, true)).toBeNull();
  });

  it("still says a beach's facing is unknown where it is", () => {
    for (const id of ["bertra", "rossbeigh", "fi-white-strand-doonbeg"])
      expect(shoreHeading(id), id).toEqual({
        kind: "unknown",
        text: FACING_UNKNOWN,
      });
    expect(FACING_UNKNOWN).toBe(
      "We don't know which way this beach faces, so the stars only use the wind speed",
    );
    expect(shoreWords(null, false)).toBe("beach direction not known");
    expect(shoreWords("cross-off", false)).toBe("cross-offshore");
  });
});

describe("bestHour", () => {
  const T = Date.parse("2026-11-06T09:00:00Z");
  const H = 3600000;
  const day = (stars: number[], from = 0) =>
    stars.map((n, i) => ({
      time: T + (from + i) * H,
      rating: { stars: n },
      hour: { daylight: n >= 0, wind: {} },
    })) as unknown as SpotRow[];
  const rising = (time: number) => (time - T) / H;

  it("is the fullest tide within a star of the best", () => {
    const rows = day([5, 4, 4, 3, 3]);
    expect(bestHour(rows, T, rising)).toBe(T + 2 * H);
    expect(bestHour(rows, T, () => null)).toBe(T);
  });

  it("leaves out the last hour of light, and is still today's after dark", () => {
    const rows = day([4, 4, 4, -1, -1]);
    expect(bestHour(rows, T + 4 * H, rising)).toBe(T + H);
  });

  it("is the next day's where today has no light in the rows", () => {
    const rows = [...day([-1, -1]), ...day([5, 5, 5], 24)];
    expect(bestHour(rows, T, rising)).toBe(T + 25 * H);
    expect(bestHour(day([-1, -1]), T, rising)).toBeNull();
  });
});

describe("nextGoodWindow", () => {
  const T = Date.parse("2026-11-06T09:00:00Z");
  const H = 3600000;
  const row = (at: number, stars: number | null, step = 1) =>
    ({
      time: T + at * H,
      step,
      rating: stars === null ? null : { stars },
    }) as unknown as SpotRow;

  it("is the first run of hours with three stars or more, past lesser ones", () => {
    const rows = [
      row(0, 1),
      row(1, 2),
      row(2, 3),
      row(3, 5),
      row(4, 4),
      row(5, 2),
      row(6, 5),
    ];
    expect(nextGoodWindow(rows, T)).toEqual({
      from: T + 2 * H,
      to: T + 5 * H,
      stars: 5,
      best: T + 3 * H,
      good: true,
    });
  });

  it("goes to the first of its best hours", () => {
    expect(nextGoodWindow([row(0, 4), row(1, 3), row(2, 4)], T)?.best).toBe(T);
  });

  it("falls back on the first run with any stars, not called good", () => {
    expect(nextGoodWindow([row(0, 0), row(1, 2), row(2, 1)], T)).toEqual({
      from: T + H,
      to: T + 3 * H,
      stars: 2,
      best: T + H,
      good: false,
    });
  });

  it("leaves out hours gone, and is null with no stars ahead", () => {
    expect(nextGoodWindow([row(0, 4), row(1, 0)], T + 2 * H)).toBeNull();
    expect(nextGoodWindow([row(0, null), row(1, 0)], T)).toBeNull();
  });

  it("holds the hour now, and runs across a three-hour row to its end", () => {
    expect(nextGoodWindow([row(0, 3), row(1, 0)], T + H / 2)?.from).toBe(T);
    expect(nextGoodWindow([row(0, 3, 3)], T)?.to).toBe(T + 3 * H);
  });
});
