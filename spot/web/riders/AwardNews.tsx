/**
 * What a rider has just won, over whatever page they are on, one after another
 * until they have closed each. shared/web/useRiderSync.tsx brings it, once a
 * month on each device (./awardNews.ts).
 */
import { useState } from "react";
import type { Award } from "../../../sessions/shared/types";
import { AwardDialog } from "./AwardDialog";

export default function AwardNews({
  awards,
  name,
  onSeen,
}: {
  awards: readonly Award[];
  name: string;
  onSeen: () => void;
}) {
  const [at, setAt] = useState(0);
  const award = awards[at];
  if (!award) return null;
  return (
    <AwardDialog
      // A dialog of its own each, so that its badge comes up again.
      key={award.id}
      award={award}
      name={name}
      title="You won an award"
      aside={awards.length > 1 ? `${at + 1} / ${awards.length}` : undefined}
      onClose={() => {
        setAt(at + 1);
        if (at + 1 === awards.length) onSeen();
      }}
    />
  );
}
