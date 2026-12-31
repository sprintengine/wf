/** The page's client for /api/lost-found (lostfound/api/router.ts). */
import type {
  Answer,
  Kind,
  Mine,
  Report,
  ReportInput,
  ReportsPage,
} from "../../../lostfound/shared/types";
import { request, type ApiSettings } from "../../../shared/web/http";
import { staleMentions } from "../../../shared/web/mentionList";
import { uploadPhoto } from "../../../shared/web/uploadPhoto";

export function lostFoundApi(getToken: () => Promise<string | null>) {
  const settings: ApiSettings = {
    prefix: "/api/lost-found",
    subject: "Lost and found",
    getToken,
  };
  const ask = <T>(method: string, path: string, body?: unknown) =>
    request<T>(settings, method, path, body);
  /** The same, for what changes what the @ list offers. */
  const change = async <T>(method: string, path: string, body?: unknown) => {
    const answer = await ask<T>(method, path, body);
    staleMentions();
    return answer;
  };
  return {
    list({
      kind,
      spot,
      before,
    }: {
      kind: Kind | null;
      spot: string | null;
      before?: string;
    }) {
      const query = new URLSearchParams();
      if (kind) query.set("kind", kind);
      if (spot) query.set("spot", spot);
      if (before) query.set("before", before);
      return ask<ReportsPage>("GET", query.size ? `?${query}` : "");
    },
    one: (id: string) => ask<Report>("GET", `/${encodeURIComponent(id)}`),
    mine: () => ask<Mine>("GET", "/mine"),
    report: (input: ReportInput) => change<Report>("POST", "", input),
    takeDown: (id: string) => change<void>("DELETE", `/${id}`),
    answer: (id: string, message: string, email: string) =>
      ask<Answer>("POST", `/${id}/answers`, { message, email }),
    yes: (id: string, email: string) =>
      ask<void>("POST", `/answers/${id}/yes`, { email }),
    no: (id: string) => ask<void>("POST", `/answers/${id}/no`),
    flag: (id: string) => ask<void>("POST", `/${id}/flag`),
    keep: (id: string) => ask<void>("DELETE", `/${id}/flags`),
    photo: (file: File) => uploadPhoto(ask, file),
  };
}

export type LostFoundApi = ReturnType<typeof lostFoundApi>;
