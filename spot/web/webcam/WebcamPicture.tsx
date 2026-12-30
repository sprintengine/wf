/**
 * A spot's webcam (webcams.ts) on the canvas it is drawn on, over it the wind's
 * arrow and what the picture is. The engine is fetched and started once the
 * picture is in sight, so the forecast comes first.
 */
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Force5, Pressable, Tag } from "../../../ui";
import { tv } from "../../../ui/tv";
import { stillWanted } from "../report/opening";
import { useHeights, useSpeed } from "../report/said";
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
    said: "ml-auto flex flex-col items-end gap-1",
    wind: "h-7 gap-1.5 pr-2.5 pl-1.5 tabular-nums",
    label: "h-7 px-2.5",
    // Over the card's own press target, with a thumb's 44px round it.
    play: [
      "absolute top-2 z-1 grid size-control-sm place-items-center rounded-full bg-glass text-ink backdrop-blur-glass",
      "reduced-transparency:bg-solid reduced-transparency:backdrop-filter-none",
      "pointer-coarse:before:absolute pointer-coarse:before:-inset-1.5",
    ],
  },
  variants: {
    drawn: { true: { canvas: "opacity-100" } },
    beside: { true: { play: "right-12" }, false: { play: "right-2" } },
  },
});

export interface WebcamWind {
  kn: number;
  gust: number | null;
  /** The bearing it comes from. */
  from: number;
}

/** The page's direction arrow (report/ShoreWind.tsx), turned to the view: up is away from the camera. */
function Arrow({ from, facing }: { from: number; facing: number }) {
  return (
    <svg
      width={18}
      height={18}
      viewBox="-12 -12 24 24"
      fill="none"
      strokeWidth={2.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="stroke-ink"
      aria-hidden="true"
    >
      <path
        d="M0 9.5V-9.5M-5.5 -4L0 -9.5L5.5 -4"
        transform={`rotate(${Math.round(from + 180 - facing)})`}
      />
    </svg>
  );
}

export function WebcamPicture({
  webcam,
  conditions,
  wind,
  when,
  held = false,
  beside = false,
  onFail,
}: {
  webcam: Webcam;
  conditions: Conditions;
  wind: WebcamWind;
  /** The forecast hour that is drawn: "14:00". */
  when: string;
  /** Hold the picture still, as while a larger one is open over it. */
  held?: boolean;
  /** Another mark is in the top right corner, so play and pause stands beside it. */
  beside?: boolean;
  /** This browser cannot draw it. */
  onFail: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [drawn, setDrawn] = useState(false);
  // A reader who asks for less motion starts with it paused.
  const [playing, setPlaying] = useState(() => !stillWanted());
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
          onStopped: () => {
            if (current) setPlaying(false);
          },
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
    scene?.rest(held || !playing);
  }, [scene, held, playing]);

  const speed = useSpeed();
  const gust = speed.gust(wind.kn, wind.gust);
  const heights = useHeights();
  // The height is all the waves together; the period and way are the biggest part's.
  const { beach } = conditions,
    parts = [...conditions.swells, conditions.chop ?? []].flat(),
    main = parts.sort((a, b) => b.h - a.h)[0];
  const s = styles({ drawn, beside });
  return (
    <div className={s.root()} data-webcam-picture data-drawn={drawn}>
      <canvas
        ref={canvas}
        className={s.canvas()}
        role="img"
        aria-label={webcam.alt}
      />
      {drawn && (
        <Pressable
          className={s.play()}
          aria-label={playing ? "Pause the webcam" : "Play the webcam"}
          title={playing ? "Pause" : "Play"}
          onClick={() => setPlaying(!playing)}
          data-webcam-play
        >
          {playing ? (
            <Pause size={16} aria-hidden="true" />
          ) : (
            <Play size={16} aria-hidden="true" />
          )}
        </Pressable>
      )}
      <div className={s.foot()}>
        <Tag tone="glass" className={s.label()} data-webcam-label>
          <span>
            <Force5 short /> model · {when} forecast
          </span>
        </Tag>
        <div className={s.said()}>
          {webcam.sill === null && beach !== null && (
            <Tag tone="glass" className={s.wind()} data-webcam-waves>
              {main && <Arrow from={main.from} facing={webcam.facing} />}
              <span>
                Waves {heights.text(beach)}
                {main && `, ${Math.round(main.t)} s from ${compass(main.from)}`}
              </span>
            </Tag>
          )}
          <Tag tone="glass" className={s.wind()} data-webcam-wind>
            <Arrow from={wind.from} facing={webcam.facing} />
            <span>
              {speed.say(wind.kn)} {speed.unit}
              {gust !== null && `, gusts ${speed.say(gust)}`} from{" "}
              {compass(wind.from)}
            </span>
          </Tag>
        </div>
      </div>
    </div>
  );
}
