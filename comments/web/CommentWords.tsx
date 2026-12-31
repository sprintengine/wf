/** A comment's words, each thing named in them a link with its glyph. */
import { Fragment } from "react";
import { Link } from "../../ui";
import { tv } from "../../ui/tv";
import type { Comment } from "../shared/types";
import { MentionGlyph } from "./MentionGlyph";
import { KIND_WORD } from "./matches";

const styles = tv({
  slots: {
    // The glyph stays on the line of the name's first word.
    first: "whitespace-nowrap",
    glyph: "-mt-0.5 mr-1 inline-block align-middle",
    // A name that wraps leaves no underlined space at the end of its line.
    name: "whitespace-normal",
    // A rider with no page is still somebody; a thing that can't be opened is not there.
    rider: "font-semibold text-ink",
    unseen: "text-ink-muted",
  },
});

export function CommentWords({
  body,
  mentions = [],
}: Pick<Comment, "body" | "mentions">) {
  const s = styles();
  let from = 0;
  const parts = mentions.map(({ kind, at, length, href }) => {
    const before = body.slice(from, at);
    from = at + length;
    const [first, ...rest] = body.slice(at, from).split(/(?=\s)/);
    const name = (
      <>
        <span className={s.first()}>
          <MentionGlyph kind={kind} className={s.glyph()} />
          {first}
        </span>
        {rest.join("")}
      </>
    );
    return (
      <Fragment key={at}>
        {before}
        {href ? (
          <Link
            className={s.name()}
            href={href}
            title={KIND_WORD[kind]}
            data-mention={kind}
          >
            {name}
          </Link>
        ) : (
          <span
            className={kind === "riders" ? s.rider() : s.unseen()}
            data-mention={kind}
          >
            {name}
          </span>
        )}
      </Fragment>
    );
  });
  return (
    <>
      {parts}
      {body.slice(from)}
    </>
  );
}
