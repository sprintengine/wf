/**
 * What the @ list in a comment offers, kept in this browser so that an @ asks
 * the API for nothing: it is fetched on the first one, and again once it is an
 * hour old, or a minute when what is typed is not in it. What a rider adds, changes or takes away here is written into it
 * as it happens (sessionsApi.ts, eventsApi.ts). It goes when they sign out.
 */
import type { Mentionable, MentionList } from "../../comments/shared/types";

const KEY = "wingfoil:mentions.v1";
const FRESH_MS = 3600 * 1000;
/** For a name that is not in it: somebody may have joined since. */
export const MISSED_FRESH_MS = 60 * 1000;

interface Kept {
  userId: string;
  at: number;
  items: Mentionable[];
}

function read(): Kept | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as Kept | null;
    return kept && Array.isArray(kept.items) ? kept : null;
  } catch {
    return null;
  }
}

/** Kept for the page too, for a browser that stores nothing. */
let page: Kept | null = null;
const current = () => read() ?? page;

function write(kept: Kept | null) {
  page = kept;
  try {
    if (kept) localStorage.setItem(KEY, JSON.stringify(kept));
    else localStorage.removeItem(KEY);
  } catch {
    // The page's own copy still holds.
  }
}

/** What is kept for this person, however old. */
export function keptMentions(userId: string): Mentionable[] | null {
  const kept = current();
  return kept?.userId === userId ? kept.items : null;
}

let asking: { userId: string; answer: Promise<Mentionable[]> } | null = null;

/** The list for this person: the kept one while it is fresh, or a new one. */
export function mentionList(
  userId: string,
  fetchList: () => Promise<MentionList>,
  now = Date.now(),
  freshMs = FRESH_MS,
): Promise<Mentionable[]> {
  const kept = current();
  if (kept?.userId === userId && Math.abs(now - kept.at) < freshMs)
    return Promise.resolve(kept.items);
  if (asking?.userId === userId) return asking.answer;
  const answer = fetchList()
    .then(({ items }) => {
      write({ userId, at: now, items });
      return items;
    })
    .finally(() => {
      asking = null;
    });
  asking = { userId, answer };
  return answer;
}

/** Puts a thing first in the kept list, or in its own place when it is there. */
export function rememberMention(item: Mentionable) {
  const kept = current();
  if (!kept) return;
  const same = (i: Mentionable) => i.kind === item.kind && i.id === item.id;
  write({
    ...kept,
    items: kept.items.some(same)
      ? kept.items.map((i) => (same(i) ? item : i))
      : [item, ...kept.items],
  });
}

export function forgetMention(kind: Mentionable["kind"], id: string) {
  const kept = current();
  if (kept)
    write({
      ...kept,
      items: kept.items.filter((i) => i.kind !== kind || i.id !== id),
    });
}

/** Something else changed: the next @ shows what is kept, and asks again. */
export function staleMentions() {
  const kept = current();
  if (kept) write({ ...kept, at: 0 });
}

export const dropMentions = () => write(null);
