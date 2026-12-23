import { PALETTE, windColor } from "../force5/src/weather";
import * as mapGuideCopy from "../copy/mapGuide";

/** The bar runs from calm to this, in knots: the storm stops past it are rare. */
const TOP = 60;
const TICKS = [10, 20, 30, 40, 50];

/**
 * The wind scale the coloured wind is drawn on: the same for every rider,
 * generated from PALETTE stop for stop, with its knots under it. At full
 * strength: the coloured wind lies on the sea all but opaque (windLayer.ts),
 * so its colours are the scale's own.
 */
export function KnotScale() {
  const rgb = (kn: number) => `rgb(${windColor(kn).join(" ")})`;
  const gradient = `linear-gradient(90deg, ${[
    ...PALETTE.map(([kn]) => kn).filter((kn) => kn < TOP),
    TOP,
  ]
    .map((kn) => `${rgb(kn)} ${((kn / TOP) * 100).toFixed(1)}%`)
    .join(", ")})`;
  return (
    <figure
      className="knot-scale"
      aria-label={mapGuideCopy.windColoursBlueIsUnder10}
    >
      <div className="ks-bar" style={{ background: gradient }} />
      <div className="ks-ticks" aria-hidden="true">
        {TICKS.map((kn) => (
          <span key={kn} style={{ left: `${(kn / TOP) * 100}%` }}>
            {kn}
          </span>
        ))}
        <i>kn</i>
      </div>
    </figure>
  );
}
