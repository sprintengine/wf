/** A LostFoundRepo on plain maps, with the Postgres one's semantics. */
import type { MemoryUsersRepo } from "../../site/api/repo-memory.js";
import type { AnswerRow, LostFoundRepo, ReportRow } from "./repo.js";

export function memoryLostFoundRepo(
  users: Pick<MemoryUsersRepo, "peek">,
  now: () => Date = () => new Date(),
): LostFoundRepo {
  // Maps keep the order things were added in, which is the order of their times.
  const reports = new Map<string, Omit<ReportRow, "flags">>();
  const answers = new Map<string, AnswerRow>();
  const flags = new Map<string, Set<string>>();
  const row = (r: Omit<ReportRow, "flags">): ReportRow => ({
    ...r,
    flags: flags.get(r.id)?.size ?? 0,
  });
  const newest = () => [...reports.values()].reverse();
  const person = (id: string) => {
    if (!users.peek(id)) throw new Error(`No user ${id}`);
  };
  const remove = (id: string) => {
    reports.delete(id);
    flags.delete(id);
    for (const a of [...answers.values()])
      if (a.reportId === id) answers.delete(a.id);
  };

  return {
    async list({ kind, spotId, since, before, limit }) {
      const all = newest();
      const at = before === null ? -1 : all.findIndex((r) => r.id === before);
      if (before !== null && at < 0) return [];
      return all
        .slice(at + 1)
        .filter(
          (r) =>
            !r.settled &&
            (kind === null || r.kind === kind) &&
            (spotId === null || r.spotId === spotId) &&
            (since === null || r.to >= since),
        )
        .slice(0, limit)
        .map(row);
    },
    async get(id) {
      const r = reports.get(id);
      return r ? row(r) : null;
    },
    async byAuthor(userId) {
      return newest()
        .filter((r) => r.authorId === userId)
        .map(row);
    },
    async add(report) {
      person(report.authorId);
      const r = { ...report, settled: false, createdAt: now() };
      reports.set(r.id, r);
      return row(r);
    },
    async remove(id) {
      remove(id);
    },
    async expire(before) {
      const old = newest().filter((r) => r.createdAt < before);
      for (const r of old) remove(r.id);
      return old.flatMap((r) => r.photoKey ?? []);
    },
    async answer(answer) {
      person(answer.authorId);
      for (const a of answers.values())
        if (a.reportId === answer.reportId && a.authorId === answer.authorId)
          return null;
      const a: AnswerRow = {
        ...answer,
        state: "waiting",
        replyEmail: null,
        createdAt: now(),
      };
      answers.set(a.id, a);
      return { ...a };
    },
    async getAnswer(id) {
      const a = answers.get(id);
      return a ? { ...a } : null;
    },
    async answersTo(reportIds) {
      return [...answers.values()]
        .filter((a) => reportIds.includes(a.reportId))
        .map((a) => ({ ...a }));
    },
    async answersBy(userId) {
      return [...answers.values()]
        .reverse()
        .filter((a) => a.authorId === userId)
        .map((a) => ({ ...a }));
    },
    async accept(id, replyEmail) {
      const a = answers.get(id);
      const r = a && reports.get(a.reportId);
      if (!a || !r || r.settled || a.state !== "waiting") return false;
      r.settled = true;
      for (const other of answers.values())
        if (other.reportId === r.id && other.state === "waiting")
          other.state = "no";
      a.state = "yes";
      a.replyEmail = replyEmail;
      return true;
    },
    async decline(id) {
      const a = answers.get(id);
      if (a?.state !== "waiting") return false;
      a.state = "no";
      return true;
    },
    async flag(id, userId) {
      flags.set(id, (flags.get(id) ?? new Set()).add(userId));
    },
    async clearFlags(id) {
      flags.delete(id);
    },
    async forget(userId) {
      const theirs = newest().filter((r) => r.authorId === userId);
      for (const r of theirs) remove(r.id);
      for (const a of [...answers.values()])
        if (a.authorId === userId) answers.delete(a.id);
      for (const by of flags.values()) by.delete(userId);
      return theirs.flatMap((r) => r.photoKey ?? []);
    },
  };
}
