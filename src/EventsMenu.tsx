/**
 * The Spot Finder's button for what riders put on its map: what is shown, an
 * event to add, and lost and found's own page. The full chart has none of it:
 * that is for the data alone.
 */
import { CalendarDays } from "lucide-react";
import { useSyncExternalStore } from "react";
import { newReportHref } from "../force5/src/siteNav";
import { FEATURES } from "../shared/web/features";
import { Popover, PopoverItem } from "../ui/Popover";
import { SwitchRow } from "../ui/SwitchRow";
import { openPage } from "../shared/web/openPage";
import { changeMapEvents, mapEventsState, onMapEvents } from "./shownOnMap";
import "./mapEvents.css";

export default function EventsMenu({
  at,
}: {
  /** The foot of a phone's map, or a wide map beside the list. */
  at: "dock" | "panel";
}) {
  const shown = useSyncExternalStore(onMapEvents, mapEventsState);
  const name = FEATURES.events
    ? "Events"
    : FEATURES.lostFound
      ? "Lost and found"
      : "Activities";
  return (
    <div
      className={
        at === "dock"
          ? "events-menu md-round map-float"
          : "events-menu chart-box panel-events"
      }
      data-map-wall
      data-events-menu
    >
      <Popover
        icon
        variant="quiet"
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
            {FEATURES.sessions && (
              <SwitchRow
                className="events-switch"
                title="Activities"
                checked={shown.sessions}
                onChange={(sessions) => changeMapEvents({ sessions })}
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
                  onClick={() => {
                    close();
                    openPage(newReportHref(kind));
                  }}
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
