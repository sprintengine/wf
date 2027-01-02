/**
 * A view for a webcam, filmed at a spot or anywhere on the coast, at
 * /add-webcam: what a webcam is and what one earns, and the ways to film it
 * here or choose a video; then the video, the place, the way it looks and a
 * name on one screen, and thanks. It goes to the site's
 * team and is shown to nobody else (videos/api/router.ts).
 */
import { Video } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { CHART_HREF, spotHref } from "../../../force5/src/siteNav";
import {
  distanceKm,
  loadSpots,
  type RidingSpot,
} from "../../../mcp/api/forecast";
import { WORTH } from "../../../points/shared/types";
import { SiteAuthProvider, useSiteAuth } from "../../../shared/web/auth";
import { siteSource } from "../../../shared/web/forecastSource";
import { FEATURES } from "../../../shared/web/features";
import { said } from "../../../shared/web/http";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { RiderSync } from "../../../shared/web/useRiderSync";
import { ADD_WEBCAM_TITLE } from "../../../site/shared/pageTitle";
import {
  Button,
  Field,
  FileButton,
  Force5,
  Heading,
  TextInput,
} from "../../../ui";
import { PageBoundary } from "../../../ui/Failed";
import { tv } from "../../../ui/tv";
import {
  NAME_MAX,
  type FacingSource,
  type VideoFacts,
} from "../../../videos/shared/types";
import { SpotFrame } from "../Frame";
import { pointsWords } from "../points/ClimbBar";
import { startCompass, type Compass } from "./compass";
import { readVideo } from "./fileFacts";
import { canFilm } from "./film";
import { Filming, minutes } from "./Filming";
import type PlaceMap from "./PlaceMap";
import type { Point } from "./PlaceMap";
import { refusal, videoUpload } from "./send";
import { fieldOf, timeOf } from "./time";
import { useAwake } from "./useAwake";
import pair from "./video-and-webcam.webp";
import { useWhereabouts, type Fix } from "./whereabouts";

const styles = tv({
  slots: {
    page: "mx-auto flex w-full max-w-dialog-wide flex-1 flex-col gap-3 pt-3 pb-safe-4",
    // Opening: the picture over the words, and on a laptop beside them.
    open: "mx-auto flex w-full max-w-page flex-1 flex-col gap-4 pt-3 pb-safe-4 wide:my-auto wide:grid wide:flex-none wide:grid-cols-7 wide:items-center wide:gap-10 wide:py-8",
    pair: "relative m-0 aspect-16/10 shrink-0 overflow-hidden rounded-dialog bg-photo-shade wide:col-span-4 wide:aspect-4/3",
    seam: "absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-photo-line",
    words: "flex flex-1 flex-col gap-3.5 wide:col-span-3 wide:gap-5",
    why: "m-0 text-prose text-pretty text-ink-2",
    how: "m-0 text-prose text-pretty text-ink-muted",
    reward: "flex items-center gap-3.5",
    stack: "flex shrink-0 items-center",
    badge: "size-14",
    coin: "-ml-3 grid size-14 place-items-center rounded-full bg-chart-magenta font-display text-lead tracking-tight text-ground italic ring-3 ring-ground",
    earns: "grid text-body text-ink-muted",
    points: "text-prose text-ink",
    line: "m-0 text-prose",
    at: "ml-auto text-body text-ink-muted tabular-nums",
    ways: "grid gap-2.5 wide:mt-2 wide:flex",
    quiet: "m-0 text-body text-ink-muted",
    error: "m-0 text-body text-warn",
    clip: "relative h-40 shrink-0 overflow-hidden rounded-surface bg-photo-shade wide:h-56",
    film: "size-full object-cover",
    pill: "absolute bottom-2.5 left-2.5 rounded-full bg-photo-pill/80 px-3 py-1 text-body font-medium text-photo-line tabular-nums",
    pillRight: "right-2.5 left-auto",
    again: "absolute top-2 right-2",
    map: "flex min-h-52 flex-1 flex-col",
    noMap: "m-auto",
    said: "flex flex-wrap items-baseline justify-between gap-x-3",
    done: "my-auto grid gap-4",
    still:
      "relative aspect-video overflow-hidden rounded-dialog bg-photo-shade",
  },
});

const POINTS = [
  "north",
  "north-east",
  "east",
  "south-east",
  "south",
  "south-west",
  "west",
  "north-west",
];
export const facingWords = (degrees: number) =>
  POINTS[Math.round(degrees / 45) % 8];

/** Nearer than this, a video is of the spot. */
const OF_SPOT_KM = 5;
/** The middle of Ireland, where the map opens when nothing says where. */
const IRELAND: Point = { lat: 53.4, lon: -7.8 };

const nearest = (spots: readonly RidingSpot[], at: Point) =>
  spots.reduce<{ spot: RidingSpot; km: number } | null>((best, spot) => {
    const km = distanceKm(spot, at);
    return best && best.km <= km ? best : { spot, km };
  }, null);
const coordinates = ({ lat, lon }: Point) =>
  `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
const filmedAt = new Intl.DateTimeFormat("en-IE", {
  timeZone: "Europe/Dublin",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

interface Chosen {
  url: string;
  facts: VideoFacts;
  upload: ReturnType<typeof videoUpload>;
  /** Where the pin starts, and whether that is anybody's word yet. */
  start: Point;
  zoom: number;
  placeFrom: "file" | "spot" | null;
}

export default function AddWebcam() {
  useExactTitle(ADD_WEBCAM_TITLE);
  return (
    <SiteAuthProvider home="/">
      <RiderSync />
      <Adding />
    </SiteAuthProvider>
  );
}

const Title = () => (
  <>
    Add a <Force5 /> webcam
  </>
);

/** What a webcam earns: its badge, and the points laid over the edge of it. */
function Reward() {
  const s = styles();
  return (
    <div className={s.reward()} data-reward>
      <span className={s.stack()} aria-hidden="true">
        <img className={s.badge()} src="/badges/webcam-maker.svg" alt="" />
        <span className={s.coin()}>+{WORTH.video.webcam}</span>
      </span>
      <span className={s.earns()}>
        <strong className={s.points()}>
          {pointsWords(WORTH.video.webcam)} for your first
        </strong>{" "}
        <span>and the Webcam maker badge</span>{" "}
        <span>{pointsWords(WORTH.anotherWebcam)} for each one after</span>
      </span>
    </div>
  );
}

/**
 * The map's code, fetched while the rider has yet to film: on a beach the
 * signal may be gone by the time there is a film, and the film is nowhere but
 * in this page, which must stand without the map.
 */
function usePlaceMap(ask: boolean) {
  const [map, setMap] = useState<{ Map: typeof PlaceMap } | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    import("./PlaceMap").then(
      (code) => setMap({ Map: code.default }),
      () => setFailed(true),
    );
  }, []);
  useEffect(() => {
    if (ask) load();
  }, [ask, load]);
  return { Map: map?.Map, failed, load };
}

function Adding() {
  const s = styles();
  const id = useId();
  const auth = useSiteAuth();
  const session = useRef(auth);
  session.current = auth;
  const [spotId] = useState(() =>
    new URLSearchParams(window.location.search).get("spot"),
  );
  const [spots, setSpots] = useState<readonly RidingSpot[]>([]);
  useEffect(() => {
    // Without them for now: they are asked for again as the video is sent.
    void loadSpots(siteSource()).then(setSpots, () => {});
  }, []);
  const place = usePlaceMap(auth.signedIn);
  const spot = spots.find((one) => one.id === spotId) ?? null;
  const fix = useWhereabouts(true);

  const [films] = useState(canFilm);
  const [compass, setCompass] = useState<Compass | null>(null);
  /** The browser gives us no camera: the phone's own is opened instead. */
  const [refused, setRefused] = useState(false);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [moved, setMoved] = useState<Point | null>(null);
  const [facing, setFacing] = useState<{
    to: number;
    from: FacingSource;
  } | null>(null);
  const [name, setName] = useState("");
  const [filmed, setFilmed] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [sent, setSent] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const sending = progress !== null;
  useAwake(sending);

  const url = chosen?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => () => compass?.stop(), [compass]);
  // A film that is not sent is nowhere else.
  const unsent = chosen !== null && !sent;
  useEffect(() => {
    if (!unsent) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [unsent]);

  /** `at` is where the phone was, for one filmed just now. */
  const take = (file: File, facts: VideoFacts, at: Fix | null) => {
    const known = at ? { ...facts, ...at } : facts;
    const byFile =
      known.lat !== null && known.lon !== null
        ? { lat: known.lat, lon: known.lon }
        : null;
    // At home with a video of the spot, the phone's place is not the video's.
    const by =
      fix && !(spot && distanceKm(spot, fix) > OF_SPOT_KM) ? fix : spot;
    setChosen({
      url: URL.createObjectURL(file),
      facts: known,
      upload: videoUpload(
        file,
        async () => (await session.current.getToken()) ?? null,
      ),
      start: byFile ?? by ?? IRELAND,
      zoom: byFile || by ? 13.5 : 6,
      placeFrom: byFile ? "file" : by ? "spot" : null,
    });
    setFacing(
      known.facingDeg === null
        ? null
        : { to: known.facingDeg, from: at ? "compass" : "file" },
    );
    setMoved(null);
    setFilmed("");
    setCompass(null);
  };
  const choose = (file: File, justNow: boolean) => {
    const no = refusal(file);
    setError(no);
    if (!no)
      void readVideo(file).then((facts) =>
        take(file, facts, justNow && facts.lat === null ? fix : null),
      );
  };
  const aim = useCallback(
    (to: number | null) =>
      setFacing((was) =>
        was && was.from !== "sea"
          ? was
          : to === null
            ? null
            : { to, from: "sea" },
      ),
    [],
  );

  const home = spot ? spotHref(spot.id) : "/";
  const back = spot ? spotHref(spot.id) : CHART_HREF;
  const wrong = error !== null && (
    <p className={s.error()} role="alert">
      {error}
    </p>
  );

  if (sent && chosen)
    return (
      <SpotFrame back={back}>
        <main className={s.page()}>
          <div className={s.done()}>
            <div className={s.still()}>
              <video
                className={s.film()}
                src={`${chosen.url}#t=0.1`}
                muted
                playsInline
                preload="metadata"
              />
              <span className={s.pill()}>
                <Force5 short />
              </span>
            </div>
            <Heading level="page">Thanks, we have it</Heading>
            <p className={s.line()}>Hang tight, we’ll confirm this shortly.</p>
          </div>
          <Button variant="primary" size="lg" href={home}>
            Done
          </Button>
        </main>
      </SpotFrame>
    );

  if (!chosen) {
    const none = auth.provider === "none";
    return (
      <SpotFrame back={back}>
        <main className={s.open()}>
          <figure className={s.pair()}>
            <img className={s.film()} src={pair} alt="" />
            <span className={s.seam()} />
            <span className={s.pill()}>Your video</span>
            <span className={s.pill({ className: s.pillRight() })}>
              Simulated by <Force5 />
            </span>
          </figure>
          <div className={s.words()}>
            <Heading level="page">
              <Title />
            </Heading>
            <p className={s.why()}>
              Contribute to the community. Send us a video of a spot, and our{" "}
              <Force5 /> physics engine turns it into a simulated webcam.
            </p>
            {FEATURES.points && <Reward />}
            <p className={s.how()}>
              Hold your phone sideways and still, with some sky, the water and a
              bit of foreground. The longer the better.
            </p>
            {wrong}
            <div className={s.ways()}>
              {!auth.signedIn ? (
                <Button
                  variant="primary"
                  size="lg"
                  disabled={none || !auth.loaded}
                  onClick={auth.signIn}
                >
                  {none ? "You can’t sign in right now" : "Sign in to upload"}
                </Button>
              ) : (
                <>
                  {films &&
                    (refused ? (
                      <FileButton
                        variant="primary"
                        size="lg"
                        accept="video/*"
                        capture="environment"
                        onFiles={([file]) => choose(file, true)}
                      >
                        <Video
                          size={20}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        Take video
                      </FileButton>
                    ) : (
                      <Button
                        variant="primary"
                        size="lg"
                        onClick={() => {
                          setError(null);
                          setCompass(startCompass());
                        }}
                      >
                        <Video
                          size={20}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        Take video
                      </Button>
                    ))}
                  <FileButton
                    variant={films ? "outline" : "primary"}
                    size="lg"
                    accept="video/*"
                    onFiles={([file]) => choose(file, false)}
                  >
                    Choose a video
                  </FileButton>
                </>
              )}
            </div>
          </div>
        </main>
        {compass && (
          <Filming
            compass={compass}
            onClose={() => setCompass(null)}
            onRefused={() => {
              setCompass(null);
              setRefused(true);
              setError(
                "We couldn’t use the camera here. Take video now opens your phone’s own.",
              );
            }}
            onFilmed={({ file, facts }, heading) =>
              take(
                file,
                {
                  ...facts,
                  facingDeg: heading,
                  facingFrom: heading === null ? null : "magnetic",
                },
                fix,
              )
            }
          />
        )}
      </SpotFrame>
    );
  }

  const { facts } = chosen;
  const at = moved ?? chosen.start;
  const placeFrom = moved ? "rider" : chosen.placeFrom;
  const time = facts.takenAt ? Date.parse(facts.takenAt) : timeOf(filmed);
  const late = time !== null && time > Date.now() + 600_000;

  const send = () => {
    if (time === null || !placeFrom) return;
    const control = (stop.current = new AbortController());
    setError(null);
    setProgress(0);
    const go = async () => {
      let known = spots;
      if (!known.length) setSpots((known = await loadSpots(siteSource())));
      const named = known.find((one) => one.id === spotId);
      const ofSpot =
        named && distanceKm(named, at) <= OF_SPOT_KM
          ? named
          : nearest(known, at)!.spot;
      await chosen.upload.send(
        {
          spotId: ofSpot.id,
          filmedAt: new Date(time).toISOString(),
          timeFrom: facts.takenAt ? "file" : "rider",
          lat: at.lat,
          lon: at.lon,
          placeFrom,
          facing: facing && facing.to,
          facingFrom: facing && facing.from,
          name: name.trim() || null,
          felt: { windKn: null, gustKn: null, note: null },
          file: facts,
        },
        setProgress,
        control.signal,
      );
    };
    void go()
      .then(
        () => setSent(true),
        (reason: unknown) => {
          if (!control.signal.aborted) setError(said(reason));
        },
      )
      .finally(() => setProgress(null));
  };

  return (
    <SpotFrame back={back}>
      <main className={s.page()}>
        <Heading level="section" as="h1">
          <Title />
        </Heading>
        <div className={s.clip()}>
          <video
            className={s.film()}
            // A phone draws nothing of a video at rest until it is given a moment.
            src={`${chosen.url}#t=0.1`}
            autoPlay
            loop
            muted
            playsInline
            aria-label="The video"
          />
          <span className={s.pill()} data-clip>
            {[
              facts.seconds && minutes(facts.seconds),
              facts.takenAt && filmedAt.format(Date.parse(facts.takenAt)),
            ]
              .filter(Boolean)
              .join(", ")}
          </span>
          <Button
            className={s.again()}
            disabled={sending}
            onClick={() => setChosen(null)}
          >
            Again
          </Button>
        </div>
        {(!facts.takenAt || late) && (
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
        )}
        <div className={s.map()}>
          <PageBoundary instead={null}>
            {place.Map ? (
              <place.Map
                start={chosen.start}
                zoom={chosen.zoom}
                here={fix}
                facing={facing && facing.to}
                onMove={setMoved}
                onTurn={(to) => setFacing({ to, from: "rider" })}
                onSea={aim}
              />
            ) : (
              place.failed && (
                <Button className={s.noMap()} onClick={place.load}>
                  Load the map
                </Button>
              )
            )}
          </PageBoundary>
        </div>
        <div className={s.said()} data-said>
          <Heading level="card" as="h2">
            {placeFrom === null
              ? "Where did you film it?"
              : placeFrom === "spot"
                ? "Did you film it here?"
                : facing
                  ? `Looking ${facingWords(facing.to)}`
                  : "Which way does it look?"}
          </Heading>
          <span className={s.at()}>{coordinates(at)}</span>
        </div>
        <TextInput
          aria-label="Name, optional"
          placeholder="Name (optional)"
          maxLength={NAME_MAX}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <p className={s.quiet()}>Only our team sees the video.</p>
        {wrong}
        <Button
          variant="primary"
          size="lg"
          disabled={sending || time === null || late || !placeFrom}
          onClick={send}
        >
          {sending ? `Sending ${Math.floor(progress * 100)}%` : "Send"}
        </Button>
      </main>
    </SpotFrame>
  );
}
