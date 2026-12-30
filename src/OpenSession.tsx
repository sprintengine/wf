/**
 * A shared session that is open on the map (src/SharedSessions.tsx): its
 * route, drawn in its speeds, with the map gone to it, and a card that says
 * how long its rider was out, how far they went and how fast. Loaded when one
 * is pressed.
 */
import * as maplibregl from "maplibre-gl";
import { Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  addTrackLayers,
  rethemeTrackLayers,
  trackFeature,
} from "../force5/src/trackLayers";
import { riderHref } from "../force5/src/siteNav";
import type { SharedLine, SharedSession } from "../sessions/shared/types";
import {
  allFigures,
  bandSpeeds,
  sessionDay,
  timeLeft,
} from "../sessions/shared/words";
import { THEME_EVENT } from "../shared/web/theme";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Figure } from "../ui/Figure";
import { Heading } from "../ui/Heading";
import { Link } from "../ui/Link";
import "./openSession.css";

const SOURCE = "shared-session";
const ROUTE = "shared-session-route";

const said = (reason: unknown) =>
  reason instanceof Error ? reason.message : "That did not work. Try again.";

const label = (s: SharedSession) =>
  `${s.name}’s activity${s.spotName ? ` near ${s.spotName}` : ""}, ${s.km.toFixed(1)} km`;

export default function OpenSession({
  map,
  session,
  spotAt,
  now,
  signedIn,
  reducedMotion,
  readRoute,
  onTakeDown,
  onReport,
  onClose,
}: {
  map: maplibregl.Map;
  /** Null where the address asks for one that has gone. */
  session: SharedSession | null;
  /** Where its spot is. */
  spotAt: [number, number] | null;
  now: number;
  signedIn: boolean;
  reducedMotion: boolean;
  readRoute: (id: string) => Promise<SharedLine[]>;
  onTakeDown: (id: string) => Promise<void>;
  onReport: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const id = session?.id ?? null;
  const [lines, setLines] = useState<readonly SharedLine[]>([]);
  useEffect(() => {
    if (id === null) return;
    let left = false;
    let again: number | undefined;
    const read = () =>
      void readRoute(id).then(
        (route) => {
          if (!left) setLines(route);
        },
        // No connection: the card says what it can, and the route follows.
        () => {
          if (!left) again = window.setTimeout(read, 5000);
        },
      );
    read();
    return () => {
      left = true;
      window.clearTimeout(again);
    };
  }, [id, readRoute]);

  useEffect(() => {
    map.addSource(SOURCE, {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
    addTrackLayers(map, ROUTE, SOURCE);
    const retheme = () => rethemeTrackLayers(map, ROUTE);
    window.addEventListener(THEME_EVENT, retheme);
    return () => {
      window.removeEventListener(THEME_EVENT, retheme);
      // The map may have gone first, and its layers with it.
      if (!map.getContainer().isConnected || !map.style) return;
      for (const layer of [ROUTE, `${ROUTE}-edge`]) map.removeLayer(layer);
      map.removeSource(SOURCE);
    };
  }, [map]);
  useEffect(() => {
    map.getSource<maplibregl.GeoJSONSource>(SOURCE)?.setData({
      type: "FeatureCollection",
      features: lines.map((line) => trackFeature(line)),
    });
  }, [map, lines]);

  useEffect(() => {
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
        { layers: [ROUTE] },
      ).length;
      if (!onRoute) onClose();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("dialog[open]"))
        return;
      event.stopPropagation();
      onClose();
    };
    map.on("click", press);
    window.addEventListener("keydown", key, true);
    return () => {
      map.off("click", press);
      window.removeEventListener("keydown", key, true);
    };
  }, [map, onClose]);

  // The map goes to it once, when its route has come.
  const flown = useRef(false);
  useEffect(() => {
    if (!lines.length || flown.current) return;
    flown.current = true;
    const bounds = new maplibregl.LngLatBounds();
    for (const line of lines) for (const p of line.points) bounds.extend(p);
    // With its spot in sight, which the list beside the map then has.
    if (spotAt) bounds.extend(spotAt);
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    // Clear of the card: beside it on a wide map, under it on a narrow one.
    const card = document.querySelector<HTMLElement>("[data-session-card]");
    const side = Math.min(60, width / 8);
    const bottom = Math.min(190, height * 0.25);
    const wide = width >= 900;
    const under = card ? card.offsetTop + card.offsetHeight + 24 : 0;
    map.fitBounds(bounds, {
      padding: {
        top: wide ? 90 : Math.max(0, Math.min(under, height - bottom - 120)),
        bottom,
        left: wide && card ? card.offsetLeft + card.offsetWidth + 24 : side,
        right: side,
      },
      maxZoom: 13.5,
      duration: reducedMotion ? 0 : 900,
    });
  }, [map, lines, spotAt, reducedMotion]);

  if (!session)
    return (
      <Card kind="float" className="session-card" role="status">
        <div className="session-head">
          <Heading level="card" as="h2">
            That activity is off the map
          </Heading>
          <CloseButton onClose={onClose} />
        </div>
        <p className="session-line">Activities are on the map for 24 hours.</p>
      </Card>
    );
  return (
    <SessionCard
      session={session}
      now={now}
      signedIn={signedIn}
      onTakeDown={() => onTakeDown(session.id)}
      onReport={() => onReport(session.id)}
      onClose={onClose}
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
        <Avatar name={session.name} size="sm" />
        <div className="session-who">
          <Heading level="card" as="h2">
            {session.rider ? (
              <Link href={riderHref(session.rider)}>{session.name}</Link>
            ) : (
              session.name
            )}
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
            {!session.mine && (
              <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
            )}
            {session.mine ? "Take it off the map" : "Delete"}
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
        title={
          session.mine
            ? "Take this activity off the map?"
            : "Delete this activity?"
        }
        confirmLabel={session.mine ? "Take it off" : "Delete"}
        busy={busy}
        onConfirm={() => run(onTakeDown())}
        onCancel={() => setAsking(false)}
      >
        {session.mine
          ? "It stays in your activities."
          : "It goes from the map, the rider’s own activities and the leaderboards."}
      </ConfirmDialog>
    </Card>
  );
}
