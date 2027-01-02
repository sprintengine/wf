/**
 * A spot's webcam (webcams.ts) on the canvas it is drawn on, over it the wind's
 * arrow and what the picture is. The engine is fetched and started once the
 * picture is in sight, so the forecast comes first.
 */
import { Moon, Pause, Play, Waves } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Force5, Pressable, Skeleton, Tag } from "../../../ui";
import { tv } from "../../../ui/tv";
import { stillWanted } from "../report/opening";
import { useHeights, useSpeed } from "../report/said";
import { compass } from "../spot";
import type { Conditions, Scene } from "./engine";
import { problemOf, type Problem } from "./WebcamProblem";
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
  night,
  onFail,
}: {
  webcam: Webcam;
  conditions: Conditions;
  wind: WebcamWind;
  /** The hour is after sunset, when the picture is nearly black: the label says why. */
  night: boolean;
  /** There is no picture, and why. */
  onFail: (why: Problem) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [drawn, setDrawn] = useState(false);
  // A phone may take the graphics card back once, as from a page left in the
  // background. The picture is then started again, on a canvas of its own.
  const [again, setAgain] = useState(false);
  // A reader who asks for less motion starts with it paused.
  const [playing, setPlaying] = useState(() => !stillWanted());
  // A finger cannot hover: a tap on a playing picture brings up pause for a moment.
  const [shown, setShown] = useState(false);
  const touched = useRef(false);
  useEffect(() => {
    if (!shown) return;
    const id = setTimeout(() => setShown(false), SHOWN_MS);
    return () => clearTimeout(id);
  }, [shown]);
  const tapped = (event: MouseEvent) => {
    if ((event.target as Element).closest("[data-webcam-play]")) return;
    if (touched.current && playing) setShown(!shown);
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
          onFailed: (why) => {
            if (!current) return;
            if (why === "lost" && !again) setAgain(true);
            else failed.current(why);
          },
        });
        if (!current) return made.stop();
        started = made;
        setScene(made);
      } catch (error) {
        if (current) failed.current(problemOf(error));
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
  }, [webcam, again]);

  // By its values, not by its identity: the page works it out on each render.
  const key = JSON.stringify(conditions);
  useEffect(() => {
    scene?.set(JSON.parse(key) as Conditions);
  }, [scene, key]);
  useEffect(() => {
    scene?.rest(!playing);
  }, [scene, playing]);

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
      onClick={tapped}
      data-webcam-picture
      data-drawn={drawn}
    >
      {!drawn && <Skeleton className="absolute inset-0 size-full" />}
      <canvas
        key={String(again)}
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
        <div className={s.part()}>
          <Tag tone="glass" className={s.label()} data-webcam-label>
            <Force5 short />
          </Tag>
          {night && (
            <Tag
              tone="glass"
              className={s.label({ className: "gap-1" })}
              data-webcam-night
            >
              <Moon size={16} aria-hidden="true" />
              Night
            </Tag>
          )}
        </div>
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
