import { afterEach, describe, expect, it, vi } from "vitest";

const at = (href: string) => {
  const url = new URL(href);
  return {
    href: url.href,
    hostname: url.hostname,
    pathname: url.pathname,
    search: url.search,
    hash: url.hash,
  } as Location;
};

/** The module as a page at `href` loads it, which settles the site's name. */
async function onPage(href: string) {
  vi.resetModules();
  const location = at(href);
  const replaceState = vi.fn();
  const kept = new Map<string, string>();
  const store = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
  vi.stubGlobal("location", location);
  vi.stubGlobal("sessionStorage", store);
  vi.stubGlobal("window", { location, history: { state: null, replaceState } });
  vi.stubEnv("VITE_CLERK_PUBLISHABLE_KEY", "pk_test_page");
  return { ...(await import("./signedIn")), replaceState, location };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("where a reader signs in", () => {
  it("is the page itself on wingfoil.ie, and on a preview of either name", async () => {
    for (const href of [
      "https://wingfoil.ie/spot/brandon",
      "https://staging.example/?brand=uk",
      "https://uk.preview.example/",
    ]) {
      const page = await onPage(href);
      expect(page.signInElsewhere(page.location), href).toBeNull();
    }
  });

  it("is the same page of wingfoil.ie from wingfoiler.co.uk", async () => {
    const page = await onPage(
      "https://wingfoiler.co.uk/spot/brandon?day=2#wind",
    );
    expect(page.signInElsewhere(page.location)).toBe(
      "https://wingfoil.ie/spot/brandon?day=2&signin=1#wind",
    );
  });

  it("opens once for a reader sent here for it, and leaves the address as it was", async () => {
    const page = await onPage(
      "https://wingfoil.ie/spot/brandon?day=2&signin=1",
    );
    page.readSignInRequest();
    expect(page.replaceState).toHaveBeenCalledWith(
      null,
      "",
      "/spot/brandon?day=2",
    );
    expect(page.takeSignInRequest()).toBe(true);
    expect(page.takeSignInRequest()).toBe(false);
  });

  it("opens for nobody else", async () => {
    const page = await onPage("https://wingfoil.ie/spot/brandon");
    page.readSignInRequest();
    expect(page.replaceState).not.toHaveBeenCalled();
    expect(page.takeSignInRequest()).toBe(false);
  });
});
