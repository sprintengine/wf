/**
 * Notifications in Settings: what a rider is told of, and whether this phone or
 * computer shows it with the site shut. Comments at a favourite spot are under
 * the bell alone, and never sent.
 */
import { useCallback, useEffect, useState } from "react";
import type { NotificationTopics } from "../../../notifications/shared/types";
import { FEATURES } from "../../../shared/web/features";
import { said } from "../../../shared/web/http";
import { useInstall } from "../../../shared/web/InstallOffer";
import {
  pushState,
  turnOffPush,
  turnOnPush,
  type PushState,
} from "../../../shared/web/push";
import {
  Button,
  Heading,
  Notice,
  Rows,
  Skeleton,
  SwitchRow,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import { useLoaded, type Reader } from "../riders/useSessions";
import { SignInFor } from "./SignInFor";

const styles = tv({
  slots: {
    base: "grid content-start gap-7",
    part: "grid content-start gap-3",
    blocked: "m-0 text-prose text-ink-2",
  },
});

const TOPIC_TITLES: Record<keyof NotificationTopics, string> = {
  replies: "Replies and mentions",
  events: "Events at your favourite spots",
  comments: "Comments at your favourite spots",
};
const shown = (
  [
    FEATURES.comments && "replies",
    FEATURES.events && "events",
    FEATURES.comments && "comments",
  ] as const
).filter((topic) => topic !== false && topic !== undefined);

export function NotificationSettings({ reader }: { reader: Reader }) {
  const s = styles();
  const { notifications: api, signedIn, userId } = reader;
  const read = useCallback(() => api.settings(), [api]);
  const { loaded, again, set } = useLoaded(signedIn ? read : null);
  const [failed, setFailed] = useState<string | null>(null);
  const [push, setPush] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const { way, install, dialog } = useInstall();
  useEffect(() => {
    if (userId) void pushState(userId).then(setPush, () => setPush("none"));
  }, [userId]);

  if (signedIn === false)
    return <SignInFor reader={reader} title="Sign in to get notifications" />;
  if (loaded.state === "failed")
    return (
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
    );
  if (loaded.state === "loading" || !userId)
    return <Skeleton className="h-40 w-full" />;
  const { pushKey, ...topics } = loaded.value;

  const change = async (topic: keyof NotificationTopics, on: boolean) => {
    const next = { ...topics, [topic]: on };
    setFailed(null);
    set({ ...next, pushKey });
    try {
      await api.change(next);
    } catch (reason) {
      set(loaded.value);
      setFailed(said(reason));
    }
  };
  const changePush = async (on: boolean) => {
    if (push === "install") return install();
    setFailed(null);
    setBusy(true);
    try {
      if (on) setPush(await turnOnPush(api, userId, pushKey));
      else {
        await turnOffPush(api);
        setPush("off");
      }
    } catch (reason) {
      setFailed(said(reason));
      setPush(await pushState(userId).catch(() => "off" as const));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={s.base()}>
      {failed && <Notice level="warn" alert title={failed} />}
      <Rows as="div">
        {shown.map((topic) => (
          <SwitchRow
            key={topic}
            title={TOPIC_TITLES[topic]}
            detail={
              topic === "comments"
                ? "On the site only, under the bell"
                : undefined
            }
            checked={topics[topic]}
            onChange={(on) => void change(topic, on)}
          />
        ))}
      </Rows>
      {push && push !== "none" && (
        <section className={s.part()}>
          <Heading as="h3">When the site is closed</Heading>
          {push === "blocked" ? (
            <p className={s.blocked()}>
              Your browser blocks notifications from this site. Allow them in
              its settings.
            </p>
          ) : (
            <Rows as="div">
              <SwitchRow
                title={way ? "Notify this phone" : "Notify this computer"}
                detail={
                  push === "install"
                    ? "On an iPhone, install the site first"
                    : undefined
                }
                checked={push === "on"}
                disabled={busy}
                onChange={(on) => void changePush(on)}
              />
            </Rows>
          )}
        </section>
      )}
      {dialog}
    </div>
  );
}
