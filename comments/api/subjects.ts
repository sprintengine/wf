/**
 * What can be commented on: for each kind, the section that has it says
 * whether it is there for this reader. A thing nobody else can see has
 * comments nobody else can read.
 */
import { PLACES, placeName } from "../../alerts/api/forecast.js";
import type { EventsRepo } from "../../events/api/repo.js";
import {
  eventHref,
  lostFoundHref,
  riderHref,
  sharedSessionHref,
  spotHref,
} from "../../force5/src/siteNav.js";
import type { LostFoundRepo } from "../../lostfound/api/repo.js";
import { maySeeReport } from "../../lostfound/api/router.js";
import { reportTitle } from "../../lostfound/shared/types.js";
import type { SessionsRepo } from "../../sessions/api/repo.js";
import { isOnMapAt, maySeeSession } from "../../sessions/api/router.js";
import type { People } from "../../site/api/users.js";
import type { CommentKind } from "../shared/types.js";
import type { FindSubject, Reader } from "./router.js";

export function subjectsOf(sections: {
  people: People;
  events?: EventsRepo;
  sessions?: { repo: SessionsRepo; now: () => Date };
  lostFound?: LostFoundRepo;
  /** A listing's title, where this reader can see it. */
  listing: (id: string, reader: Reader) => Promise<string | null>;
}): Record<CommentKind, FindSubject> {
  const { people, events, sessions, lostFound, listing } = sections;
  return {
    spots: async (id) =>
      PLACES.has(id)
        ? { name: placeName(id), href: `${spotHref(id)}#comments` }
        : null,
    async events(id) {
      const event = await events?.get(id);
      return event ? { name: event.title, href: eventHref(id) } : null;
    },
    async activities(id, reader) {
      const row = await sessions?.repo.get(id);
      if (!row || !maySeeSession(row, reader, sessions!.now())) return null;
      const rider = await people.users.getUser(row.userId);
      return {
        name: `${rider?.displayName ?? "A rider"}’s activity`,
        // Its own page is there while it is on the map; its rider's has it after.
        href:
          rider && !isOnMapAt(row, sessions!.now())
            ? riderHref(rider.handle)
            : sharedSessionHref(id),
      };
    },
    async "lost-found"(id, reader) {
      const row = await lostFound?.get(id);
      const answered = async () =>
        reader.userId !== null &&
        (await lostFound!.answersBy(reader.userId)).some(
          (answer) => answer.reportId === id,
        );
      if (!row || !maySeeReport(row, reader, row.settled && (await answered())))
        return null;
      return { name: reportTitle(row), href: `${lostFoundHref(id)}#comments` };
    },
    async listings(id, reader) {
      const name = await listing(id, reader);
      return name === null
        ? null
        : { name, href: `/market/listing/${id}#comments` };
    },
  };
}
