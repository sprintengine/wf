/**
 * A spot's webcam (webcams.ts) on the canvas it is drawn on, over it the wind's
 * arrow and what the picture is. The engine is fetched and started once the
 * picture is in sight, so the forecast comes first.
 */
import { Maximize2, Pause, Play, Waves } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Force5, Pressable, Tag } from "../../../ui";
import { tv } from "../../../ui/tv";
import { stillWanted } from "../report/opening";
import { useHeights, useSpeed } from "../report/said";
import { compass } from "../spot";
import type { Conditions } from "./conditions";
import type { Scene } from "./engine/sea";
import type { Webcam } from "./webcams";

/** How long a tap keeps pause in view. */
const SHOWN_MS = 3000;

const styles = tv({
  slots: {
    root: "group absolute inset-0 overflow-hidden bg-photo-shade",
    canvas:
      "absolute inset-0 size-full opacity-0 transition-opacity duration-base",
    // One line, or the conditions over the label where both do not fit on it.
    foot: "pointer-events-none absolute inset-x-2 bottom-2 flex flex-wrap-reverse items-center justify-between gap-1",
    label: "h-8 px-3",
    said: "h-8 gap-2 pr-1 pl-2 tabular-nums",
    part: "flex items-center gap-1",
    rule: "h-4 w-px bg-line-strong",
    open: "absolute inset-0 rounded-surface",
    mark: "absolute top-2 right-2 grid size-control-sm place-items-center rounded-full bg-glass text-ink backdrop-blur-glass reduced-transparency:bg-solid reduced-transparency:backdrop-filter-none",
    // As on a video: in the middle while it is paused, and gone once it plays until the pointer is over the picture.
    play: [
      "absolute top-1/2 left-1/2 grid size-16 -translate-1/2 place-items-center rounded-full bg-glass text-ink backdrop-blur-glass",
      "transition-opacity duration-fast reduced-transparency:bg-solid reduced-transparency:backdrop-filter-none",
    ],
  },
  variants: {
    drawn: { true: { canvas: "opacity-100" } },
    hidden: {
      true: {
        play: "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:opacity-100",
      },
    },
  },
});

export interface WebcamWind {
  kn: number;
  gust: number | null;
  /** The bearing it comes from. */
  from: number;
}

/** Which way is north in the view: straight ahead is up, as for the arrows. */
function Compass({ facing }: { facing: number }) {
  const way = (-facing * Math.PI) / 180,
    x = Math.sin(way),
    y = -Math.cos(way);
  return (
    <svg width={26} height={26} viewBox="-13 -13 26 26" aria-hidden="true">
      <circle r={12} className="fill-none stroke-line-strong" />
      <path
        d="M-3 9L0 -1L3 9L0 7Z"
        transform={`rotate(${Math.round(-facing)})`}
        className="fill-ink-muted"
      />
      <text
        x={x * 6.2}
        y={y * 6.2}
        dy="0.36em"
        textAnchor="middle"
        fontSize={10}
        className="fill-ink font-body font-semibold"
      >
        N
      </text>
    </svg>
  );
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
  onOpen,
  onFail,
}: {
  webcam: Webcam;
  conditions: Conditions;
  wind: WebcamWind;
  /** The forecast hour that is drawn: "14:00". */
  when: string;
  /** Hold the picture still, as while a larger one is open over it. */
  held?: boolean;
  /** Opens it large, where it is not already. */
  onOpen?: () => void;
  /** This browser cannot draw it. */
  onFail: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [drawn, setDrawn] = useState(false);
  // A reader who asks for less motion starts with it paused.
  const [playing, setPlaying] = useState(() => !stillWanted());
  // A finger cannot hover: the first tap on a playing picture brings up pause for a moment, and the next one opens it large.
  const [shown, setShown] = useState(false);
  const touched = useRef(false);
  useEffect(() => {
    if (!shown) return;
    const id = setTimeout(() => setShown(false), SHOWN_MS);
    return () => clearTimeout(id);
  }, [shown]);
  const tapped = (event: MouseEvent) => {
    const button = (event.target as Element).closest(
      "[data-webcam-play], [data-webcam-large]",
    );
    if (!touched.current || !playing || shown || button) return;
    event.stopPropagation();
    setShown(true);
  };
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
  const s = styles({ drawn, hidden: playing && !shown });
  return (
    <div
      className={s.root()}
      onPointerDownCapture={(event) => {
        touched.current = event.pointerType === "touch";
      }}
      onClickCapture={tapped}
      data-webcam-picture
      data-drawn={drawn}
    >
      <canvas
        ref={canvas}
        className={s.canvas()}
        role="img"
        aria-label={webcam.alt}
      />
      {onOpen && (
        <Pressable
          className={s.open()}
          aria-label={`See ${webcam.title} larger`}
          onClick={onOpen}
        >
          <span className={s.mark()} aria-hidden="true" data-webcam-large>
            <Maximize2 size={16} />
          </span>
        </Pressable>
      )}
      {drawn && (
        <Pressable
          className={s.play()}
          aria-label={playing ? "Pause the webcam" : "Play the webcam"}
          title={playing ? "Pause" : "Play"}
          onClick={() => {
            setPlaying(!playing);
            setShown(false);
          }}
          data-webcam-play
        >
          {playing ? (
            <Pause size={28} className="fill-current" aria-hidden="true" />
          ) : (
            <Play
              size={28}
              className="translate-x-0.5 fill-current"
              aria-hidden="true"
            />
          )}
        </Pressable>
      )}
      <div className={s.foot()}>
        <Tag tone="glass" className={s.label()} data-webcam-label>
          <span>
            <Force5 short /> model · {when} forecast
          </span>
        </Tag>
        <Tag tone="glass" className={s.said()}>
          {webcam.sill === null && beach !== null && (
            <>
              <span className={s.part()} data-webcam-waves>
                <Waves size={16} aria-hidden="true" />
                {main && <Arrow from={main.from} facing={webcam.facing} />}
                <span className="sr-only">Waves </span>
                {heights.text(beach)}
                {main && `, ${Math.round(main.t)} s`}
                {main && (
                  <span className="sr-only"> from {compass(main.from)}</span>
                )}
              </span>
              <span className={s.rule()} />
            </>
          )}
          <span className={s.part()} data-webcam-wind>
            <Arrow from={wind.from} facing={webcam.facing} />
            {speed.say(wind.kn)} {speed.unit}
            {gust !== null && `, gusts ${speed.say(gust)}`}
            <span className="sr-only"> from {compass(wind.from)}</span>
          </span>
          <Compass facing={webcam.facing} />
        </Tag>
      </div>
    </div>
  );
}
