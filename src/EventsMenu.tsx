/**
 * The map's button for what riders put on it: what is shown, an event to add,
 * and lost and found's own page. One button wherever a map's tools stand.
 */
import { CalendarDays } from "lucide-react";
import { useSyncExternalStore } from "react";
import { newReportHref } from "../force5/src/siteNav";
import { FEATURES } from "../shared/web/features";
import { Popover, PopoverItem } from "../ui/Popover";
import { SwitchRow } from "../ui/SwitchRow";
import { changeMapEvents, mapEventsState, onMapEvents } from "./mapEvents";
import "./mapEvents.css";

export const EVENTS_MENU = FEATURES.events || FEATURES.lostFound;

export default function EventsMenu({
  at,
}: {
  /** The foot of a phone's map, a wide map beside the list, or the full chart. */
  at: "dock" | "panel" | "chart";
}) {
  const shown = useSyncExternalStore(onMapEvents, mapEventsState);
  const name = FEATURES.events ? "Events" : "Lost and found";
  return (
    <div
      className={
        at === "chart"
          ? "events-menu"
          : at === "dock"
            ? "events-menu md-round map-float"
            : "events-menu chart-box panel-events"
      }
      data-map-wall
      data-events-menu
    >
      <Popover
        icon
        variant={at === "chart" ? undefined : "quiet"}
        aria-label={name}
        label={<CalendarDays size={18} strokeWidth={1.75} aria-hidden="true" />}
        panelLabel={name}
        side={at === "dock" ? "top" : "bottom"}
      >
        {(close) => (
          <>
            {FEATURES.events && (
              <SwitchRow
                className="events-switch"
                title="Events"
                checked={shown.events}
                onChange={(events) => changeMapEvents({ events })}
              />
            )}
            {FEATURES.lostFound && (
              <SwitchRow
                className="events-switch"
                title="Lost and found"
                checked={shown.lostFound}
                onChange={(lostFound) => changeMapEvents({ lostFound })}
              />
            )}
            {FEATURES.events && (
              <PopoverItem
                onClick={() => {
                  close();
                  changeMapEvents({ adding: true });
                }}
              >
                Add an event
              </PopoverItem>
            )}
            {FEATURES.lostFound &&
              (["lost", "found"] as const).map((kind) => (
                <PopoverItem
                  key={kind}
                  onClick={() => window.location.assign(newReportHref(kind))}
                >
                  I {kind} something
                </PopoverItem>
              ))}
          </>
        )}
      </Popover>
    </div>
  );
}
