/**
 * The sessions riders have shared, on the Spot Finder's map for a day
 * (sessions/api/router.ts). Each is an item at the spot nearest to where it
 * was ridden, its rider's picture, beside any events there
 * (force5/src/mapItems.ts). Pressed, its page opens
 * (spot/web/riders/SharedSessionPage.tsx).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { setMapItems } from "../force5/src/mapItems";
import { sharedSessionHref } from "../force5/src/siteNav";
import type { SharedSession } from "../sessions/shared/types";
import { sessionLine } from "../sessions/shared/words";
import { sessionsApi } from "../shared/web/sessionsApi";
import { openPage } from "../shared/web/openPage";
import { riderPicture } from "../ui/Avatar";
import { MAP_BACK_EVENT } from "./PagesOverMap";

const READ_AGAIN_MS = 5 * 60_000;

const press = (id: string) => openPage(sharedSessionHref(id));

export default function SharedSessions() {
  // The same for everyone: whose each is, its own page says.
  const api = useMemo(() => sessionsApi(async () => null), []);
  const [all, setAll] = useState<readonly SharedSession[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const load = useCallback(async () => {
    try {
      const next = await api.list();
      setNow(Date.now());
      setAll(next);
    } catch {
      // The map is whole without them: they are asked for again in a while.
    }
  }, [api]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, READ_AGAIN_MS);
    window.addEventListener(MAP_BACK_EVENT, load);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(MAP_BACK_EVENT, load);
    };
  }, [load]);

  useEffect(() => {
    setMapItems(
      "sessions",
      all
        .filter((s) => Date.parse(s.until) > now)
        .map((s) => ({
          id: s.id,
          place: s.spotId
            ? { spotId: s.spotId }
            : {
                id: `session-${s.id}`,
                lon: s.at[0],
                lat: s.at[1],
                name: "A shared activity",
              },
          face: { picture: riderPicture(s.name, s.face) },
          title: s.name,
          detail: sessionLine(s),
          onPress: press,
        })),
    );
  }, [all, now]);
  useEffect(() => () => setMapItems("sessions", []), []);
  return null;
}
