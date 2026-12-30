/** The page's client for /api/lost-found (lostfound/api/router.ts). */
import type {
  Answer,
  Kind,
  Mine,
  Report,
  ReportInput,
  ReportsPage,
} from "../../../lostfound/shared/types";
import { request, sendBytes, type ApiSettings } from "../../../shared/web/http";
import { resizeImage } from "../../../shared/web/images";

interface UploadSlot {
  key: string;
  uploadUrl: string;
  method: string;
  headers: Record<string, string>;
}

export function lostFoundApi(getToken: () => Promise<string | null>) {
  const settings: ApiSettings = {
    prefix: "/api/lost-found",
    subject: "Lost and found",
    getToken,
  };
  const ask = <T>(method: string, path: string, body?: unknown) =>
    request<T>(settings, method, path, body);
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
    report: (input: ReportInput) => ask<Report>("POST", "", input),
    takeDown: (id: string) => ask<void>("DELETE", `/${id}`),
    answer: (id: string, message: string, email: string) =>
      ask<Answer>("POST", `/${id}/answers`, { message, email }),
    yes: (id: string, email: string) =>
      ask<void>("POST", `/answers/${id}/yes`, { email }),
    no: (id: string) => ask<void>("POST", `/answers/${id}/no`),
    flag: (id: string) => ask<void>("POST", `/${id}/flag`),
    keep: (id: string) => ask<void>("DELETE", `/${id}/flags`),
    /** Shrinks the photo, uploads it, and answers the key a report names it by. */
    async photo(file: File): Promise<{ key: string; preview: string }> {
      const { blob } = await resizeImage(file);
      const slot = await ask<UploadSlot>("POST", "/uploads", {
        contentType: blob.type,
        byteLength: blob.size,
      });
      await sendBytes(slot, blob, "The photo upload failed. Try again.");
      return { key: slot.key, preview: URL.createObjectURL(blob) };
    },
  };
}

export type LostFoundApi = ReturnType<typeof lostFoundApi>;

export const said = (reason: unknown) =>
  reason instanceof Error ? reason.message : "That did not work. Try again.";
