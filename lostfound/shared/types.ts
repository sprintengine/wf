/**
 * Lost and found: what the page and the API (lostfound/api) say to each
 * other. Plain data and small rules, imported by both sides.
 */

export const DETAILS_MAX = 1000;
export const EMAIL_MAX = 200;
/** How many reports a page of them holds. */
export const REPORTS_PAGE = 20;
/** A report is taken down by itself after this long. */
export const KEPT_DAYS = 180;

export const KINDS = ["lost", "found"] as const;
export type Kind = (typeof KINDS)[number];

export const ITEMS = [
  "wing",
  "board",
  "foil",
  "paddle",
  "leash",
  "clothing",
  "electronics",
  "keys",
  "other",
] as const;
export type Item = (typeof ITEMS)[number];

export const ITEM_NAMES: Record<Item, string> = {
  wing: "Wing",
  board: "Board",
  foil: "Foil or mast",
  paddle: "Paddle",
  leash: "Leash or harness",
  clothing: "Wetsuit or clothing",
  electronics: "Watch, phone or camera",
  keys: "Keys",
  other: "Something else",
};

export interface Report {
  id: string;
  kind: Kind;
  item: Item;
  spotId: string;
  spotName: string;
  /** The day it was found, or the first and last day it may have been lost: YYYY-MM-DD. */
  from: string;
  to: string;
  /** Its author keeps the details and the photo back. */
  hidden: boolean;
  /** Null where they are kept back from this reader. */
  details: string | null;
  photoUrl: string | null;
  createdAt: string;
  /** The reader made it. */
  mine: boolean;
  /** The reader has already answered it. */
  answered: boolean;
  /** How many people have flagged it. Sent to the site's team only. */
  flags?: number;
}

export interface ReportsPage {
  /** Newest first. */
  reports: Report[];
  /** Whether there are older ones: ask again with `before` the last id here. */
  more: boolean;
}

export type AnswerState = "waiting" | "yes" | "no";

/** Somebody's answer to a report: "that's mine", or "I found it". */
export interface Answer {
  id: string;
  message: string;
  state: AnswerState;
  createdAt: string;
  /** The other person's address, once the report's author has said yes. */
  email: string | null;
}

/** A report of the reader's own. */
export interface MyReport {
  report: Report;
  answers: Answer[];
  /** Reports of the other kind that may be the same thing. */
  matches: Report[];
}

/** An answer the reader gave to somebody else's report. */
export interface MyAnswer {
  report: Report;
  answer: Answer;
}

export interface Mine {
  reports: MyReport[];
  answers: MyAnswer[];
}

export interface ReportInput {
  kind: Kind;
  item: Item;
  spotId: string;
  from: string;
  to: string;
  hidden: boolean;
  details: string;
  photoKey: string | null;
}

/** "Wing found", "Keys lost". */
export const reportTitle = ({ item, kind }: Pick<Report, "item" | "kind">) =>
  item === "other"
    ? kind === "lost"
      ? "Something lost"
      : "Something found"
    : `${ITEM_NAMES[item]} ${kind}`;
