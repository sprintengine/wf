/**
 * The landing page's section on Force 5: a laptop with the site running on it
 * (landing/web/live.ts). It is on Kilcrea's page, and a finger drags along the
 * wind graph: the webcam is drawn anew for each hour.
 */
import { STARS_HREF } from "../../force5/src/siteNav";
import { Force5 } from "../../ui";

export function Simulator() {
  return (
    <section className="ld-ground ld-night ld-pad" id="force-5">
      <div className="ld-wrap">
        <h2 className="ld-rise">
          The <Force5 /> physics engine
        </h2>
        <p className="ld-lede ld-rise">
          We built a custom physics engine to simulate the conditions at each
          spot, based on wind, waves and our own bathymetry data.{" "}
          <a href={`${STARS_HREF}#force-5`}>How Force 5 works</a>
        </p>
        <div
          className="ld-mac ld-rise"
          data-scene="mac"
          role="img"
          aria-label="A laptop showing wingfoil.ie. It is on Kilcrea’s page. A finger drags along the wind graph, and the wind, the tide and the water in the webcam change with each hour."
        >
          <div className="ld-mac-lid">
            <div className="ld-mac-screen" data-screen>
              <i className="ld-mac-notch" />
              {["0", "1", "2", "3"].map((part) => (
                <img
                  key={part}
                  className={part === "0" ? "is-on" : undefined}
                  data-still={part}
                  src={`/landing/laptop-${part}.webp`}
                  alt=""
                  width="1280"
                  height="800"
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
