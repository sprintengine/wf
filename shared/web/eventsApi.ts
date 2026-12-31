/** The site's client for /api/events (events/api/router.ts), and the map's for lost and found's marks. */
import type {
  EventInput,
  EventsList,
  MapEvent,
} from "../../events/shared/types";
import type { Report } from "../../lostfound/shared/types";
import { eventDay } from "../../events/shared/words";
import { request, type ApiSettings } from "./http";
import type { Mentionable } from "../../comments/shared/types";
import { forgetMention, rememberMention } from "./mentionList";
import { uploadPhoto } from "./uploadPhoto";

/** As the @ list in a comment has it. */
const eventMention = (event: MapEvent, day: string): Mentionable => ({
  kind: "events",
  id: event.id,
  name: event.title,
  detail: `${event.spotName}, ${day}`,
});

export function eventsApi(getToken: () => Promise<string | null>) {
  const settings: ApiSettings = {
    prefix: "/api/events",
    subject: "Events",
    getToken,
  };
  const ask = <T>(method: string, path: string, body?: unknown) =>
    request<T>(settings, method, path, body);
  return {
    list: async (from: string, to: string) =>
      (await ask<EventsList>("GET", `?from=${from}&to=${to}`)).events,
    one: (id: string) => ask<MapEvent>("GET", `/${id}`),
    add: async (input: EventInput) => {
      const event = await ask<MapEvent>("POST", "", input);
      const today = new Date().toISOString();
      rememberMention(eventMention(event, eventDay(event.day, today)));
      return event;
    },
    takeDown: async (id: string) => {
      await ask<void>("DELETE", `/${id}`);
      forgetMention("events", id);
    },
    going: (id: string, yes: boolean) =>
      ask<void>(yes ? "PUT" : "DELETE", `/${id}/going`),
    flag: (id: string) => ask<void>("POST", `/${id}/flag`),
    keep: (id: string) => ask<void>("DELETE", `/${id}/flags`),
    addPhotos: (id: string, photoKeys: string[]) =>
      ask<MapEvent>("POST", `/${id}/photos`, { photoKeys }),
    removePhoto: (id: string, photo: string) =>
      ask<void>("DELETE", `/${id}/photos/${photo}`),
    photo: (file: File) => uploadPhoto(ask, file),
  };
}

export type EventsApi = ReturnType<typeof eventsApi>;

/** What riders have lost and found, since a day. The same for everyone. */
export const lostAndFound = async (since: string) =>
  (
    await request<{ reports: Report[] }>(
      {
        prefix: "/api/lost-found",
        subject: "Lost and found",
        getToken: async () => null,
      },
      "GET",
      `/map?since=${since}`,
    )
  ).reports;
