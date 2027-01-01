/** A part of Settings that is on a rider's account, for whoever is not signed in. */
import { Button } from "../../../ui";
import { tv } from "../../../ui/tv";
import type { Reader } from "../riders/useSessions";

const styles = tv({
  slots: {
    base: "grid justify-items-start gap-4 rounded-surface bg-sunken on-card p-5",
    title: "m-0 font-body text-prose font-medium text-ink",
  },
});

export function SignInFor({
  reader,
  title,
}: {
  reader: Reader;
  title: string;
}) {
  const s = styles();
  return (
    <div className={s.base()}>
      <p className={s.title()}>{title}</p>
      <Button variant="primary" disabled={reader.none} onClick={reader.signIn}>
        Sign in
      </Button>
    </div>
  );
}
