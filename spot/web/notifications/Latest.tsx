/** The newest few notifications, under the bell (./Bell.tsx). Loaded as it is pressed. */
import { Settings } from "lucide-react";
import { NOTIFICATIONS_HREF, settingsHref } from "../../../force5/src/siteNav";
import type { NotificationsApi } from "../../../shared/web/notificationsApi";
import { Button, Notice } from "../../../ui";
import { tv } from "../../../ui/tv";
import { NotificationRows } from "./NotificationRows";
import { useNotifications } from "./useNotifications";

const styles = tv({
  slots: {
    head: "flex items-center justify-between gap-2 pb-1 pl-3",
    title: "m-0 font-body text-lead font-semibold text-ink",
    tools: "flex items-center gap-1",
  },
});

const SHOWN = 5;

export default function Latest({ api }: { api: NotificationsApi }) {
  const s = styles();
  const { loaded, again, failed, allRead, markAll, open } =
    useNotifications(api);
  return (
    <>
      <div className={s.head()}>
        <h2 className={s.title()}>Notifications</h2>
        <div className={s.tools()}>
          <Button
            variant="quiet"
            size="sm"
            disabled={allRead}
            onClick={markAll}
          >
            Mark all read
          </Button>
          <Button
            variant="quiet"
            size="sm"
            icon
            href={settingsHref("notifications")}
            aria-label="Notification settings"
            title="Notification settings"
          >
            <Settings size={16} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
      </div>
      {failed && <Notice level="warn" alert title={failed} />}
      {loaded.state === "failed" ? (
        <Notice
          level="warn"
          alert
          title={loaded.message}
          action={
            <Button size="sm" onClick={again}>
              Try again
            </Button>
          }
        />
      ) : (
        <NotificationRows
          items={
            loaded.state === "ready" ? loaded.value.items.slice(0, SHOWN) : null
          }
          onOpen={open}
        />
      )}
      <Button variant="quiet" size="sm" href={NOTIFICATIONS_HREF}>
        See all
      </Button>
    </>
  );
}
