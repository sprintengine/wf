/**
 * Finding a riding place by what a rider types: its name, any of its other
 * names, or the start of its county, with accents and case let go of. The
 * top bar's search (ui/SpotSearch.tsx) asks it on every page, so a name found
 * on one is found on all of them. Synchronous: there are about 150 places.
 */

/** As much of a riding place as finding it by name needs. */
export interface Findable {
  id: string;
  name: string;
  county?: string;
  aliases?: readonly string[];
}

/** Text as it is compared: no accents, lower case. */
export const fold = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * The places a query names, best first: a name that starts with it, then a
 * starred place, then by name. None for an empty query.
 */
export function findSpots<S extends Findable>(
  spots: readonly S[],
  query: string,
  starred: readonly string[],
): S[] {
  const q = fold(query.trim());
  if (!q) return [];
  return spots
    .filter(
      (s) =>
        fold(s.name).includes(q) ||
        fold(s.county ?? "").startsWith(q) ||
        (s.aliases ?? []).some((a) => fold(a).includes(q)),
    )
    .sort(
      (a, b) =>
        Number(fold(b.name).startsWith(q)) -
          Number(fold(a.name).startsWith(q)) ||
        Number(starred.includes(b.id)) - Number(starred.includes(a.id)) ||
        a.name.localeCompare(b.name),
    );
}

/** How many single letters apart two words are: added, dropped or changed. */
function lettersApart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
    row = next;
  }
  return row[b.length];
}

/**
 * The places a query that names none may have meant, closest first: a letter
 * in four may be wrong, against the whole name, the name without its spaces,
 * or as much of it as was typed. None for a query of under four letters, or
 * for one nothing is close to.
 */
export function closeSpots<S extends Findable>(
  spots: readonly S[],
  query: string,
): S[] {
  const letters = (s: string) => fold(s).replace(/[^a-z0-9]/g, "");
  const q = letters(query);
  if (q.length < 4) return [];
  const most = Math.floor(q.length / 4);
  return spots
    .map((spot) => ({
      spot,
      apart: Math.min(
        ...[spot.name, ...(spot.aliases ?? [])].flatMap((name) => {
          const n = letters(name);
          return [lettersApart(q, n), lettersApart(q, n.slice(0, q.length))];
        }),
      ),
    }))
    .filter(({ apart }) => apart <= most)
    .sort((a, b) => a.apart - b.apart || a.spot.name.localeCompare(b.spot.name))
    .map(({ spot }) => spot);
}

/**
 * Where the query falls in a name, as [start, end) in the name's own
 * characters, accents and case let go of; null where it is not in it.
 */
export function matchIn(name: string, query: string): [number, number] | null {
  const q = fold(query.trim());
  if (!q) return null;
  // Fold one character at a time, so a position in the folded name maps
  // back to the character it came from.
  let folded = "";
  const from: number[] = [];
  Array.from(name).reduce((at, ch) => {
    const f = fold(ch);
    for (let k = 0; k < f.length; k++) from.push(at);
    folded += f;
    return at + ch.length;
  }, 0);
  const i = folded.indexOf(q);
  if (i < 0) return null;
  const end = i + q.length < from.length ? from[i + q.length] : name.length;
  return [from[i], end];
}
