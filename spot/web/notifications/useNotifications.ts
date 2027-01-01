/** The reader's notifications, and reading them. */
import { useCallback, useState } from "react";
import type {
  Notification,
  NotificationsList,
} from "../../../notifications/shared/types";
import { said } from "../../../shared/web/http";
import type { NotificationsApi } from "../../../shared/web/notificationsApi";
import { setUnread } from "../../../shared/web/unread";
import { useLoaded } from "../riders/useSessions";

export function useNotifications(api: NotificationsApi | null) {
  const read = useCallback(async () => {
    const list = await api!.list();
    setUnread(list.unread);
    return list;
  }, [api]);
  const { loaded, again, set } = useLoaded<NotificationsList>(
    api ? read : null,
  );
  const [failed, setFailed] = useState<string | null>(null);
  /** These, or all of them. */
  const mark = async (ids?: string[]) => {
    if (loaded.state !== "ready") return;
    setFailed(null);
    set({
      ...loaded.value,
      items: loaded.value.items.map((item) =>
        !ids || ids.includes(item.id) ? { ...item, unread: false } : item,
      ),
    });
    try {
      setUnread(await api!.read(ids));
    } catch (reason) {
      // Following one goes on all the same, and it is still new.
      if (!ids) setFailed(said(reason));
      again();
    }
  };
  return {
    loaded,
    again,
    failed,
    allRead:
      loaded.state !== "ready" ||
      !loaded.value.items.some((item) => item.unread),
    markAll: () => void mark(),
    open: (item: Notification) => {
      if (item.unread) void mark([item.id]);
    },
  };
}
