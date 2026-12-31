/**
 * How a comment's words carry what they name: `<@kind:id>`, where the name
 * goes. The name itself is not kept, so it is always the thing's own as it is
 * now, and each reader is only told what they may see. The @ list's box writes
 * these (../web/draft.ts), and the API reads them (../api/mentions.ts).
 */
import { MENTION_KINDS, type Mentionable } from "./types.js";

export interface Mark {
  kind: Mentionable["kind"];
  id: string;
}

const MARK = new RegExp(
  `<@(${[...MENTION_KINDS, "authors"].join("|")}):([A-Za-z0-9_-]{1,80})>`,
  "g",
);

export const markOf = ({ kind, id }: Mark) => `<@${kind}:${id}>`;

export const marksIn = (body: string): (Mark & { at: number })[] =>
  [...body.matchAll(MARK)].map((match) => ({
    kind: match[1] as Mark["kind"],
    id: match[2],
    at: match.index,
  }));

export const withoutMarks = (body: string) => body.replace(MARK, "");
