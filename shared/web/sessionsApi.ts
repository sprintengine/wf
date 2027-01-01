/**
 * The site's client for /api/sessions (sessions/api/router.ts): /track saves,
 * the riders' pages keep and publish, the map shows.
 */
import type {
  LinkedWatch,
  Leaderboards,
  Period,
  FreshAwards,
  RiderSessions,
  SavedSession,
  SessionChange,
  SessionInput,
  SessionTrack,
  SharedAward,
  SharedSessions,
  SpotSessions,
  Winners,
} from "../../sessions/shared/types";
import { request, type ApiSettings } from "./http";
import type { Mentionable } from "../../comments/shared/types";
import { sessionName } from "../../sessions/shared/words";
import { forgetMention, rememberMention } from "./mentionList";

/** As the @ list in a comment has it. */
const activityMention = (session: SavedSession): Mentionable => ({
  kind: "activities",
  id: session.id,
  name: sessionName(session),
  detail: `${session.km.toFixed(1)} km`,
  ...(session.published ? {} : { hidden: true }),
});

export function sessionsApi(getToken: () => Promise<string | null>) {
  const settings: ApiSettings = {
    prefix: "/api/sessions",
    subject: "Activities",
    getToken,
  };
  const ask = <T>(method: string, path: string, body?: unknown) =>
    request<T>(settings, method, path, body);
  /** In the @ list too, as it is now. */
  const kept = (session: SavedSession) => {
    rememberMention(activityMention(session));
    return session;
  };
  return {
    list: async () => (await ask<SharedSessions>("GET", "")).sessions,
    track: async (id: string) =>
      (await ask<SessionTrack>("GET", `/${id}/track`)).lines,
    mine: () => ask<RiderSessions>("GET", "/mine"),
    rider: (handle: string) =>
      ask<RiderSessions>("GET", `/riders/${encodeURIComponent(handle)}`),
    atSpot: (id: string) =>
      ask<SpotSessions>("GET", `/spots/${encodeURIComponent(id)}`),
    leaderboards: (period: Period) =>
      ask<Leaderboards>("GET", `/leaderboards?period=${period}`),
    winners: () => ask<Winners>("GET", "/awards"),
    freshAwards: () => ask<FreshAwards>("GET", "/awards/fresh"),
    seenAwards: () => ask<void>("POST", "/awards/seen"),
    award: (id: string) => ask<SharedAward>("GET", `/awards/${id}`),
    save: async (input: SessionInput) =>
      kept(await ask<SavedSession>("POST", "", input)),
    change: async (id: string, change: SessionChange) =>
      kept(await ask<SavedSession>("PUT", `/${id}`, change)),
    remove: async (id: string) => {
      await ask<void>("DELETE", `/${id}`);
      forgetMention("activities", id);
    },
    watches: () => ask<LinkedWatch[]>("GET", "/watches"),
    linkWatch: (code: string) => ask<void>("POST", "/watches/link", { code }),
    unlinkWatch: (id: string) => ask<void>("DELETE", `/watches/${id}`),
    flag: (id: string) => ask<void>("POST", `/${id}/flag`),
  };
}

export type SessionsApi = ReturnType<typeof sessionsApi>;
