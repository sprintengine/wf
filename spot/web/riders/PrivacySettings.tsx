/** Privacy in Settings: what other riders can find out. */
import { useCallback, useState } from "react";
import type { FriendSettings } from "../../../friends/shared/types";
import { said } from "../../../shared/web/http";
import { Button, Notice, Rows, Skeleton, SwitchRow } from "../../../ui";
import { SignInFor } from "../notifications/SignInFor";
import { useLoaded, type Reader } from "./useSessions";

const SWITCHES = [
  ["byEmail", "Riders with your email can find you"],
  ["showOnline", "Riders can see when you’re online"],
] as const satisfies readonly (readonly [keyof FriendSettings, string])[];

export function PrivacySettings({ reader }: { reader: Reader }) {
  const { friends: api, signedIn } = reader;
  const read = useCallback(() => api.mine(), [api]);
  const { loaded, again, set } = useLoaded(signedIn ? read : null);
  const [failed, setFailed] = useState<string | null>(null);
  if (signedIn === false)
    return (
      <SignInFor reader={reader} title="Sign in to choose who can find you" />
    );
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
  if (loaded.state === "loading") return <Skeleton className="h-16 w-full" />;
  const mine = loaded.value;
  const change = async (to: Partial<FriendSettings>) => {
    setFailed(null);
    set({ ...mine, ...to });
    try {
      await api.change(to);
    } catch (reason) {
      set(mine);
      setFailed(said(reason));
    }
  };
  return (
    <>
      {failed && <Notice level="warn" alert title={failed} />}
      <Rows as="div">
        {SWITCHES.map(([setting, title]) => (
          <SwitchRow
            key={setting}
            title={title}
            checked={mine[setting]}
            onChange={(on) => void change({ [setting]: on })}
          />
        ))}
      </Rows>
    </>
  );
}
