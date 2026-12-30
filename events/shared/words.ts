/** An event's day in words, for its page and the pictures of it. */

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
