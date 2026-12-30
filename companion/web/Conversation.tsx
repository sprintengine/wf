import { useEffect, useRef } from "react";
import { Notice } from "../../ui/Notice";
import { COMPANION_NAME, type MapAction } from "../shared/protocol";
import { Character } from "./Character";
import type { AssistantMessage, Message } from "./chat";
import { MOOD_LABEL } from "./mood";
import { ProposalCard } from "./ProposalCard";
import { RichText } from "./RichText";
import { SpotCard } from "./SpotCard";
import { ToolChips } from "./ToolChips";
import type { Companion as CompanionState } from "./useCompanion";

function Reply({
  message,
  gust,
  onShow,
}: {
  message: AssistantMessage;
  gust: CompanionState;
  onShow: (actions: MapAction[]) => void;
}) {
  return (
    <li className="flex flex-col gap-2" aria-busy={message.live || undefined}>
      <span className="sr-only">{COMPANION_NAME} said</span>
      <ToolChips tools={message.tools} />
      {message.parts.map((part, i) =>
        part.kind === "text" ? (
          <div key={i} className="font-body text-prose leading-normal text-ink">
            <RichText text={part.text} />
          </div>
        ) : part.kind === "card" ? (
          <SpotCard
            key={i}
            card={part.card}
            onShow={onShow}
            // A run of cards is a ranking: the leader in full, the rest a line each.
            compact={message.parts[i - 1]?.kind === "card"}
          />
        ) : (
          <ProposalCard
            key={i}
            proposal={part.proposal}
            status={part.status}
            onConfirm={() =>
              gust.answerProposal(part.proposal.id, part.proposal.rider)
            }
            onDismiss={() => gust.answerProposal(part.proposal.id, null)}
          />
        ),
      )}
      {message.error && (
        <Notice level="warn" alert title={message.error.message} />
      )}
    </li>
  );
}

/** What was asked and answered: a chunk of its own, for once something was. */
export default function Conversation({
  gust,
  onShow,
}: {
  gust: CompanionState;
  onShow: (actions: MapAction[]) => void;
}) {
  const end = useRef<HTMLDivElement>(null);
  const messages: Message[] = gust.chat.messages;
  const last = messages.at(-1);
  const size =
    last?.role === "assistant"
      ? last.parts.length +
        last.tools.length +
        JSON.stringify(last.parts.at(-1) ?? "").length
      : 0;
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, size]);
  const waiting =
    last?.role === "assistant" &&
    last.live &&
    !last.parts.length &&
    !last.tools.length;
  return (
    <div className="flex flex-col gap-4">
      <div
        role="log"
        aria-live="polite"
        aria-label={`Conversation with ${COMPANION_NAME}`}
      >
        <ol className="m-0 flex list-none flex-col gap-5 p-0">
          {messages.map((m) =>
            m.role === "user" ? (
              <li key={m.id} className="flex justify-end pl-10">
                <span className="sr-only">You said</span>
                <p className="m-0 rounded-surface bg-sunken px-3.5 py-2.5 font-body text-prose whitespace-pre-wrap text-ink">
                  {m.text}
                </p>
              </li>
            ) : (
              <Reply key={m.id} message={m} gust={gust} onShow={onShow} />
            ),
          )}
        </ol>
      </div>
      {waiting && (
        <p
          className="m-0 flex items-center gap-2 font-body text-body text-ink-muted"
          role="status"
        >
          <Character mood="thinking" size={30} /> {COMPANION_NAME} is{" "}
          {MOOD_LABEL.thinking}…
        </p>
      )}
      <div ref={end} />
    </div>
  );
}
