import { Check, UserRound } from "lucide-react";
import { Button } from "../../ui";
import { riderSummary, type ProfileProposal } from "../shared/protocol";
import type { ProposalStatus } from "./chat";
import * as assistantCopy from "../../copy/assistant";
import { fill } from "../../copy/fillNodes";

/**
 * A profile change Gust has prepared. Nothing is saved until the rider taps
 * Confirm; then the map rates everything for the new profile.
 */
export function ProposalCard({
  proposal,
  status,
  onConfirm,
  onDismiss,
}: {
  proposal: ProfileProposal;
  status: ProposalStatus;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  return (
    <article
      className="flex flex-col gap-3 rounded-surface bg-sunken p-4 font-body text-ink on-card"
      aria-label={assistantCopy.riderProfileProposal}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ground text-ink-2">
          <UserRound size={16} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="grid min-w-0 gap-0.5">
          <p className="m-0 font-body text-body text-ink-muted">
            {assistantCopy.riderProfile}
          </p>
          <p className="m-0 font-body text-prose font-semibold">
            {proposal.summary}
          </p>
          <p className="m-0 font-body text-body text-ink-2">
            {assistantCopy.weUseYourProfileToSuggest}
          </p>
        </div>
      </div>
      {status === "pending" ? (
        <div className="flex gap-2">
          <Button size="sm" onClick={onConfirm}>
            {assistantCopy.confirm}
          </Button>
          <Button variant="quiet" size="sm" onClick={onDismiss}>
            {assistantCopy.notNow}
          </Button>
        </div>
      ) : (
        <p
          className="m-0 inline-flex items-center gap-1 font-body text-body text-ink-2"
          role="status"
        >
          {status === "saved" ? (
            <>
              <Check size={14} className="text-ok" aria-hidden="true" />{" "}
              {fill(assistantCopy.savedRider, {
                rider: riderSummary(proposal.rider),
              })}
            </>
          ) : (
            assistantCopy.notSaved
          )}
        </p>
      )}
    </article>
  );
}
