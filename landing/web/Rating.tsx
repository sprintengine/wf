/**
 * The landing page's picture of the rider's settings, a tab and a screen for
 * each: how much wind they like, the stars that they give each wind direction,
 * and the angle that they can wing foil at. Then a spot on the map, with that
 * angle on it. A finger sets one screen, the card slides to the next, and so
 * on round (landing/web/rate.ts).
 */
import { useEffect, useRef, useState } from "react";
import { Segmented } from "../../ui";
import { rate } from "./rate";
import { RideMap } from "./RideMap";
import { scenePlayer } from "./scenes";

const STEPS = [
  { value: "strength", label: "Strength" },
  { value: "direction", label: "Direction" },
  { value: "angle", label: "Angle" },
  { value: "map", label: "On the map" },
] as const;

export function Rating() {
  const card = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof rate>>(null);
  const [step, setStep] = useState(0);
  /** The angles that the map shows, in degrees. */
  const [ride, setRide] = useState({ up: 0, down: 10 });
  useEffect(() => {
    if (!card.current) return;
    scene.current = rate(card.current, scenePlayer, setStep, setRide);
    return () => scene.current?.end();
  }, []);
  return (
    <div
      ref={card}
      className="ld-rate ld-rise"
      data-scene="rate"
      role="group"
      aria-label="An example of the settings"
    >
      <Segmented
        full
        className="ld-steps"
        aria-label="Setting"
        options={STEPS}
        value={STEPS[step].value}
        onChange={(value) =>
          scene.current?.open(STEPS.findIndex((s) => s.value === value))
        }
      />
      <div className="ld-screens">
        <div
          className="ld-slide"
          style={{ transform: `translateX(${-100 * step}%)` }}
        >
          <div
            aria-hidden={step !== 0}
            role="img"
            aria-label="The wind strength setting. As the lightest wind that the rider likes is dragged up from 11 knots, and the strongest down from 35, the stars on five spots change."
          >
            <p className="ld-who">
              For a rider who likes <b data-scene="rate-from">11</b> to{" "}
              <b data-scene="rate-to">35</b> knots
            </p>
            <div className="ld-track" data-scene="rate-track">
              <div className="ld-bar">
                <div className="ld-band" data-scene="rate-band" />
              </div>
              <div className="ld-ticks" data-scene="rate-ticks" />
              <div
                className="ld-knob"
                data-scene="rate-knob"
                data-name="Too light"
              />
              <div
                className="ld-knob"
                data-scene="rate-strong"
                data-name="Too strong"
              />
              <i className="ld-finger" data-scene="rate-finger" />
            </div>
            <div className="ld-spots" data-scene="rate-spots" />
          </div>
          <div
            aria-hidden={step !== 1}
            role="img"
            aria-label="The wind direction setting: a beach from above, with a dot for each way that the wind can meet it. As the onshore and cross-offshore dots are dragged towards the middle, the spots with those winds lose stars. Offshore wind always gets none."
          >
            <p className="ld-who">Drag a direction in to give it fewer stars</p>
            <div className="ld-pic is-web" data-scene="rate-web">
              <svg viewBox="-190 -140 380 280">
                <g />
                <circle className="ld-touch" r="17" />
              </svg>
            </div>
            <div className="ld-spots" data-scene="rate-shores" />
          </div>
          <div
            aria-hidden={step !== 2}
            role="img"
            aria-label="The riding angle setting: a board with the wind coming from the top, and the part of the circle that the rider can wing foil in. The edges are dragged to 20 degrees upwind and 30 degrees downwind."
          >
            <p className="ld-who">The angle you can wing foil at</p>
            <div className="ld-pic" data-scene="rate-angle">
              <svg viewBox="-6 0 312 300">
                <g />
                <circle className="ld-touch" r="17" />
              </svg>
            </div>
            <p className="ld-angles">
              <span>
                <b data-scene="rate-up">0°</b> upwind
              </span>
              <span>
                <b data-scene="rate-down">10°</b> downwind
              </span>
            </p>
          </div>
          <div
            aria-hidden={step !== 3}
            role="img"
            aria-label="Keel Beach from above, with a circle on it that shows where the rider can go in a west wind: out to sea on one side and home on the other. It has the angles that they have just set."
          >
            <p className="ld-who">Where you can ride at Keel Beach</p>
            <RideMap {...ride} />
            <p className="ld-angles">
              <span>
                <b>{ride.up}°</b> upwind
              </span>
              <span>
                <b>{ride.down}°</b> downwind
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
