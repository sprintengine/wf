/**
 * The landing page's section on Force 5: Donabate beach as the forecast has
 * it, drawn live by the spot page's own webcam, and under it what it is worked
 * out from. The words and the still pictures are here. What moves is a bundle
 * of its own (./SimulatorLive.tsx), asked for when the reader is near it, and
 * the stills stand where it cannot be drawn.
 */
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import type { Conditions } from "../../spot/web/webcam/conditions";

const live = () => import("./SimulatorLive");
const LivePicture = lazy(() =>
  live().then((module) => ({ default: module.LivePicture })),
);
const GroundPicture = lazy(() =>
  live().then((module) => ({ default: module.GroundPicture })),
);

const shot = (name: string) => `/landing/${name}.webp`;

/** Turns true once the element is within `margin` of the screen. */
function useNear(margin: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const watch = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setNear(true);
        watch.disconnect();
      },
      { rootMargin: margin },
    );
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [margin]);
  return [ref, near] as const;
}

const STEPS = [
  {
    kind: "tide",
    title: "Nearly ten years of satellite pictures",
    text: "We sorted them by the tide, to see where the water reaches at every level.",
    alt: "Donabate beach from above, at low tide with a wide strip of sand and at high tide with almost none.",
  },
  {
    kind: "seabed",
    title: "Our own map of the shallows",
    text: "The tide that covers each patch of sand tells us how high it is.",
    alt: "The same beach as a map of its depth, with the tide coming in and going out over it.",
  },
  {
    kind: "waves",
    title: "Every swell, over that seabed",
    text: "Force 5 works out how each swell slows, turns and grows on its way to the beach.",
    alt: "The same beach with the forecast's swells rolling in, bending as the water gets shallower.",
  },
] as const;

export function Simulator() {
  const [picture, pictureNear] = useNear("300px 0px");
  const [steps, stepsNear] = useNear("300px 0px");
  /** The hour that is drawn, which the swells over the seabed are too. */
  const [hour, setHour] = useState<Conditions | null>(null);
  return (
    <section className="ld-ground ld-night ld-pad" id="force-5">
      <div className="ld-wrap">
        <h2 className="ld-rise">
          We simulate the sea, <em>so you can see it before you go.</em>
        </h2>
        <p className="ld-lede ld-rise">
          This is the forecast for Donabate beach, drawn by Force 5, our own
          wind and wave model. It’s not a camera, so it can show you the days
          ahead too.
        </p>
        <div className="ld-sim ld-rise" ref={picture}>
          <img
            className="ld-sim-still"
            src={shot("simulator")}
            alt="Donabate beach, looking south along the sand, with the waves that the forecast gives."
            width="1088"
            height="613"
            loading="lazy"
            decoding="async"
          />
          {pictureNear && (
            <Suspense fallback={null}>
              <LivePicture onHour={setHour} />
            </Suspense>
          )}
        </div>
        <h3 className="ld-how ld-rise">
          It starts with our own map of the beach, made from satellite pictures.
        </h3>
        <div className="ld-steps" ref={steps}>
          {STEPS.map(({ kind, title, text, alt }) => (
            <figure className="ld-step ld-rise" key={kind}>
              <div
                className={`ld-step-ground is-${kind}`}
                role="img"
                aria-label={alt}
              >
                <img
                  src={shot("donabate-low")}
                  alt=""
                  width="720"
                  height="720"
                  loading="lazy"
                  decoding="async"
                />
                {kind === "tide" ? (
                  <>
                    <img
                      src={shot("donabate-high")}
                      alt=""
                      width="720"
                      height="720"
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="ld-step-tag">Low tide</span>
                    <span className="ld-step-tag">High tide</span>
                  </>
                ) : (
                  stepsNear && (
                    <Suspense fallback={null}>
                      <GroundPicture kind={kind} hour={hour} />
                    </Suspense>
                  )
                )}
              </div>
              <figcaption>
                <h4>{title}</h4>
                <p>{text}</p>
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="ld-sources">
          Contains modified Copernicus Sentinel data 2017–2026. The deeper
          seabed is from the INFOMAR and EMODnet surveys.
        </p>
      </div>
    </section>
  );
}
