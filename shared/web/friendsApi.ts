/** The site's client for /api/friends (friends/api/router.ts). */
import type {
  Found,
  FoundBy,
  Friends,
  FriendSettings,
  Invite,
  RiderCard,
} from "../../friends/shared/types";
import { request, type ApiSettings } from "./http";
import { staleMentions } from "./mentionList";

export function friendsApi(getToken: () => Promise<string | null>) {
  const settings: ApiSettings = {
    prefix: "/api/friends",
    subject: "Friends",
    getToken,
  };
  const ask = <T>(method: string, path: string, body?: unknown) =>
    request<T>(settings, method, path, body);
  const rider = (handle: string) => `/riders/${encodeURIComponent(handle)}`;
  return {
    mine: () => ask<Friends>("GET", ""),
    find: (query: string) => ask<Found[]>("POST", "/find", { query }),
    invite: (code: string) =>
      ask<Invite>("GET", `/links/${encodeURIComponent(code)}`),
    rider: (handle: string) => ask<RiderCard>("GET", rider(handle)),
    // Who comes first in a comment's @ list changes with either.
    add: async (handle: string, by: FoundBy = {}) => {
      await ask<void>("PUT", rider(handle), by);
      staleMentions();
    },
    remove: async (handle: string) => {
      await ask<void>("DELETE", rider(handle));
      staleMentions();
    },
    ignore: (handle: string) => ask<void>("POST", `${rider(handle)}/ignore`),
    change: (settings: Partial<FriendSettings>) =>
      ask<void>("PUT", "/settings", settings),
    /** The reader is here. */
    online: () => ask<void>("PUT", "/online"),
  };
}

export type FriendsApi = ReturnType<typeof friendsApi>;
