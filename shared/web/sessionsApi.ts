/**
 * The site's client for /api/sessions (sessions/api/router.ts): /track saves,
 * the riders' pages keep and publish, the map shows.
 */
import type {
  LinkedWatch,
  Leaderboards,
  Period,
  RiderSessions,
  SavedSession,
  SessionChange,
  SessionInput,
  SessionTrack,
  SharedSessions,
} from "../../sessions/shared/types";
import { request, type ApiSettings } from "./http";

export function sessionsApi(getToken: () => Promise<string | null>) {
  const settings: ApiSettings = {
    prefix: "/api/sessions",
    subject: "Activities",
    getToken,
  };
  const ask = <T>(method: string, path: string, body?: unknown) =>
    request<T>(settings, method, path, body);
  return {
    list: async () => (await ask<SharedSessions>("GET", "")).sessions,
    track: async (id: string) =>
      (await ask<SessionTrack>("GET", `/${id}/track`)).lines,
    mine: () => ask<RiderSessions>("GET", "/mine"),
    rider: (handle: string) =>
      ask<RiderSessions>("GET", `/riders/${encodeURIComponent(handle)}`),
    leaderboards: (period: Period) =>
      ask<Leaderboards>("GET", `/leaderboards?period=${period}`),
    save: (input: SessionInput) => ask<SavedSession>("POST", "", input),
    change: (id: string, change: SessionChange) =>
      ask<SavedSession>("PUT", `/${id}`, change),
    remove: (id: string) => ask<void>("DELETE", `/${id}`),
    watches: () => ask<LinkedWatch[]>("GET", "/watches"),
    linkWatch: (code: string) => ask<void>("POST", "/watches/link", { code }),
    unlinkWatch: (id: string) => ask<void>("DELETE", `/watches/${id}`),
    flag: (id: string) => ask<void>("POST", `/${id}/flag`),
  };
}

export type SessionsApi = ReturnType<typeof sessionsApi>;
