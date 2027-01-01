import { beforeEach, describe, expect, it, vi } from "vitest";
import { installStateOf, installWayOf } from "./install";

const ios = (
  rest: string,
  device = "iPhone; CPU iPhone OS 18_7 like Mac OS X",
) => `Mozilla/5.0 (${device}) AppleWebKit/605.1.15 (KHTML, like Gecko) ${rest}`;
const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";

describe("how a browser installs the site", () => {
  it.each([
    ["safari-share", ios("Version/18.6 Mobile/15E148 Safari/604.1")],
    ["safari-dots", ios("Version/26.1 Mobile/15E148 Safari/604.1")],
    ["safari-menu", ios("Version/27.0 Mobile/15E148 Safari/604.1")],
    ["ios-chrome", ios("CriOS/143.0.0.0 Mobile/15E148 Safari/604.1")],
    ["ios-other", ios("FxiOS/140.0 Mobile/15E148 Safari/605.1.15")],
    ["in-app", ios("Mobile/15E148 Instagram 400.0.0.0")],
    // Another app's web view, which does not say which.
    ["in-app", ios("Mobile/15E148")],
    ["android", ANDROID],
    ["in-app", ANDROID.replace("; K)", "; K; wv)")],
  ])("is %s", (way, agent) => {
    expect(installWayOf(agent, 5)).toBe(way);
  });

  it("knows an iPad, which calls itself a Mac, by its touch screen", () => {
    expect(installWayOf(MAC, 5)).toBe("safari-share");
    expect(installWayOf(MAC, 0)).toBeNull();
  });
});

describe("whether it is offered", () => {
  it("is to a rider who has been before and has not answered", () => {
    expect(installStateOf("android", false, true, null).offered).toBe(true);
    expect(installStateOf("android", false, false, null).offered).toBe(false);
  });

  it("stays in the menu once answered, and nowhere once installed", () => {
    expect(installStateOf("safari-menu", false, true, "answered")).toEqual({
      way: "safari-menu",
      offered: false,
    });
    for (const gone of [
      installStateOf("android", false, true, "installed"),
      installStateOf("android", true, true, null),
    ])
      expect(gone).toEqual({ way: null, offered: false });
  });

  it("is not on the page inside another app, which cannot", () => {
    expect(installStateOf("in-app", false, true, null)).toEqual({
      way: "in-app",
      offered: false,
    });
  });
});

describe("Android's own question", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("is held until the rider presses, and asked once", async () => {
    const page = new EventTarget();
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      addEventListener: page.addEventListener.bind(page),
      matchMedia: () => ({ matches: false }),
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
      },
    });
    vi.stubGlobal("navigator", { userAgent: ANDROID, maxTouchPoints: 5 });
    const install = await import("./install");
    install.startInstall(true);
    expect(await install.askToInstall()).toBe(false);

    const asks = vi.fn(() => Promise.resolve());
    const event = Object.assign(
      new Event("beforeinstallprompt", { cancelable: true }),
      { prompt: asks, userChoice: Promise.resolve({ outcome: "accepted" }) },
    );
    page.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(asks).not.toHaveBeenCalled();
    expect(await install.askToInstall()).toBe(true);
    expect(asks).toHaveBeenCalledOnce();

    // Pressed before the browser is ready: it waits, and then asks.
    Object.assign(window, { onbeforeinstallprompt: null });
    const early = install.askToInstall();
    // Pressed again meanwhile: still one question.
    const again = install.askToInstall();
    page.dispatchEvent(
      Object.assign(new Event("beforeinstallprompt"), {
        prompt: asks,
        userChoice: Promise.resolve({ outcome: "accepted" }),
      }),
    );
    expect(await early).toBe(true);
    expect(await again).toBe(true);
    expect(asks).toHaveBeenCalledTimes(2);

    page.dispatchEvent(new Event("appinstalled"));
    expect(install.installState().way).toBeNull();
    install.answerOffer();
    expect(store.get(install.INSTALL_KEY)).toBe("installed");
    vi.unstubAllGlobals();
  });
});
