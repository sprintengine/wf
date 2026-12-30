/**
 * The landing page's section on Force 5: a laptop with the site running on it
 * (landing/web/live.ts). It starts on the Spot finder and opens Kilcrea's page,
 * with its webcam drawn from the forecast.
 */
import { STARS_HREF } from "../../force5/src/siteNav";
import { Force5 } from "../../ui";

export function Simulator() {
  return (
    <section className="ld-ground ld-night ld-pad" id="force-5">
      <div className="ld-wrap">
        <h2 className="ld-rise">
          The <Force5 /> physics model
        </h2>
        <p className="ld-lede ld-rise">
          We built our own custom physics model to simulate the conditions at
          each spot, based on wind, waves and our own bathymetry data.{" "}
          <a href={`${STARS_HREF}#force-5`}>How Force 5 works</a>
        </p>
        <div
          className="ld-mac ld-rise"
          data-scene="mac"
          role="img"
          aria-label="A laptop showing wingfoil.ie. A rider presses Kilcrea in the list of spots, and its page opens with its wind, its tide and a webcam drawn from the forecast."
        >
          <div className="ld-mac-lid">
            <div className="ld-mac-screen" data-screen>
              <i className="ld-mac-notch" />
              {["list", "spot"].map((part) => (
                <img
                  key={part}
                  className={part === "list" ? "is-on" : undefined}
                  data-still={part}
                  src={`/landing/laptop-${part}.webp`}
                  alt=""
                  width="1120"
                  height="700"
                  loading="lazy"
                  decoding="async"
                />
              ))}
              <i className="ld-tap" />
            </div>
          </div>
          <div className="ld-mac-base" />
        </div>
      </div>
    </section>
  );
}
