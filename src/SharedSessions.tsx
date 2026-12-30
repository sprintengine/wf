/**
 * The sessions riders have shared, on either map for a day
 * (sessions/api/router.ts). Each is the line it drew on the water, plain and
 * thin, from the zoom a coast fills the map at: further out it would be a
 * speck. Pressed, it is drawn in its speeds, the map goes to it, and a card
 * says whose it was and how far they went.
 *
 * The lines are MapLibre's own, so they stand under the spots. A button lies
 * over each one's middle, which the keys and a thumb reach.
 */
import * as maplibregl from "maplibre-gl";
import { Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SESSION_PARAM, tidySearch } from "../force5/src/siteNav";
import {
  addTrackLayers,
  rethemeTrackLayers,
  themeColour,
  trackFeature,
} from "../force5/src/trackLayers";
import type { SharedLine, SharedSession } from "../sessions/shared/types";
import { sessionDay, sessionFigures, timeLeft } from "../sessions/shared/words";
import { useAccount } from "../shared/web/account";
import { sessionsApi } from "../shared/web/sessionsApi";
import { THEME_EVENT } from "../shared/web/theme";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Figure } from "../ui/Figure";
import { Heading } from "../ui/Heading";
import "./sharedSessions.css";

/** A coast fills the map from here in. */
const LINES_FROM = 8;
const READ_AGAIN_MS = 5 * 60_000;

const SOURCE = "shared-sessions";
const QUIET = "shared-sessions-quiet";
const OPEN = "shared-session-open";

/** The session the address opens the map on, or null. */
const asked = () =>
  new URLSearchParams(window.location.search).get(SESSION_PARAM);

/** The session's word out of the address, once it is let go of. */
function forgetAsked() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(SESSION_PARAM)) return;
  url.searchParams.delete(SESSION_PARAM);
  window.history.replaceState(
    window.history.state,
    "",
    url.pathname + tidySearch(url.searchParams) + url.hash,
  );
}

const quietPaint = () => ({
  "line-color": themeColour("--color-ink"),
  "line-width": 2,
  "line-opacity": 0.75,
});

const said = (reason: unknown) =>
  reason instanceof Error ? reason.message : "That did not work. Try again.";

const label = (s: SharedSession) =>
  `${s.name}’s session${s.spotName ? ` near ${s.spotName}` : ""}, ${s.km.toFixed(1)} km`;

export default function SharedSessions({
  map,
  reducedMotion,
}: {
  map: maplibregl.Map;
  reducedMotion: boolean;
}) {
  const auth = useAccount();
  const session = useRef(auth);
  session.current = auth;
  const api = useMemo(
    () => sessionsApi(async () => (await session.current?.getToken()) ?? null),
    [],
  );

  const [all, setAll] = useState<readonly SharedSession[]>([]);
  const [tracks, setTracks] = useState<ReadonlyMap<string, SharedLine[]>>(
    new Map(),
  );
  const [openId, setOpenId] = useState<string | null>(asked);
  const [gone, setGone] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Who is reading decides which are theirs, so it is read again as they sign in.
  const reader = auth?.userId ?? null;
  const load = useCallback(async () => {
    try {
      const next = await api.list();
      setNow(Date.now());
      setAll(next);
      const wanted = asked();
      setGone(wanted !== null && !next.some((s) => s.id === wanted));
    } catch {
      // The map is whole without them: they are asked for again in a while.
    }
  }, [api]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, READ_AGAIN_MS);
    return () => window.clearInterval(timer);
  }, [load, reader]);

  const there = useMemo(
    () => all.filter((s) => Date.parse(s.until) > now),
    [all, now],
  );
  const open = there.find((s) => s.id === openId) ?? null;

  /* ---- the lines of those in view ---- */
  const [inView, setInView] = useState<readonly string[]>([]);
  useEffect(() => {
    const look = () => {
      const bounds = map.getBounds();
      setInView(
        map.getZoom() < LINES_FROM
          ? []
          : there.filter((s) => bounds.contains(s.at)).map((s) => s.id),
      );
    };
    look();
    map.on("moveend", look);
    return () => void map.off("moveend", look);
  }, [map, there]);
  const reading = useRef(new Set<string>());
  useEffect(() => {
    for (const id of open ? [...inView, open.id] : inView) {
      if (tracks.has(id) || reading.current.has(id)) continue;
      reading.current.add(id);
      api.track(id).then(
        (lines) => setTracks((was) => new Map(was).set(id, lines)),
        // Taken down since, or no connection: asked for at the next move.
        () => reading.current.delete(id),
      );
    }
  }, [api, inView, open, tracks]);

  /* ---- drawn ---- */
  useEffect(() => {
    map.addSource(SOURCE, {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
    map.addLayer({
      id: QUIET,
      type: "line",
      source: SOURCE,
      minzoom: LINES_FROM,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: quietPaint(),
    });
    addTrackLayers(map, OPEN, SOURCE, ["==", ["get", "id"], ""]);
    const retheme = () => {
      map.setPaintProperty(QUIET, "line-color", quietPaint()["line-color"]);
      rethemeTrackLayers(map, OPEN);
    };
    window.addEventListener(THEME_EVENT, retheme);
    return () => {
      window.removeEventListener(THEME_EVENT, retheme);
      // The map may have gone first, and its layers with it.
      if (!map.getContainer().isConnected || !map.style) return;
      for (const id of [QUIET, OPEN, `${OPEN}-edge`]) map.removeLayer(id);
      map.removeSource(SOURCE);
    };
  }, [map]);
  useEffect(() => {
    map.getSource<maplibregl.GeoJSONSource>(SOURCE)?.setData({
      type: "FeatureCollection",
      features: there.flatMap((s) =>
        (tracks.get(s.id) ?? []).map((line) =>
          trackFeature(line, { id: s.id }),
        ),
      ),
    });
  }, [map, there, tracks]);
  useEffect(() => {
    const id = open?.id ?? "";
    map.setFilter(QUIET, ["!=", ["get", "id"], id]);
    for (const layer of [OPEN, `${OPEN}-edge`])
      map.setFilter(layer, ["==", ["get", "id"], id]);
  }, [map, open?.id]);

  /* ---- pressed ---- */
  const close = useCallback(() => {
    forgetAsked();
    setGone(false);
    setOpenId(null);
  }, []);
  useEffect(() => {
    // A few pixels round a thin line are the line's too.
    const press = (event: maplibregl.MapMouseEvent) => {
      const { x, y } = event.point;
      const [hit] = map.queryRenderedFeatures(
        [
          [x - 6, y - 6],
          [x + 6, y + 6],
        ],
        { layers: [QUIET, OPEN] },
      );
      if (hit) {
        event.preventDefault();
        setOpenId(String(hit.properties.id));
      } else if (openId !== null) {
        // As with a spot, the first tap away lets go and picks nothing.
        event.preventDefault();
        close();
      }
    };
    map.on("click", press);
    return () => void map.off("click", press);
  }, [map, openId, close]);
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("dialog[open]"))
        return;
      event.stopPropagation();
      close();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [open, close]);

  // The map goes to a session as it opens, once its line has come.
  const flown = useRef<string | null>(null);
  const lines = open ? tracks.get(open.id) : undefined;
  useEffect(() => {
    if (!open) flown.current = null;
    if (!open || !lines || flown.current === open.id) return;
    flown.current = open.id;
    const bounds = new maplibregl.LngLatBounds();
    for (const line of lines) for (const p of line.points) bounds.extend(p);
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const side = Math.min(60, width / 8);
    map.fitBounds(bounds, {
      padding: {
        top: Math.min(230, height * 0.32),
        bottom: Math.min(190, height * 0.25),
        left: side,
        right: side,
      },
      maxZoom: 13.5,
      duration: reducedMotion ? 0 : 900,
    });
  }, [map, open, lines, reducedMotion]);

  /* ---- a button over each ---- */
  const drawn = useMemo(
    () => there.filter((s) => inView.includes(s.id) && tracks.has(s.id)),
    [there, inView, tracks],
  );
  useEffect(() => {
    const markers = drawn.map((s) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "session-mark";
      button.dataset.sessionId = s.id;
      button.setAttribute("aria-label", label(s));
      button.addEventListener("click", (event) => {
        // Not the map's own: a tap here reads no point's forecast.
        event.stopPropagation();
        setOpenId(s.id);
      });
      return new maplibregl.Marker({ element: button })
        .setLngLat(s.at)
        .addTo(map);
    });
    return () => {
      for (const marker of markers) marker.remove();
    };
  }, [map, drawn]);

  if (gone && !open)
    return (
      <Card kind="float" className="session-card" role="status">
        <div className="session-head">
          <Heading level="card" as="h2">
            That session is off the map
          </Heading>
          <CloseButton onClose={close} />
        </div>
        <p className="session-line">
          Sessions are shown for 24 hours, then deleted.
        </p>
      </Card>
    );
  if (!open) return null;
  return (
    <SessionCard
      key={open.id}
      session={open}
      now={now}
      signedIn={Boolean(auth?.signedIn)}
      onTakeDown={async () => {
        await api.takeDown(open.id);
        setAll((was) => was.filter((s) => s.id !== open.id));
        close();
      }}
      onReport={() => api.flag(open.id)}
      onClose={close}
    />
  );
}

const CloseButton = ({ onClose }: { onClose: () => void }) => (
  <Button variant="quiet" size="sm" icon aria-label="Close" onClick={onClose}>
    <X size={14} strokeWidth={1.75} aria-hidden="true" />
  </Button>
);

function SessionCard({
  session,
  now,
  signedIn,
  onTakeDown,
  onReport,
  onClose,
}: {
  session: SharedSession;
  now: number;
  signedIn: boolean;
  onTakeDown: () => Promise<void>;
  onReport: () => Promise<void>;
  onClose: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reported, setReported] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (work: Promise<void>, then?: () => void) => {
    setBusy(true);
    setError(null);
    void work
      .then(then, (reason: unknown) => setError(said(reason)))
      .finally(() => setBusy(false));
  };
  const staff = session.flags !== undefined;
  return (
    <Card
      kind="float"
      className="session-card"
      role="region"
      aria-label={label(session)}
      data-session-card
    >
      <div className="session-head">
        <div>
          <Heading level="card" as="h2">
            {session.name}
          </Heading>
          <p className="session-line">
            {session.spotName && `Near ${session.spotName}, `}
            {sessionDay(session.day)}
          </p>
        </div>
        <CloseButton onClose={onClose} />
      </div>
      <dl className="session-figures">
        {sessionFigures(session).map(([name, value, unit]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              <Figure value={value} unit={unit} />
            </dd>
          </div>
        ))}
      </dl>
      <div className="session-foot">
        <span>
          {timeLeft(session.until, now)}
          {session.flags ? `, reported by ${session.flags}` : ""}
        </span>
        {session.mine || staff ? (
          <Button size="sm" disabled={busy} onClick={() => setAsking(true)}>
            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
            Take it down
          </Button>
        ) : (
          signedIn && (
            <Button
              size="sm"
              variant="quiet"
              disabled={busy || reported}
              onClick={() => run(onReport(), () => setReported(true))}
            >
              {reported ? "Reported" : "Report"}
            </Button>
          )
        )}
      </div>
      {error !== null && (
        <p className="session-line" role="alert">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={asking}
        title="Take this session off the map?"
        confirmLabel="Take it down"
        busy={busy}
        onConfirm={() => run(onTakeDown())}
        onCancel={() => setAsking(false)}
      >
        It’s deleted, and nobody can see it any more.
      </ConfirmDialog>
    </Card>
  );
}
