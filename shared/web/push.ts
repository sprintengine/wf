/**
 * Notifications on this phone or computer, shown by the browser with the site
 * shut (public/sw.js). A browser gives a page an address to send them to, once
 * its reader has said yes; the address is kept with their account.
 *
 * An iPhone has them for the installed site alone (./install.ts), so there is
 * nothing to turn on in Safari until then.
 */
import type { PushTarget } from "../../notifications/shared/types";
import { API_ROOT } from "./http";
import { installWayOf, isIosWay, isStandalone } from "./install";
import type { NotificationsApi } from "./notificationsApi";

/** Whose this browser's notifications are, while they are on. */
const PUSH_KEY = "wingfoil.push.v1";

export type PushState =
  /** Not in this browser. */
  | "none"
  /** Once the site is installed: an iPhone. */
  | "install"
  /** The reader said no to the browser, which will not let the site ask again. */
  | "blocked"
  | "off"
  | "on";

const kept = () => {
  try {
    return localStorage.getItem(PUSH_KEY);
  } catch {
    return null;
  }
};
const keep = (userId: string | null) => {
  try {
    if (userId === null) localStorage.removeItem(PUSH_KEY);
    else localStorage.setItem(PUSH_KEY, userId);
  } catch {
    // Storage blocked: the switch is found off on the next visit.
  }
};

const canPush = () =>
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

const registered = () => navigator.serviceWorker.getRegistration("/");
const subscribed = async () =>
  (await (await registered())?.pushManager.getSubscription()) ?? null;

export async function pushState(userId: string): Promise<PushState> {
  const way = installWayOf(navigator.userAgent, navigator.maxTouchPoints);
  if (!isStandalone() && isIosWay(way)) return "install";
  if (!canPush()) return "none";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" &&
    kept() === userId &&
    (await subscribed())
    ? "on"
    : "off";
}

const targetOf = (subscription: PushSubscription) =>
  subscription.toJSON() as PushTarget;

/** Asks the browser, and then the reader. What it is now. */
export async function turnOnPush(
  api: NotificationsApi,
  userId: string,
  pushKey: string,
): Promise<PushState> {
  if ((await Notification.requestPermission()) !== "granted")
    return pushState(userId);
  // The worker tells the API what was pressed, and is a file with no settings.
  await navigator.serviceWorker.register(
    `/sw.js?api=${encodeURIComponent(API_ROOT)}`,
    { scope: "/" },
  );
  const { pushManager } = await navigator.serviceWorker.ready;
  // One made for another key cannot be used with this.
  await (await pushManager.getSubscription())?.unsubscribe();
  const subscription = await pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: pushKey,
  });
  await api.addTarget(targetOf(subscription));
  keep(userId);
  return "on";
}

export async function turnOffPush(api: NotificationsApi): Promise<void> {
  const subscription = await subscribed();
  if (subscription) {
    await api.removeTarget(subscription.endpoint);
    await subscription.unsubscribe();
  }
  keep(null);
}

const SAID_KEY = "wingfoil.push.said";

/** A browser can change the address by itself: said again, once a visit. */
export async function keepPush(
  api: NotificationsApi,
  userId: string,
): Promise<void> {
  try {
    if (!canPush() || kept() === null || sessionStorage.getItem(SAID_KEY))
      return;
    if (kept() !== userId) return await dropPush();
    const subscription = await subscribed();
    if (!subscription) return keep(null);
    await api.addTarget(targetOf(subscription));
    sessionStorage.setItem(SAID_KEY, "1");
  } catch {
    // Offline: on the next visit.
  }
}

/** Signed out: nothing of theirs is shown here any more. */
export async function dropPush(): Promise<void> {
  if (kept() === null) return;
  keep(null);
  try {
    await (await subscribed())?.unsubscribe();
  } catch {
    // The push service says so the next time it is sent to.
  }
}
