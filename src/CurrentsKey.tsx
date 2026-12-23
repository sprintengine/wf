import { CURRENTS_CAVEAT } from "../force5/src/currents";
import { TIDAL_STREAM_SITES } from "../force5/src/tidalStreams";
import * as mapGuideCopy from "../copy/mapGuide";
import { fill } from "../copy/fillNodes";

/**
 * The Currents layer's part of the map's information: what its arrows are,
 * where they come from, and the caveat. A chunk of its own, loaded when the
 * dialog opens, so the page carries none of it until then.
 */
export default function CurrentsKey() {
  return (
    <>
      <dl className="cur-key">
        <dt>
          <svg width="34" height="20" viewBox="0 0 34 20" aria-hidden="true">
            <path className="cur-k-model" d="M4 10H29M23 6.5L30 10L23 13.5" />
          </svg>
        </dt>
        <dd>{mapGuideCopy.theArrowPointsTheWayThe}</dd>
        <dt>
          <svg width="34" height="20" viewBox="0 0 34 20" aria-hidden="true">
            <path
              className="cur-k-stream"
              d="M4 10H29M23 6.5L30 10L23 13.5M5 10L1 6M9 10L5 6"
            />
          </svg>
        </dt>
        <dd>{mapGuideCopy.anArrowWithATailMeans}</dd>
      </dl>
      <p>{mapGuideCopy.thisForecastCoversThreeDaysAnd}</p>
      <ul className="cur-sites">
        {TIDAL_STREAM_SITES.map((site) => (
          <li key={site.id}>
            {fill(mapGuideCopy.nameUpToSpringKnotsKnWhen, {
              name: <b>{site.name}</b>,
              springKnots: site.flood.springKnots,
              springKnots2: site.ebb.springKnots,
            })}{" "}
            {site.sources.map((source, index) => (
              <span key={source.url}>
                {index ? ", " : mapGuideCopy.from}
                <a href={source.url} target="_blank" rel="noreferrer">
                  {source.title.split(":")[0]}
                </a>
              </span>
            ))}
            .
          </li>
        ))}
      </ul>
      <p className="ip-small">
        {fill(mapGuideCopy.currentsCaveatTheMarineInstituteSaysYou, {
          currentsCaveat: CURRENTS_CAVEAT,
        })}
      </p>
    </>
  );
}
