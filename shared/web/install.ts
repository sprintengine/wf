/**
 * Installing the site as an app: how this phone does it, whether it has been
 * done, and whether to offer it. What is drawn of it is shared/web/InstallOffer.tsx.
 *
 * Android's browsers say when the site can be installed (`beforeinstallprompt`)
 * and ask the rider themselves. An iPhone has no such thing: the rider adds the
 * site to the Home Screen from the browser's Share menu, so there the site can
 * only say how. It is also the only way to have notifications on an iPhone.
 */

/** How a phone installs the site. */
export type InstallWay =
  /** Safari on an iPhone or iPad: its Share menu, which moved in iOS 26 and 27. */
  | "safari-menu"
  | "safari-dots"
  | "safari-share"
  /** Chrome on an iPhone or iPad: Share, in the address bar. */
  | "ios-chrome"
  /** Another browser there: Share, somewhere in its menu. */
  | "ios-other"
  /** A browser on Android: its own question, or else its menu. */
  | "android"
  /** A page opened inside another app, which cannot install anything. */
  | "in-app";

export const isIosWay = (way: InstallWay | null) =>
  way !== null && way !== "android" && way !== "in-app";

/** How the browser with this name installs a site, or null on a computer. */
export function installWayOf(
  userAgent: string,
  touchPoints: number,
): InstallWay | null {
  const android = /Android/i.test(userAgent);
  // An iPad calls itself a Mac, which has no touch screen.
  const ios =
    /iPhone|iPad|iPod/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && touchPoints > 1);
  if (!android && !ios) return null;
  if (
    /FBAN|FBAV|FB_IAB|Instagram|Snapchat|TikTok|musical_ly|LinkedInApp|GSA\/|; wv\)/i.test(
      userAgent,
    )
  )
    return "in-app";
  if (android) return "android";
  if (/CriOS/i.test(userAgent)) return "ios-chrome";
  if (/FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|Brave/i.test(userAgent))
    return "ios-other";
  // Safari alone says its version so; an app's own web view does not.
  const version = /Version\/(\d+)/.exec(userAgent);
  if (!version) return "in-app";
  const major = Number(version[1]);
  // An iPad has Share in its bar whatever the version.
  if (!/iPhone|iPod/i.test(userAgent) || major < 26) return "safari-share";
  return major === 26 ? "safari-dots" : "safari-menu";
}

export const STANDALONE_QUERY = "(display-mode: standalone)";

/** Whether this is the installed site, in its own window. */
export function isStandalone(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(STANDALONE_QUERY).matches
  );
}

/**
 * Kept once the offer has been answered (closed, or followed), and once the
 * site has been installed. On Android the installed site and the browser share
 * it, so the browser knows; on an iPhone they share nothing.
 */
export const INSTALL_KEY = "wingfoil.install.v1";
type Answer = "answered" | "installed";

type Store = Pick<Storage, "getItem" | "setItem">;
const device = (): Store | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const kept = (storage: Store | null): string | null => {
  try {
    return storage ? storage.getItem(INSTALL_KEY) : "answered";
  } catch {
    // What cannot be kept would be asked again on every page.
    return "answered";
  }
};

/** What Android's browsers hand the page, to ask with later. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface InstallState {
  /** How to install it here, or null where it is installed or cannot be. */
  way: InstallWay | null;
  /** Whether to offer it on the page, as well as in the menu. */
  offered: boolean;
}

const NOTHING: InstallState = { way: null, offered: false };
let state = NOTHING;
let prompt: InstallPromptEvent | null = null;
/** A press that came before the browser was ready to ask. */
let waiting: (() => void) | null = null;
/** How long such a press waits: within what a browser counts as just pressed. */
const READY_MS = 2500;
const listeners = new Set<() => void>();

function set(next: InstallState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function keep(answer: Answer) {
  try {
    device()?.setItem(INSTALL_KEY, answer);
  } catch {
    // Best effort: it may be offered once more.
  }
}

export const installState = (): InstallState => state;

export function onInstallChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/**
 * What there is to offer. `returning` is whether the rider had used the site
 * before this page: nobody is asked to install a site they have just met.
 */
export function installStateOf(
  way: InstallWay | null,
  standalone: boolean,
  returning: boolean,
  answer: string | null,
): InstallState {
  if (!way || standalone || answer === "installed") return NOTHING;
  return { way, offered: way !== "in-app" && returning && answer === null };
}

/** Once, as the page opens (src/main.tsx). */
export function startInstall(returning: boolean) {
  if (isStandalone()) {
    keep("installed");
    return;
  }
  const way = installWayOf(navigator.userAgent, navigator.maxTouchPoints);
  // A computer's browser has an install button of its own.
  if (!way) return;
  set(installStateOf(way, false, returning, kept(device())));
  window.addEventListener("beforeinstallprompt", (event) => {
    // The site asks, where the rider presses for it, not the browser.
    event.preventDefault();
    prompt = event as InstallPromptEvent;
    waiting?.();
    // It is only said where the site is not installed: removed since, then.
    if (!state.way) set({ way, offered: false });
  });
  window.addEventListener("appinstalled", () => {
    prompt = null;
    keep("installed");
    set(NOTHING);
  });
}

/** The offer on the page is closed for good. The menu keeps its row. */
export function answerOffer() {
  if (state.offered) set({ ...state, offered: false });
  if (kept(device()) !== "installed") keep("answered");
}

/**
 * Has the browser ask, where it can. False where it cannot, and the rider is
 * to be shown how (`InstallDialog`).
 */
export function askToInstall(): Promise<boolean> {
  // A second press while the first still waits is the same press.
  asking ??= ask().finally(() => {
    asking = null;
  });
  return asking;
}
let asking: Promise<boolean> | null = null;

async function ask(): Promise<boolean> {
  // Chrome takes a moment after the page opens. One that never asks (Firefox)
  // has no such event, and is not waited for.
  if (!prompt && state.way === "android" && "onbeforeinstallprompt" in window)
    await new Promise<void>((resolve) => {
      waiting = resolve;
      setTimeout(resolve, READY_MS);
    });
  const event = prompt;
  if (!event) return false;
  // Good for one question only: the browser hands over another if it is refused.
  prompt = null;
  try {
    await event.prompt();
    await event.userChoice;
    return true;
  } catch {
    return false;
  }
}
