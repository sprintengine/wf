/** Which of the @ list's things to show for what has been typed after the @. */
import { fold } from "../../shared/web/spotSearch";
import type { Mentionable } from "../shared/types";

/** Each kind in a word, which finds all of them: "@event". */
export const KIND_WORD: Record<Mentionable["kind"], string> = {
  activities: "Activity",
  events: "Event",
  authors: "Rider",
  riders: "Rider",
  spots: "Forecast",
  listings: "For sale",
  "lost-found": "Lost and found",
};

const MOST = 8;
/** Friends, before anything is typed: they come before everything else. */
const FRIENDS_AT_FIRST = 4;
/** Of each kind, before anything is typed. */
const AT_FIRST: Record<Mentionable["kind"], number> = {
  activities: 3,
  events: 3,
  authors: 2,
  spots: 2,
  listings: 1,
  "lost-found": 1,
  riders: 2,
};

export function matchesFor(
  items: readonly Mentionable[],
  query: string,
  starred: readonly string[],
): Mentionable[] {
  const q = fold(query.trim());
  if (!q) {
    const mine = [
      ...items.filter((i) => i.kind !== "spots"),
      ...starred.flatMap(
        (id) => items.find((i) => i.kind === "spots" && i.id === id) ?? [],
      ),
    ];
    return [
      ...mine.filter((i) => i.friend).slice(0, FRIENDS_AT_FIRST),
      ...(Object.keys(AT_FIRST) as Mentionable["kind"][]).flatMap((kind) =>
        mine
          .filter((i) => i.kind === kind && !i.friend)
          .slice(0, AT_FIRST[kind]),
      ),
    ];
  }
  const rank = (item: Mentionable) => {
    const name = fold(item.name);
    if (name.startsWith(q)) return 0;
    if (name.includes(` ${q}`)) return 1;
    if (fold(KIND_WORD[item.kind]).startsWith(q)) return 2;
    return q.length > 2 && fold(`${name} ${item.detail ?? ""}`).includes(q)
      ? 3
      : null;
  };
  return items
    .flatMap((item) => {
      const at = rank(item);
      return at === null ? [] : [{ item, at }];
    })
    .sort(
      (a, b) =>
        a.at - b.at ||
        Number(b.item.friend ?? false) - Number(a.item.friend ?? false),
    )
    .slice(0, MOST)
    .map(({ item }) => item);
}
