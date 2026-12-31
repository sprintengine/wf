/**
 * Sending a video of a spot, from the spot's page: where to film it, for a spot
 * with no webcam yet ("where"), the video with when and where it was filmed
 * ("upload"), and thanks. Any video will do, one already on the phone too, and
 * a spot with a webcam takes more of them. It goes to the site's team and is
 * shown to nobody else (videos/api/router.ts).
 */
import { LocateFixed, Video } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { RidingSpot } from "../../../mcp/api/forecast";
import type { SiteAuth } from "../../../shared/web/auth";
import { said } from "../../../shared/web/http";
import {
  Button,
  Dialog,
  Field,
  FileButton,
  FileTile,
  TextArea,
  TextInput,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import {
  FELT_MAX_KN,
  NOTE_MAX,
  type VideoFacts,
} from "../../../videos/shared/types";
import { shoreFacing } from "../../../force5/src/shoreFacing";
import { useSpotPicture } from "../useSpotPicture";
import { compassWords } from "./compassWords";
import { readVideo } from "./fileFacts";
import { refusal, videoUpload } from "./send";
import { metresFrom, SpotMap, type Point } from "./SpotMap";
import { filmedFrom, standPoint, useHere, wayTo } from "./stand";
import { fieldOf, timeOf } from "./time";

export type VideoStep = "where" | "upload";

/** Opens this on a spot's page: /spot/kilcrea?video */
export const VIDEO_PARAM = "video";

const styles = tv({
  slots: {
    line: "m-0",
    quiet: "m-0 text-body text-ink-muted",
    error: "m-0 text-body text-warn",
    tile: "h-44 w-full",
    video: "max-h-72 w-full rounded-surface bg-photo-shade",
    file: "flex items-center justify-between gap-3 text-body text-ink-muted",
    wind: "grid grid-cols-2 gap-3",
  },
});

interface Chosen {
  file: File;
  url: string;
  facts: VideoFacts;
  upload: ReturnType<typeof videoUpload>;
}

const megabytes = (bytes: number) =>
  `${Math.max(1, Math.round(bytes / 1e6))} MB`;
const minutes = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, "0")}`;
/** What a field for a number holds, null when it is empty. */
const numberIn = (field: string) =>
  field.trim() === "" ? null : Number(field.replace(",", "."));

/** Keeps the screen on while `on`, since a phone that sleeps stops sending. */
function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    const lock = navigator.wakeLock.request("screen").catch(() => null);
    return () => void lock.then((held) => held?.release());
  }, [on]);
}

export default function VideoDialog({
  spot,
  step: first,
  auth,
  asked,
  onSignIn,
  onClose,
}: {
  spot: RidingSpot;
  /** Where to start, or null while it is closed. */
  step: VideoStep | null;
  auth: SiteAuth | null;
  /** The page is loading the sign-in, or has. */
  asked: boolean;
  onSignIn: () => void;
  onClose: () => void;
}) {
  const s = styles();
  const id = useId();
  const picture = useSpotPicture(spot);
  const facing = shoreFacing(spot.id);
  const stand = useMemo(() => standPoint(spot), [spot]);
  const [step, setStep] = useState<VideoStep | "sent">("upload");
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [filmed, setFilmed] = useState("");
  /** Where the rider put the pin. */
  const [moved, setMoved] = useState<Point | null>(null);
  const [wind, setWind] = useState("");
  const [gusts, setGusts] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const stop = useRef<AbortController | null>(null);
  const sending = progress !== null;
  const { here, finding, find } = useHere(first !== null && step === "where");
  useAwake(sending);

  const session = useRef(auth);
  session.current = auth;
  const forget = () => {
    setChosen(null);
    setFilmed("");
    setMoved(null);
    setWind("");
    setGusts("");
    setNote("");
    setError(null);
  };
  useEffect(() => {
    if (first === null) return;
    setStep(first);
    forget();
  }, [first]);
  const url = chosen?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  useEffect(() => () => stop.current?.abort(), []);

  const choose = ([file]: File[]) => {
    const no = refusal(file);
    setError(no);
    if (no) return;
    void readVideo(file).then((facts) => {
      setChosen({
        file,
        url: URL.createObjectURL(file),
        facts,
        upload: videoUpload(
          file,
          async () => (await session.current?.getToken()) ?? null,
        ),
      });
      setFilmed(facts.takenAt ? fieldOf(Date.parse(facts.takenAt)) : "");
      setMoved(null);
    });
  };

  const facts = chosen?.facts;
  const fromFile = useMemo<Point | null>(
    () =>
      facts && facts.lat !== null && facts.lon !== null
        ? { lat: facts.lat, lon: facts.lon }
        : null,
    [facts],
  );
  // The file's own time to the second, until the rider changes it.
  const theirs =
    facts?.takenAt && filmed === fieldOf(Date.parse(facts.takenAt))
      ? Date.parse(facts.takenAt)
      : null;
  const time = theirs ?? timeOf(filmed);
  const fromPhone = filmedFrom(here, time, spot);
  const at = moved ?? fromFile ?? fromPhone ?? stand;
  const { east, north } = metresFrom(spot, at);
  const away = Math.hypot(east, north) / 1000;
  const late = time !== null && time > Date.now() + 600_000;
  const windKn = numberIn(wind);
  const gustKn = numberIn(gusts);
  const wrong = (kn: number | null) =>
    kn !== null && !(kn >= 0 && kn <= FELT_MAX_KN);

  const send = () => {
    if (!chosen || time === null) return;
    const control = (stop.current = new AbortController());
    setError(null);
    setProgress(0);
    chosen.upload
      .send(
        {
          spotId: spot.id,
          filmedAt: new Date(time).toISOString(),
          timeFrom: theirs === null ? "rider" : "file",
          lat: at.lat,
          lon: at.lon,
          placeFrom: moved
            ? "rider"
            : fromFile
              ? "file"
              : fromPhone
                ? "phone"
                : "spot",
          felt: { windKn, gustKn, note: note.trim() || null },
          file: chosen.facts,
        },
        setProgress,
        control.signal,
      )
      .then(
        () => {
          setStep("sent");
          forget();
        },
        (reason: unknown) => {
          if (!control.signal.aborted) setError(said(reason));
        },
      )
      .finally(() => setProgress(null));
  };

  const place = `${stand.lat},${stand.lon}`;
  const signedIn = Boolean(auth?.signedIn);
  const title =
    step === "where"
      ? `Film ${spot.name} for us`
      : step === "sent"
        ? "Thanks, we have it"
        : "Upload your video";
  const actions =
    step === "where" ? (
      <>
        <Button
          variant="soft"
          href={`https://www.google.com/maps/dir/?api=1&destination=${place}`}
          target="_blank"
          rel="noopener"
        >
          Directions
        </Button>
        <Button variant="primary" onClick={() => setStep("upload")}>
          Upload
        </Button>
      </>
    ) : step === "sent" ? (
      <>
        <Button onClick={() => setStep("upload")}>Send another</Button>
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      </>
    ) : signedIn ? (
      <>
        <Button onClick={sending ? () => stop.current?.abort() : onClose}>
          Cancel
        </Button>
        <Button
          variant="primary"
          disabled={
            sending ||
            !chosen ||
            time === null ||
            late ||
            wrong(windKn) ||
            wrong(gustKn)
          }
          onClick={send}
        >
          {sending ? `Sending ${Math.floor(progress * 100)}%` : "Send"}
        </Button>
      </>
    ) : undefined;

  return (
    <Dialog
      open={first !== null}
      title={title}
      busy={sending}
      onClose={onClose}
      actions={actions}
    >
      {step === "where" && (
        <>
          {picture && (
            <SpotMap
              spot={spot}
              picture={picture}
              at={stand}
              facing={facing}
              here={here}
            />
          )}
          {here ? (
            <p className={s.line()} role="status">
              {wayTo(here, stand)}
            </p>
          ) : finding === "refused" ? (
            <p className={s.quiet()} role="status">
              We can’t see where you are
            </p>
          ) : (
            find && (
              <div>
                <Button
                  size="sm"
                  disabled={finding === "asking"}
                  onClick={find}
                >
                  <LocateFixed
                    size={16}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  {finding === "asking" ? "Finding you" : "Show where I am"}
                </Button>
              </div>
            )
          )}
          <p className={s.quiet()}>
            {facing !== null &&
              `Face ${compassWords(facing)}, out to the water. `}
            Keep a little of the ground in front of you in the shot.
          </p>
        </>
      )}
      {step === "sent" && (
        <p className={s.line()}>Hang tight, we’ll confirm this shortly.</p>
      )}
      {step === "upload" && !signedIn && (
        <SignIn auth={auth} asked={asked} onSignIn={onSignIn} />
      )}
      {step === "upload" && signedIn && !chosen && (
        <FileTile
          className={s.tile()}
          accept="video/*"
          aria-label="Choose a video"
          onFiles={choose}
        >
          <Video size={22} strokeWidth={1.75} aria-hidden="true" />
          Choose a video
        </FileTile>
      )}
      {step === "upload" && signedIn && chosen && (
        <>
          <video
            className={s.video()}
            // A phone draws nothing of a video at rest until it is given a moment.
            src={`${chosen.url}#t=0.1`}
            controls
            muted
            playsInline
            preload="metadata"
          />
          <div className={s.file()}>
            <span>
              {facts?.seconds ? `${minutes(facts.seconds)}, ` : ""}
              {megabytes(chosen.file.size)}
            </span>
            <FileButton
              size="sm"
              accept="video/*"
              disabled={sending}
              onFiles={choose}
            >
              Choose another
            </FileButton>
          </div>
          <Field
            label="Filmed"
            htmlFor={`${id}-filmed`}
            error={late ? "That time has not come yet" : undefined}
          >
            <TextInput
              id={`${id}-filmed`}
              type="datetime-local"
              value={filmed}
              max={fieldOf(Date.now())}
              onChange={(event) => setFilmed(event.target.value)}
            />
          </Field>
          {picture && (
            <Field
              label="Where you stood"
              hint={
                away > 2
                  ? `This is ${Math.round(away)} km from ${spot.name}. Tap the picture if that’s wrong.`
                  : "Tap the picture to move the pin"
              }
            >
              <SpotMap
                spot={spot}
                picture={picture}
                at={at}
                onMove={setMoved}
              />
            </Field>
          )}
          <div className={s.wind()}>
            <Field
              label="Wind, knots"
              optional
              htmlFor={`${id}-wind`}
              error={wrong(windKn) ? "Check this" : undefined}
            >
              <TextInput
                id={`${id}-wind`}
                inputMode="decimal"
                value={wind}
                onChange={(event) => setWind(event.target.value)}
              />
            </Field>
            <Field
              label="Gusts, knots"
              optional
              htmlFor={`${id}-gusts`}
              error={wrong(gustKn) ? "Check this" : undefined}
            >
              <TextInput
                id={`${id}-gusts`}
                inputMode="decimal"
                value={gusts}
                onChange={(event) => setGusts(event.target.value)}
              />
            </Field>
          </div>
          <Field label="What it was like" optional htmlFor={`${id}-note`}>
            <TextArea
              id={`${id}-note`}
              grow
              rows={2}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
          <p className={s.quiet()}>
            We use your video to improve our simulated webcams. Nobody else sees
            it.
          </p>
        </>
      )}
      {error !== null && (
        <p className={s.error()} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}

/** Signed out: the way in, which comes back to this dialog. */
function SignIn({
  auth,
  asked,
  onSignIn,
}: {
  auth: SiteAuth | null;
  asked: boolean;
  onSignIn: () => void;
}) {
  const [pressed, setPressed] = useState(false);
  const none = auth?.provider === "none";
  useEffect(() => {
    if (!pressed || !auth?.loaded) return;
    setPressed(false);
    if (auth.signedIn) return;
    window.history.replaceState(window.history.state, "", `?${VIDEO_PARAM}`);
    auth.signIn();
  }, [pressed, auth]);
  return (
    <div>
      <Button
        variant="primary"
        disabled={none || (asked && !auth?.loaded)}
        onClick={() => {
          setPressed(true);
          onSignIn();
        }}
      >
        {none ? "You can’t sign in right now" : "Sign in to upload"}
      </Button>
    </div>
  );
}
