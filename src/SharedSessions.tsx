/**
 * The sessions riders have shared, on either map for a day
 * (sessions/api/router.ts). Each is its rider's avatar, over where they rode.
 * Pressed, the map goes to the route, drawn in its speeds, and a card says how
 * long they were out, how far they went and how fast. Riders too close to
 * tell apart are one avatar with a count, which goes in to them
 * (src/sessionMarks.ts).
 */
import * as maplibregl from "maplibre-gl";
import { Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AVATARS_EVENT } from "../force5/src/countyLabels";
import { SESSION_PARAM, tidySearch } from "../force5/src/siteNav";
import {
  addTrackLayers,
  rethemeTrackLayers,
  trackFeature,
} from "../force5/src/trackLayers";
import type { SharedLine, SharedSession } from "../sessions/shared/types";
import {
  allFigures,
  bandSpeeds,
  sessionDay,
  timeLeft,
} from "../sessions/shared/words";
import { useAccount } from "../shared/web/account";
import { sessionsApi } from "../shared/web/sessionsApi";
import { THEME_EVENT } from "../shared/web/theme";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Figure } from "../ui/Figure";
import { Heading } from "../ui/Heading";
import { marksOf } from "./sessionMarks";
import "./sharedSessions.css";

/** From here in, riders at one beach stand in a row. */
const ROW_FROM = 11;
const READ_AGAIN_MS = 5 * 60_000;

const SOURCE = "shared-sessions";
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

  /* ---- the route of the one that is open ---- */
  const [tries, setTries] = useState(0);
  const missing = open !== null && !tracks.has(open.id) ? open.id : null;
  useEffect(() => {
    if (missing === null) return;
    let left = false;
    let again: number | undefined;
    api.track(missing).then(
      (lines) => setTracks((was) => new Map(was).set(missing, lines)),
      // No connection: the card says what it can, and the route follows.
      () => {
        if (!left)
          again = window.setTimeout(() => setTries((n) => n + 1), 5000);
      },
    );
    return () => {
      left = true;
      window.clearTimeout(again);
    };
  }, [api, missing, tries]);
  const lines = open ? tracks.get(open.id) : undefined;

  /* ---- drawn ---- */
  useEffect(() => {
    map.addSource(SOURCE, {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
    addTrackLayers(map, OPEN, SOURCE);
    const retheme = () => rethemeTrackLayers(map, OPEN);
    window.addEventListener(THEME_EVENT, retheme);
    return () => {
      window.removeEventListener(THEME_EVENT, retheme);
      // The map may have gone first, and its layers with it.
      if (!map.getContainer().isConnected || !map.style) return;
      for (const id of [OPEN, `${OPEN}-edge`]) map.removeLayer(id);
      map.removeSource(SOURCE);
    };
  }, [map]);
  useEffect(() => {
    map.getSource<maplibregl.GeoJSONSource>(SOURCE)?.setData({
      type: "FeatureCollection",
      features: (lines ?? []).map((line) => trackFeature(line)),
    });
  }, [map, lines]);

  /* ---- pressed ---- */
  const close = useCallback(() => {
    forgetAsked();
    setGone(false);
    setOpenId(null);
  }, []);
  useEffect(() => {
    if (openId === null) return;
    // As with a spot, the first tap away lets go and picks nothing. A tap on
    // the route is not away.
    const press = (event: maplibregl.MapMouseEvent) => {
      event.preventDefault();
      const { x, y } = event.point;
      const onRoute = map.queryRenderedFeatures(
        [
          [x - 6, y - 6],
          [x + 6, y + 6],
        ],
        { layers: [OPEN] },
      ).length;
      if (!onRoute) close();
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

  // The map goes to a session as it opens, once its route has come.
  const flown = useRef<string | null>(null);
  useEffect(() => {
    if (!open) flown.current = null;
    if (!open || !lines || flown.current === open.id) return;
    flown.current = open.id;
    const bounds = new maplibregl.LngLatBounds();
    for (const line of lines) for (const p of line.points) bounds.extend(p);
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    // Clear of the card: beside it on a wide map, under it on a narrow one,
    // with room for the avatar over the route.
    const card = document.querySelector<HTMLElement>("[data-session-card]");
    const avatar = 56;
    const side = Math.min(60, width / 8);
    const bottom = Math.min(190, height * 0.25);
    const wide = width >= 900;
    const under = card ? card.offsetTop + card.offsetHeight + avatar : 0;
    map.fitBounds(bounds, {
      padding: {
        top: wide
          ? 72 + avatar
          : Math.max(0, Math.min(under, height - bottom - 120)),
        bottom,
        left: wide && card ? card.offsetLeft + card.offsetWidth + 24 : side,
        right: side,
      },
      maxZoom: 13.5,
      duration: reducedMotion ? 0 : 900,
    });
  }, [map, open, lines, reducedMotion]);

  /* ---- the avatars ---- */
  const [zoom, setZoom] = useState(() => map.getZoom());
  useEffect(() => {
    const rest = () => setZoom(map.getZoom());
    map.on("moveend", rest);
    return () => void map.off("moveend", rest);
  }, [map]);
  const marks = useMemo(() => {
    const byId = new Map(there.map((s) => [s.id, s]));
    const placed = (some: readonly SharedSession[]) =>
      some.map(({ id, at }) => {
        const { x, y } = map.project(at);
        return { id, x, y };
      });
    // The open one is never lost in a crowd.
    return [
      ...marksOf(placed(there.filter((s) => s !== open)), zoom >= ROW_FROM),
      ...marksOf(placed(open ? [open] : []), true),
    ].map(({ ids, shift }) => ({
      shift,
      sessions: ids.map((id) => byId.get(id)!),
    }));
  }, [map, there, open, zoom]);
  // The counties' labels make room for them (force5/src/countyLabels.ts).
  useEffect(() => {
    const say = () =>
      void map.getContainer().dispatchEvent(new Event(AVATARS_EVENT));
    say();
    return say;
  }, [map, marks]);
  const press = (sessions: readonly SharedSession[]) => {
    if (sessions.length === 1) {
      setGone(false);
      setOpenId(sessions[0].id);
      return;
    }
    const bounds = new maplibregl.LngLatBounds();
    for (const s of sessions) bounds.extend(s.at);
    map.fitBounds(bounds, {
      padding: 120,
      maxZoom: ROW_FROM + 1,
      duration: reducedMotion ? 0 : 900,
    });
  };
  const avatars = marks.map(({ sessions, shift }) => (
    <SessionMark
      key={sessions[0].id}
      map={map}
      sessions={sessions}
      shift={shift}
      open={sessions[0] === open}
      onPress={() => press(sessions)}
    />
  ));

  if (gone && !open)
    return (
      <>
        {avatars}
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
      </>
    );
  if (!open) return avatars;
  return (
    <>
      {avatars}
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
    </>
  );
}

/** One rider's avatar on the map, or the newest of a crowd's with its count. */
function SessionMark({
  map,
  sessions,
  shift,
  open,
  onPress,
}: {
  map: maplibregl.Map;
  sessions: readonly SharedSession[];
  shift: number;
  open: boolean;
  onPress: () => void;
}) {
  const [button] = useState(() => {
    const element = document.createElement("button");
    element.type = "button";
    element.className = "session-mark";
    return element;
  });
  const [first] = sessions;
  const [lon, lat] = first.at;
  const many = sessions.length > 1;
  const near = first.spotName ? ` near ${first.spotName}` : "";
  const name = many
    ? `${sessions.length} riders’ sessions${near}`
    : label(first);
  useEffect(() => {
    button.dataset.sessionId = first.id;
    button.setAttribute("aria-label", name);
    if (many) button.removeAttribute("aria-pressed");
    else button.setAttribute("aria-pressed", String(open));
  }, [button, first.id, name, many, open]);
  useEffect(() => {
    const press = (event: MouseEvent) => {
      // Not the map's own: a tap here reads no point's forecast.
      event.stopPropagation();
      onPress();
    };
    button.addEventListener("click", press);
    return () => button.removeEventListener("click", press);
  }, [button, onPress]);
  useEffect(() => {
    const marker = new maplibregl.Marker({
      element: button,
      anchor: "bottom",
      offset: [shift, 0],
    })
      .setLngLat([lon, lat])
      .addTo(map);
    return () => void marker.remove();
  }, [map, button, lon, lat, shift]);
  return createPortal(
    <>
      <Avatar name={first.name} size="sm" />
      {many && (
        <span className="session-count" aria-hidden="true">
          {sessions.length}
        </span>
      )}
    </>,
    button,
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
        <Avatar name={session.name} size="sm" />
        <div className="session-who">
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
        {allFigures(session).map(([name, value, unit]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              <Figure value={value} unit={unit} />
            </dd>
          </div>
        ))}
      </dl>
      {session.topKnots !== null && (
        <p className="session-key" aria-label="Speeds on the route">
          {bandSpeeds(session.topKnots).map((speeds) => (
            <span key={speeds}>{speeds}</span>
          ))}
        </p>
      )}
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
