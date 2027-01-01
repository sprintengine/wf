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
          The way the water is moving. Longer is faster. Zoom in for the speed.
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
          In a channel: with a tail on the flood, without one on the ebb. A
          circle is slack water.
        </dd>
      </dl>
      <h2>
        Channels <small>at spring tides</small>
      </h2>
      <table className="mi-models">
        <tbody>
          {TIDAL_STREAM_SITES.map((site) => (
            <tr key={site.id}>
              <th scope="row">{site.name}</th>
              <td>flood {site.flood.springKnots}&nbsp;kn</td>
              <td>ebb {site.ebb.springKnots}&nbsp;kn</td>
              <td className="mi-tag">
                {site.sources.map((source, index) => (
                  <span key={source.url}>
                    {index ? ", " : ""}
                    <a href={source.url} target="_blank" rel="noreferrer">
                      {source.title.split(":")[0]}
                    </a>
                  </span>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mi-sm">
        Everywhere else is the Marine Institute&rsquo;s three-day forecast.
      </p>
      <p className="ip-small">
        {CURRENTS_CAVEAT} Forecast © Marine Institute, CC BY 4.0.
      </p>
    </>
  );
}
