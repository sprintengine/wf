/** The site's client for /api/notifications and /api/favourites (notifications/api/router.ts). */
import type {
  NotificationSettings,
  NotificationTopics,
  NotificationsList,
  PushTarget,
} from "../../notifications/shared/types";
import { request, type ApiSettings } from "./http";

export function notificationsApi(getToken: () => Promise<string | null>) {
  const settings: ApiSettings = {
    prefix: "/api",
    subject: "Your notifications",
    getToken,
  };
  const ask = <T>(
    method: string,
    path: string,
    body?: unknown,
    keepalive?: boolean,
  ) =>
    request<T>(
      { ...settings, keepalive },
      method,
      `/notifications${path}`,
      body,
    );
  return {
    list: () => ask<NotificationsList>("GET", ""),
    unread: async () =>
      (await ask<{ unread: number }>("GET", "/unread")).unread,
    /** Everything, or only these; how many are still new. */
    read: async (ids?: string[]) =>
      (await ask<{ unread: number }>("POST", "/read", { ids }, true)).unread,
    settings: () => ask<NotificationSettings>("GET", "/settings"),
    change: (topics: NotificationTopics) =>
      ask<void>("PUT", "/settings", topics),
    addTarget: (target: PushTarget) => ask<void>("PUT", "/targets", target),
    removeTarget: (endpoint: string) =>
      ask<void>("DELETE", "/targets", { endpoint }),
    favourites: async () =>
      (await request<{ spots: string[] }>(settings, "GET", "/favourites"))
        .spots,
    setFavourites: async (spots: readonly string[]) =>
      (
        await request<{ spots: string[] }>(settings, "PUT", "/favourites", {
          spots,
        })
      ).spots,
  };
}

export type NotificationsApi = ReturnType<typeof notificationsApi>;
