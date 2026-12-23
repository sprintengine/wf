import { CURRENTS_CAVEAT } from "../force5/src/currents";
import { TIDAL_STREAM_SITES } from "../force5/src/tidalStreams";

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
        <dd>
          The arrow points the way the water is moving. A longer arrow means
          faster water. Zoom in to see the speed.
        </dd>
        <dt>
          <svg width="34" height="20" viewBox="0 0 34 20" aria-hidden="true">
            <path
              className="cur-k-stream"
              d="M4 10H29M23 6.5L30 10L23 13.5M5 10L1 6M9 10L5 6"
            />
          </svg>
        </dt>
        <dd>
          An arrow with a tail means the tide is coming in through a channel. A
          plain arrow means it is going out. A circle means the water is nearly
          still.
        </dd>
      </dl>
      <p>
        This forecast covers three days and comes from the Marine Institute. It
        doesn&rsquo;t show narrow channels or harbour mouths well, so for the
        places below we use published sailing guides instead. The speeds are for
        the bigger tides.
      </p>
      <ul className="cur-sites">
        {TIDAL_STREAM_SITES.map((site) => (
          <li key={site.id}>
            <b>{site.name}</b>: up to {site.flood.springKnots} kn when the tide
            is coming in, and {site.ebb.springKnots} kn when it is going out.{" "}
            {site.sources.map((source, index) => (
              <span key={source.url}>
                {index ? ", " : "From "}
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
        {CURRENTS_CAVEAT} The Marine Institute says you must not rely on its
        forecasts for safety. Forecast © Marine Institute, CC BY 4.0.
      </p>
    </>
  );
}
