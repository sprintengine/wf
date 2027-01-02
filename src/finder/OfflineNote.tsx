import { useSyncExternalStore } from "react";
import { lastReadAt } from "../../force5/src/lastRead";
import { Notice } from "../../ui";
import { spotBlendUrl } from "../useSpotBlend";

const subscribe = (listener: () => void) => {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
};

const CLOCK = new Intl.DateTimeFormat("en-IE", {
  timeZone: "Europe/Dublin",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * With no connection, whose forecast this is: the one this browser last read
 * (force5/src/lastRead.ts), and when. Nothing while there is one.
 */
export function OfflineNote({ className }: { className?: string }) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);
  if (online) return null;
  const at = lastReadAt(spotBlendUrl());
  return (
    <div className={className} role="status" data-offline>
      <Notice
        level="info"
        compact
        title={
          at === null
            ? "No connection"
            : `No connection. This is the forecast from ${CLOCK.format(at)}.`
        }
      />
    </div>
  );
}
