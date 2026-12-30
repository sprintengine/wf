/**
 * A spot's webcam (webcams.ts) on the canvas it is drawn on, over it the wind's
 * arrow and what the picture is. The engine is fetched and started once the
 * picture is in sight, so the forecast comes first.
 */
import { useEffect, useRef, useState } from "react";
import { Tag } from "../../../ui";
import { tv } from "../../../ui/tv";
import { stillWanted } from "../report/opening";
import { useSpeed } from "../report/said";
import { compass } from "../spot";
import type { Conditions } from "./conditions";
import type { Scene } from "./engine/sea";
import type { Webcam } from "./webcams";

const styles = tv({
  slots: {
    root: "absolute inset-0 overflow-hidden bg-photo-shade",
    canvas:
      "absolute inset-0 size-full opacity-0 transition-opacity duration-base",
    // Wraps upward: the wind over the label where both do not fit on a line.
    foot: "pointer-events-none absolute inset-x-2 bottom-2 flex flex-wrap-reverse items-start justify-between gap-2",
    // The arrow lies on the water over the wind's figures.
    wind: "ml-auto grid justify-items-center",
    arrow: "h-18 w-18 fill-photo-line stroke-photo-shade opacity-90",
  },
  variants: { drawn: { true: { canvas: "opacity-100" } } },
});

export interface WebcamWind {
  kn: number;
  gust: number | null;
  /** The bearing it comes from. */
  from: number;
}

export function WebcamPicture({
  webcam,
  conditions,
  wind,
  when,
  held = false,
  onFail,
}: {
  webcam: Webcam;
  conditions: Conditions;
  wind: WebcamWind;
  /** The forecast hour that is drawn: "14:00". */
  when: string;
  /** Hold the picture still, as while a larger one is open over it. */
  held?: boolean;
  /** This browser cannot draw it. */
  onFail: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [drawn, setDrawn] = useState(false);
  const failed = useRef(onFail);
  useEffect(() => {
    failed.current = onFail;
  });

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let current = true;
    let started: Scene | null = null;
    const start = async () => {
      try {
        const engine = await webcam.load();
        if (!current) return;
        const made = await engine({
          canvas: element,
          still: stillWanted(),
          onReady: () => {
            if (current) setDrawn(true);
          },
        });
        if (!current) return made.stop();
        started = made;
        setScene(made);
      } catch {
        if (current) failed.current();
      }
    };
    const eye = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      eye.disconnect();
      void start();
    });
    eye.observe(element);
    return () => {
      current = false;
      eye.disconnect();
      started?.stop();
      setScene(null);
      setDrawn(false);
    };
  }, [webcam]);

  // By its values, not by its identity: the page works it out on each render.
  const key = JSON.stringify(conditions);
  useEffect(() => {
    scene?.set(JSON.parse(key) as Conditions);
  }, [scene, key]);
  useEffect(() => {
    scene?.rest(held);
  }, [scene, held]);

  const speed = useSpeed();
  const gust = speed.gust(wind.kn, wind.gust);
  const s = styles({ drawn });
  return (
    <div className={s.root()} data-webcam-picture data-drawn={drawn}>
      <canvas
        ref={canvas}
        className={s.canvas()}
        role="img"
        aria-label={webcam.alt}
      />
      <div className={s.foot()}>
        <Tag tone="glass" data-webcam-label>
          Force 5 simulation · {when} forecast
        </Tag>
        <div className={s.wind()} data-webcam-wind>
          {/* Up is away from the camera, and it is tilted as the water is: the
              way the wind blows over the water in view. */}
          <svg
            viewBox="0 0 48 48"
            strokeWidth={1.5}
            strokeLinejoin="round"
            aria-hidden="true"
            className={s.arrow()}
            style={{
              transform: `perspective(180px) rotateX(58deg) rotate(${Math.round(wind.from + 180 - webcam.facing)}deg)`,
            }}
          >
            <path d="M24 3 38 21H28.5V45H19.5V21H10Z" />
          </svg>
          <Tag tone="glass" className="tabular-nums">
            {speed.say(wind.kn)} {speed.unit}
            {gust !== null && `, gusts ${speed.say(gust)}`} from{" "}
            {compass(wind.from)}
          </Tag>
        </div>
      </div>
    </div>
  );
}
