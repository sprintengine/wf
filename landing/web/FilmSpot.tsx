/**
 * Filming a spot for the community, on the landing page: the screen a rider
 * sends their video from, on a phone, and behind it the webcam that is made of
 * it, with its water moving (landing/web/scenes.ts).
 */
import { ADD_WEBCAM_HREF } from "../../force5/src/siteNav";
import { Force5 } from "../../ui";
import { Phone } from "./Phone";
import { markVisited } from "./visitor";

export function FilmTile() {
  return (
    <article className="ld-tile is-film ld-rise">
      <div className="ld-tile-words">
        <h3>Film your favourite spot</h3>
        <p>
          Upload a video, and we’ll turn it into a simulated webcam for the
          community with our <Force5 /> physics engine.
        </p>
        <a
          className="ld-btn is-line"
          href={ADD_WEBCAM_HREF}
          onClick={() => markVisited()}
        >
          Add a webcam
        </a>
      </div>
      <div className="ld-film">
        <div
          className="ld-film-webcam"
          data-scene="webcam"
          role="img"
          aria-label="The simulated webcam at Portrane: rocks at the shore, and waves moving over the sea behind them."
        >
          <img
            src="/landing/webcam.webp"
            alt=""
            width="1280"
            height="720"
            loading="lazy"
            decoding="async"
          />
          <video muted loop playsInline preload="none" tabIndex={-1} />
          <span>Portrane</span>
        </div>
        <Phone aria-label="The page where a rider adds a webcam: their video of the same rocks, a map with the way it looks, and Send.">
          <img
            className="is-on"
            src="/landing/phone-webcam.webp"
            alt=""
            width="402"
            height="815"
            loading="lazy"
            decoding="async"
          />
        </Phone>
      </div>
    </article>
  );
}
