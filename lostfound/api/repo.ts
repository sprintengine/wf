/**
 * The persistence seam for lost and found: `repo-pg.ts` on Postgres,
 * `repo-memory.ts` on plain maps for tests and for running the API with no
 * database. What is taken down is deleted, not kept.
 */
import type { AnswerState, Item, Kind } from "../shared/types.js";

export interface NewReport {
  id: string;
  kind: Kind;
  item: Item;
  spotId: string;
  from: string;
  to: string;
  hidden: boolean;
  details: string;
  photoKey: string | null;
  authorId: string;
}

export interface ReportRow extends NewReport {
  /** Its author has said yes to an answer: off the list. */
  settled: boolean;
  createdAt: Date;
  flags: number;
}

export interface NewAnswer {
  id: string;
  reportId: string;
  authorId: string;
  message: string;
  email: string;
}

export interface AnswerRow extends NewAnswer {
  state: AnswerState;
  /** The report's author's address, given with a yes. */
  replyEmail: string | null;
  createdAt: Date;
}

export interface LostFoundRepo {
  /** The open reports, newest first, older than the report `before` when one is given. */
  list(query: {
    kind: Kind | null;
    spotId: string | null;
    /** Only those whose last day is this one or later. */
    since: string | null;
    before: string | null;
    limit: number;
  }): Promise<ReportRow[]>;
  get(id: string): Promise<ReportRow | null>;
  /** A person's own, settled ones too, newest first. */
  byAuthor(userId: string): Promise<ReportRow[]>;
  /** The author must already have a row in `users`. */
  add(report: NewReport): Promise<ReportRow>;
  /** Deletes it, its answers and its flags. */
  remove(id: string): Promise<void>;
  /** Deletes every report older than `before`, and says which photos went with them. */
  expire(before: Date): Promise<string[]>;

  /** Null when this person has answered this report already. */
  answer(answer: NewAnswer): Promise<AnswerRow | null>;
  getAnswer(id: string): Promise<AnswerRow | null>;
  /** Oldest first. */
  answersTo(reportIds: readonly string[]): Promise<AnswerRow[]>;
  /** Newest first. */
  answersBy(userId: string): Promise<AnswerRow[]>;
  /**
   * Yes settles the report, keeps the author's address for the one who
   * answered and says no to everyone else waiting. False when the report is
   * settled or the answer has been answered already.
   */
  accept(id: string, replyEmail: string): Promise<boolean>;
  decline(id: string): Promise<boolean>;

  /** A second flag from the same person changes nothing. */
  flag(id: string, userId: string): Promise<void>;
  clearFlags(id: string): Promise<void>;

  /**
   * Their account is being deleted: their reports go, with the answers to
   * them, and so do their own answers and flags. Answers which photos went.
   */
  forget(userId: string): Promise<string[]>;
}
