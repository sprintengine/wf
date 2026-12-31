/** Which way the camera on a phone's back looks, by the phone's compass. */
const rad = (degrees: number) => (degrees * Math.PI) / 180;
const bearing = (east: number, north: number) =>
  ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;

/**
 * Degrees from north, from the turns a browser gives (W3C DeviceOrientation:
 * about the upright, then the phone's width, then its length), or null when it
 * looks nearly straight up or down.
 */
export function looking(alpha: number, beta: number, gamma: number) {
  const [a, b, g] = [rad(alpha), rad(beta), rad(gamma)];
  const east = -(
    Math.cos(a) * Math.sin(g) +
    Math.sin(a) * Math.sin(b) * Math.cos(g)
  );
  const north = -(
    Math.sin(a) * Math.sin(g) -
    Math.cos(a) * Math.sin(b) * Math.cos(g)
  );
  return Math.hypot(east, north) < 0.3 ? null : bearing(east, north);
}

/** What an iPhone adds: the way the top of the phone points. */
type Turned = DeviceOrientationEvent & {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
};

export interface Compass {
  /** Forgets what it has heard, as the filming starts. */
  restart(): void;
  /** The middle of what it has heard since, or null. */
  heading(): number | null;
  stop(): void;
}

/** Call from a press: an iPhone asks the rider, and only then. */
export function startCompass(): Compass {
  let east = 0;
  let north = 0;
  // An iPhone's turns count from wherever it lay: how far that is from north.
  let offset: number | null = null;
  const heard = (event: Event) => {
    const turned = event as Turned;
    const { alpha, beta, gamma, webkitCompassHeading: top } = turned;
    if (alpha === null || beta === null || gamma === null) return;
    if (top !== undefined) {
      // The top of the phone says nothing once the phone is held upright.
      const flat = Math.cos(rad(beta)) * Math.cos(rad(gamma)) > 0.5;
      if (flat && (turned.webkitCompassAccuracy ?? 0) >= 0)
        offset = 360 - top - alpha;
      if (offset === null) return;
    } else if (!turned.absolute) return;
    const to = looking(alpha + (offset ?? 0), beta, gamma);
    if (to === null) return;
    east += Math.sin(rad(to));
    north += Math.cos(rad(to));
  };
  const kind =
    "ondeviceorientationabsolute" in window
      ? "deviceorientationabsolute"
      : "deviceorientation";
  window.addEventListener(kind, heard);
  if (typeof DeviceOrientationEvent !== "undefined")
    void (
      DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<string>;
      }
    )
      .requestPermission?.()
      .catch(() => {});
  return {
    restart() {
      east = north = 0;
    },
    heading: () =>
      Math.hypot(east, north) < 0.5 ? null : bearing(east, north),
    stop: () => window.removeEventListener(kind, heard),
  };
}
