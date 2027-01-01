/** An event in words, for its page, a spot's and the pictures of it. */

/** "Sat 13 June", with the year when it is not this one. */
export const eventDay = (day: string, today: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "long",
    ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
  })
    .format(Date.parse(`${day}T12:00:00Z`))
    .replace(",", "");

/** How many of the reader's friends are named before the rest are counted. */
const NAMED = 2;

/** "3 going", or where friends are among them "Oisín, Niamh and 2 more going". */
export function goingWords(
  { going, friends = [] }: { going: number; friends?: readonly string[] },
  over = false,
): string {
  const named = friends.slice(0, NAMED);
  const more = going - named.length;
  const who = !named.length
    ? String(going)
    : more > 0
      ? `${named.join(", ")} and ${more} more`
      : named.join(" and ");
  return `${who}\u00a0${over ? "there" : "going"}`;
}
