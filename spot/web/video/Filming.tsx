/** The whole screen while filming: what the camera sees, the time and one button. */
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, Pressable } from "../../../ui";
import { tv } from "../../../ui/tv";
import type { Compass } from "./compass";
import { film, FILM_SECONDS_MAX, openCamera, type Film } from "./film";
import { useAwake } from "./useAwake";

const styles = tv({
  slots: {
    screen: "fixed inset-0 z-dialog bg-photo-shade",
    seen: "size-full object-contain",
    close: "absolute top-3 left-3",
    time: "absolute top-4 left-1/2 -translate-x-1/2 rounded-full  px-3 py-1 text-prose font-semibold text-photo-line tabular-nums",
    shoot:
      "absolute grid size-20 place-items-center rounded-full bg-photo-line portrait:bottom-8 portrait:left-1/2 portrait:-translate-x-1/2 landscape:top-1/2 landscape:right-8 landscape:-translate-y-1/2",
    dot: "block bg-photo-red transition-all duration-fast",
  },
  variants: {
    on: {
      true: { time: "bg-photo-tag", dot: "size-8 rounded-mark" },
      false: { time: "bg-photo-pill/60", dot: "size-15 rounded-full" },
    },
  },
});

export const minutes = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, "0")}`;

export function Filming({
  compass,
  onFilmed,
  onClose,
  onRefused,
}: {
  compass: Compass;
  onFilmed: (film: Film, heading: number | null) => void;
  onClose: () => void;
  /** No camera to be had: the rider said no, or there is none. */
  onRefused: () => void;
}) {
  const screen = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [filming, setFilming] = useState<ReturnType<typeof film> | null>(null);
  const [seconds, setSeconds] = useState(0);
  const says = useRef({ onFilmed, onRefused });
  says.current = { onFilmed, onRefused };
  const s = styles({ on: filming !== null });
  useAwake(true);

  useEffect(() => {
    let live = true;
    let got: MediaStream | null = null;
    const shut = () => got?.getTracks().forEach((track) => track.stop());
    openCamera().then(
      (stream) => {
        got = stream;
        if (!live) return shut();
        screen.current!.srcObject = stream;
        setStream(stream);
      },
      () => live && says.current.onRefused(),
    );
    return () => {
      live = false;
      shut();
    };
  }, []);

  useEffect(() => {
    if (!filming) return;
    let live = true;
    const from = performance.now();
    const clock = window.setInterval(() => {
      const past = (performance.now() - from) / 1000;
      setSeconds(past);
      if (past >= FILM_SECONDS_MAX) filming.stop();
    }, 250);
    void filming.done.then((made) => {
      if (!live) return;
      if (made) says.current.onFilmed(made, compass.heading());
      else says.current.onRefused();
    });
    return () => {
      live = false;
      window.clearInterval(clock);
      filming.stop();
    };
  }, [filming, compass]);

  return (
    <div
      className={s.screen()}
      role="dialog"
      aria-modal="true"
      aria-label="Film it"
    >
      <video ref={screen} className={s.seen()} autoPlay muted playsInline />
      {/* Not while it films: a film closed on is lost. */}
      {!filming && (
        <Button
          className={s.close()}
          icon
          size="lg"
          aria-label="Close"
          onClick={onClose}
        >
          <X size={22} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      )}
      <span className={s.time()} role="timer">
        {minutes(seconds)}
      </span>
      <Pressable
        className={s.shoot()}
        disabled={!stream}
        aria-label={filming ? "Stop filming" : "Start filming"}
        onClick={() => {
          if (filming) return filming.stop();
          compass.restart();
          try {
            setFilming(film(stream!));
          } catch {
            onRefused();
          }
        }}
      >
        <i className={s.dot()} />
      </Pressable>
    </div>
  );
}
