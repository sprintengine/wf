/** The site's client for /api/sessions (sessions/api/router.ts): /track shares, the map shows. */
import type {
  SessionInput,
  SessionTrack,
  SharedSession,
  SharedSessions,
} from "../../sessions/shared/types";
import { request, type ApiSettings } from "./http";

export function sessionsApi(getToken: () => Promise<string | null>) {
  const settings: ApiSettings = {
    prefix: "/api/sessions",
    subject: "Shared sessions",
    getToken,
  };
  const ask = <T>(method: string, path: string, body?: unknown) =>
    request<T>(settings, method, path, body);
  return {
    list: async () => (await ask<SharedSessions>("GET", "")).sessions,
    track: async (id: string) =>
      (await ask<SessionTrack>("GET", `/${id}/track`)).lines,
    share: (input: SessionInput) => ask<SharedSession>("POST", "", input),
    takeDown: (id: string) => ask<void>("DELETE", `/${id}`),
    flag: (id: string) => ask<void>("POST", `/${id}/flag`),
  };
}
