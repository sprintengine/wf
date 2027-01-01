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
  /** The swells off the beach, each on its own. */
  swells: Swell[];
  /** The waves the wind raises there, or null where no model gives them. */
  chop: Swell | null;
  /** The open sea outside the bay, all of it together. */
  hs: number;
  tp: number;
  dp: number;
  /** The forecast height off the beach itself, metres, where there is one. */
  beach: number | null;
}

export type Failure = "lost" | "shader" | "blank";

export interface Scene {
  /** Draw other conditions: another hour, or the same one a little later. */
  set(conditions: Conditions): void;
  /** Hold the picture where it is, or let it move again. */
  rest(held: boolean): void;
  /** Stop drawing and let the graphics card's memory go. */
  stop(): void;
}

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  /** The device cannot keep up, so the picture has stopped as if it were paused. */
  onStopped: () => void;
  /** The first picture is on the canvas. */
  onReady: () => void;
  /** There is no picture, or no longer one. */
  onFailed: (why: Failure) => void;
}

export type View = () => Promise<(options: SceneOptions) => Promise<Scene>>;

export const malahideNorth: View;

export const portraneRocks: View;

export const portraneBeach: View;

export const towerBay: View;

export const donabate: View;

export const donabateTower: View;

export const donabateSmallBeach: View;

export const northBeach: View;

export const northBeachRocks: View;

export const northBeachNorthEnd: View;
