/**
 * The two tabs of a spot's page, beside its name, or under it where there is
 * no room: the forecast, which it opens on, and what riders have put there.
 * On the forecast they say how much of that is new, and what is on next.
 */
import { CalendarDays } from "lucide-react";
import { eventHref } from "../../../force5/src/siteNav";
import { sessionDay } from "../../../sessions/shared/words";
import { Button, FadeText, Tabs } from "../../../ui";
import { tv } from "../../../ui/tv";
import type { Social, SpotTab } from "./useSocial";

const styles = tv({
  slots: {
    // The next event has its name where these have the room, by their own
    // width: a long spot name beside them leaves little of the window.
    box: "@container",
    base: "flex min-w-0 items-center gap-x-3 gap-y-1 max-wide:flex-wrap",
    fresh: "font-normal text-ink-muted tabular-nums",
    next: "h-auto min-h-control-sm min-w-0 shrink wide:@max-event:hidden",
    glyph: "shrink-0 @max-event-name:hidden",
    long: "@max-event-name:hidden",
    short: "whitespace-nowrap @event-name:hidden",
  },
});

export function SpotTabs({
  tab,
  onTab,
  social,
}: {
  tab: SpotTab;
  onTab: (tab: SpotTab) => void;
  social: Social;
}) {
  const s = styles();
  const forecast = tab === "forecast";
  const next = forecast ? social.here[0] : undefined;
  const [weekday, date, month] = next ? sessionDay(next.day).split(" ") : [];
  return (
    <div className={s.box()}>
      <div className={s.base()} data-spot-tabs>
        <Tabs
          aria-label="This spot"
          className="shrink-0"
          value={tab}
          onChange={onTab}
          tabs={[
            { value: "forecast", label: "Forecast" },
            {
              value: "social",
              label: (
                <>
                  Social{" "}
                  {forecast && social.fresh > 0 && (
                    <span className={s.fresh()}>{social.fresh} new</span>
                  )}
                </>
              ),
            },
          ]}
        />
        {next && (
          <Button
            size="sm"
            className={s.next()}
            href={eventHref(next.id)}
            aria-label={`Next event: ${next.title}, ${weekday} ${date} ${month}, ${next.from}`}
            data-next-event
          >
            <CalendarDays
              className={s.glyph()}
              size={16}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <FadeText className={s.long()}>
              {next.title}, {weekday} {date} {month} {next.from}
            </FadeText>
            <span className={s.short()}>
              Event {weekday} {date}
            </span>
          </Button>
        )}
      </div>
    </div>
  );
}
