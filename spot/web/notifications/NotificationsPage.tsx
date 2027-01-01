/**
 * Notifications, at /notifications: everything that has happened at a rider's
 * favourite spots and to what they wrote, the latest first. What they are told
 * of is theirs to choose in Settings.
 */
import { Settings } from "lucide-react";
import { Suspense, lazy } from "react";
import { CHART_HREF, settingsHref } from "../../../force5/src/siteNav";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { NOTIFICATIONS_TITLE } from "../../../site/shared/pageTitle";
import { Button, Empty, Heading, Notice } from "../../../ui";
import { tv } from "../../../ui/tv";
import { SpotFrame } from "../Frame";
import { useReader } from "../riders/useSessions";
import { NotificationRows } from "./NotificationRows";
import { useNotifications } from "./useNotifications";

const AccountRider = lazy(() => import("../../../shared/web/AccountRider"));

const styles = tv({
  slots: {
    main: "mx-auto grid w-full max-w-form content-start gap-5 pt-7 pb-14 max-sm:pt-5",
    head: "flex flex-wrap items-center justify-between gap-3",
    tools: "flex items-center gap-2",
    list: "min-w-0 rounded-surface bg-sunken p-1 on-card",
  },
});

export default function NotificationsPage() {
  useExactTitle(NOTIFICATIONS_TITLE);
  const s = styles();
  const reader = useReader();
  const { loaded, again, failed, allRead, markAll, open } = useNotifications(
    reader.signedIn ? reader.notifications : null,
  );
  const out = reader.signedIn === false;
  return (
    <SpotFrame back={CHART_HREF} bleed={out}>
      {out ? (
        <main>
          <Empty
            as="h1"
            wide
            title="Sign in to see your notifications"
            actions={
              <Button
                variant="primary"
                disabled={reader.none}
                onClick={reader.signIn}
              >
                Sign in
              </Button>
            }
          >
            {reader.none && "You can’t sign in right now."}
          </Empty>
        </main>
      ) : (
        <main className={s.main()}>
          <div className={s.head()}>
            <Heading level="page">Notifications</Heading>
            <div className={s.tools()}>
              <Button size="sm" disabled={allRead} onClick={markAll}>
                Mark all read
              </Button>
              <Button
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
            <Empty
              title="Your notifications could not be loaded"
              alert
              actions={<Button onClick={again}>Try again</Button>}
            >
              {loaded.message}
            </Empty>
          ) : loaded.state === "ready" && !loaded.value.items.length ? (
            <Empty title="Nothing yet">
              Star your favourite spots, and you will hear of events and
              comments there.
            </Empty>
          ) : (
            <div className={s.list()}>
              <NotificationRows
                items={loaded.state === "ready" ? loaded.value.items : null}
                onOpen={open}
              />
            </div>
          )}
        </main>
      )}
      {reader.asked && (
        <Suspense fallback={null}>
          <AccountRider />
        </Suspense>
      )}
    </SpotFrame>
  );
}
