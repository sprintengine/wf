/** What a webcam picture is drawn from: one hour of the forecast, in SI units. */
export interface Swell {
  /** Significant height, metres. */
  h: number;
  /** Period, seconds. */
  t: number;
  /** The bearing it comes from. */
  from: number;
}

export interface Conditions {
  time: number;
  /** Metres a second. */
  wind: number;
  gust: number;
  /** The bearing the wind comes from, true. */
  from: number;
  /** 0 clear to 1 overcast. */
  cloud: number;
  /** Millimetres an hour. */
  rain: number;
  /** How far one can see, metres. */
  vis: number;
  /** The sea's height above the lowest tide, metres. */
  tide: number;
  /** A lagoon behind a weir: how far its water stands above its usual level, metres. */
  rise: number;
  /** The open sea outside the bay: each train of waves, and all of them together. */
  swells: Swell[];
  hs: number;
  tp: number;
  dp: number;
  /** The forecast height off the beach itself, metres, where there is one. */
  beach: number | null;
}
