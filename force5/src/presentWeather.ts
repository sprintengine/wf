// What a WMO present-weather code means, as a shape and a sentence: the table
// the dock's and the spot page's sky glyphs are drawn from, and the words the
// forecast server gives an agent for the same hour. Dependency-free, so the
// browser, the Pages worker and Node all load it as it is; surface.ts
// re-exports it beside the weather bundles' readers.

import * as weatherCopy from "../../copy/weather.js";
/**
 * The nine shapes the dock draws for present weather. A code table has far more
 * entries than a reader can tell apart at 18 pixels, so the groups are the ones
 * a rider acts on: is it clear, is it raining, is it thundering, can I see.
 */
export type WeatherIcon =
  | "clear"
  | "partly"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "showers"
  | "thunder"
  | "snow";

export interface PresentWeather {
  code: number;
  icon: WeatherIcon;
  /** What WMO 4677 says the code means, in plain words. */
  description: string;
}

/** 50–55, 60–65 and 70–75 encode intensity in pairs: slight, moderate, heavy. */
const INTENSITY = [
  weatherCopy.light,
  weatherCopy.moderate,
  weatherCopy.heavy,
] as const;
const graded = (noun: string) => (code: number) =>
  `${INTENSITY[Math.floor((code % 10) / 2)]} ${noun}`;

type Entry = [
  from: number,
  to: number,
  icon: WeatherIcon,
  words: string | ((code: number) => string),
];

/**
 * WMO code table 4677, grouped. DWD's `ww` is the model's own interpretation
 * code, not an observed report, so the words below describe the code and never
 * claim a measurement.
 */
const TABLE: readonly Entry[] = [
  [0, 0, "clear", weatherCopy.clearSky],
  [1, 1, "partly", weatherCopy.mostlyClear],
  [2, 2, "partly", weatherCopy.partlyCloudy],
  [3, 3, "cloudy", weatherCopy.cloudy],
  [4, 4, "fog", weatherCopy.smoky],
  [5, 5, "fog", weatherCopy.haze],
  [6, 9, "fog", weatherCopy.dustOrSandInTheAir],
  [10, 10, "fog", weatherCopy.mist],
  [11, 12, "fog", weatherCopy.shallowFog],
  [13, 13, "thunder", weatherCopy.lightningButNoThunder],
  [14, 16, "rain", weatherCopy.rainNearbyButNotHere],
  [17, 17, "thunder", weatherCopy.thunderButNoRain],
  [18, 18, "cloudy", weatherCopy.suddenStrongGusts],
  [19, 19, "cloudy", weatherCopy.funnelCloud],
  [20, 20, "drizzle", weatherCopy.drizzleOrLightSnowInThe],
  [21, 21, "rain", weatherCopy.rainInThePastHour],
  [22, 22, "snow", weatherCopy.snowInThePastHour],
  [23, 23, "snow", weatherCopy.rainAndSnowOrIceInThe],
  [24, 24, "drizzle", weatherCopy.freezingRainInThePastHour],
  [25, 25, "showers", weatherCopy.rainShowersInThePastHour],
  [26, 26, "snow", weatherCopy.snowShowersInThePastHour],
  [27, 27, "showers", weatherCopy.hailShowersInThePastHour],
  [28, 28, "fog", weatherCopy.fogInThePastHour],
  [29, 29, "thunder", weatherCopy.thunderstormInThePastHour],
  [30, 35, "fog", weatherCopy.sandstorm],
  [36, 39, "snow", weatherCopy.blowingSnow],
  [40, 47, "fog", weatherCopy.fog],
  [48, 49, "fog", weatherCopy.freezingFog],
  [50, 55, "drizzle", graded("drizzle")],
  [56, 57, "drizzle", weatherCopy.freezingDrizzle],
  [58, 59, "drizzle", weatherCopy.drizzleAndRain],
  [60, 65, "rain", graded("rain")],
  [66, 67, "rain", weatherCopy.freezingRain],
  [68, 69, "snow", weatherCopy.rainOrDrizzleWithSnow],
  [70, 75, "snow", graded("snow")],
  [76, 76, "snow", weatherCopy.tinyIceCrystals],
  [77, 77, "snow", weatherCopy.lightSnow],
  [78, 78, "snow", weatherCopy.aFewSnowflakes],
  [79, 79, "snow", weatherCopy.smallBitsOfIce],
  [80, 80, "showers", weatherCopy.lightRainShowers],
  [81, 81, "showers", weatherCopy.moderateOrHeavyRainShowers],
  [82, 82, "showers", weatherCopy.veryHeavyRainShowers],
  [83, 84, "showers", weatherCopy.showersOfRainAndSnow],
  [85, 86, "snow", weatherCopy.snowShowers],
  [87, 88, "showers", weatherCopy.showersOfSmallHail],
  [89, 90, "showers", weatherCopy.hailShowers],
  [91, 94, "thunder", weatherCopy.rainNowThunderInThePast],
  [95, 95, "thunder", weatherCopy.thunderstorm],
  [96, 96, "thunder", weatherCopy.thunderstormWithHail],
  [97, 97, "thunder", weatherCopy.heavyThunderstorm],
  [98, 98, "thunder", weatherCopy.thunderstormWithSandstorm],
  [99, 99, "thunder", weatherCopy.heavyThunderstormWithHail],
];

/**
 * One present-weather code as a shape and a sentence, or null when there is no
 * code — which the dock renders as an em dash, never as "clear". A code outside
 * the table is an absence too: inventing a shape for it would be worse than
 * saying nothing.
 */
export function presentWeather(
  code: number | null | undefined,
): PresentWeather | null {
  if (typeof code !== "number" || !Number.isInteger(code)) return null;
  const entry = TABLE.find(([from, to]) => code >= from && code <= to);
  if (!entry) return null;
  const [, , icon, words] = entry;
  return {
    code,
    icon,
    description: typeof words === "function" ? words(code) : words,
  };
}

/**
 * The sky as a present-weather group, from the model's code, or from its
 * cloud and rain where it gives no code: the spot page's sky glyph. A clear
 * or cloudy code over rain the model still counts (0.3 mm or more in the
 * hour's interval) is rain.
 */
export function skyOf(weather: {
  weather_code: number | null;
  rain_mm: number | null;
  cloud_pct: number | null;
}): WeatherIcon | null {
  const present = presentWeather(weather.weather_code);
  const raining = (weather.rain_mm ?? 0) >= 0.3;
  if (present) {
    const { icon } = present;
    if (raining && (icon === "clear" || icon === "partly" || icon === "cloudy"))
      return "rain";
    return icon;
  }
  if (raining) return "rain";
  if (weather.cloud_pct === null) return null;
  return weather.cloud_pct < 25
    ? "clear"
    : weather.cloud_pct < 70
      ? "partly"
      : "cloudy";
}
