import {
  FOIL_CLEARANCE_METRES,
  FOIL_ZOOM_NOTE,
  levelLine,
  surveyLine,
  type FoilArea,
} from "../force5/src/foilDepth";
import * as mapGuideCopy from "../copy/mapGuide";
import { fill } from "../copy/fillNodes";
import { say } from "../copy/fill";

/**
 * The key to the tidal-depth layer, in the map's information dialog
 * (src/MapInfo.tsx) rather than over the chart: the three colours, the tide
 * and the hour they are drawn for, a tapped point's water, and what the
 * picture cannot know. With the layer off (another field, or none, on the
 * map), the colours and where to turn it on: the Tide chip.
 */
export default function FoilLegend({
  on,
  far = false,
  area,
  station,
  tide,
  sea = null,
  when,
  readout,
  error,
  clearance = FOIL_CLEARANCE_METRES,
  floor = -5,
}: {
  /** The layer is drawn; off, there is no tide or survey to report. */
  on: boolean;
  /** The chart is out past the layer's zoom, so nothing of it is drawn. */
  far?: boolean;
  area: FoilArea | null;
  station: string | null;
  /** The water level the colours are drawn for, above LAT. */
  tide: number | null;
  /** Behind a weir, the station's tide that `tide` follows; else null. */
  sea?: number | null;
  /** "Sat 18:00". */
  when: string;
  readout: string | null;
  error: string | null;
  clearance?: number;
  /** The depth cut, metres above LAT (the index's floorMetres, −5). */
  floor?: number;
}) {
  return (
    <div className="foil-key">
      {!on ? (
        <p className="foil-at">{mapGuideCopy.waterDepthIsOffToSee}</p>
      ) : far ? (
        <p className="foil-at" data-foil-far>
          {fill(mapGuideCopy.youAreZoomedTooFarOut, {
            foilZoomNote: FOIL_ZOOM_NOTE,
          })}
        </p>
      ) : error ? (
        <p className="foil-at is-error" role="status">
          {error}
        </p>
      ) : area && station ? (
        <p
          className="foil-at"
          role="status"
          data-foil-tide={tide ?? ""}
          data-foil-sea={sea ?? tide ?? ""}
        >
          {tide === null
            ? say(mapGuideCopy.thereIsNoTideForecastAt, { station, time: when })
            : `${when} · ${levelLine(tide, station, sea ?? undefined)}`}
        </p>
      ) : (
        <p className="foil-at">{mapGuideCopy.loadingTheDepths}</p>
      )}
      <p className="foil-small fk-title">{mapGuideCopy.depthOfTheWaterAtThe}</p>
      <div
        className="fk-scale"
        aria-hidden="true"
        style={{
          // The map's own scale (depthScale), 0 to 6 m.
          background: `linear-gradient(to right, var(--map-foil-edge) 0%, var(--map-foil-shallow) ${((clearance - 0.02) / 6) * 100}%, var(--map-foil-enough) ${(clearance / 6) * 100}%, var(--map-foil-deep) 50%, var(--map-foil-deeper) 100%)`,
        }}
      />
      <div className="fk-ticks" aria-hidden="true">
        <span>0</span>
        <span style={{ left: `${(clearance / 6) * 100}%` }}>{clearance} m</span>
        <span style={{ left: "50%" }}>3 m</span>
        <span style={{ left: "100%" }}>6 m+</span>
      </div>
      <p className="foil-small" data-foil-floor>
        {fill(mapGuideCopy.thisChangesAsTheTideComes, { metres: -floor })}
      </p>
      <ul>
        <li>
          <i className="fk fk-enough" aria-hidden="true" />
          {fill(mapGuideCopy.deepEnoughClearanceMOrMore, { clearance })}
        </li>
        <li>
          <i className="fk fk-shallow" aria-hidden="true" />
          {mapGuideCopy.tooShallowForYourFoil}
        </li>
        <li>
          <i className="fk fk-line" aria-hidden="true" />
          {mapGuideCopy.theEdgeOfTheWater}
        </li>
        <li>
          <i className="fk fk-dry" aria-hidden="true" />
          {mapGuideCopy.drySandOrRock}
        </li>
      </ul>
      {on &&
        !far &&
        (readout ? (
          <p className="foil-probe">{readout}</p>
        ) : (
          <p className="foil-small">{mapGuideCopy.tapTheWaterOnTheMap}</p>
        ))}
      <p className="foil-small">
        {mapGuideCopy.theseDepthsAreAGuideOnly}
        {on && area
          ? say(mapGuideCopy.depthsFromArea, { area: surveyLine(area) })
          : ""}
      </p>
    </div>
  );
}
