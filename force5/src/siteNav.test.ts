import { describe, expect, it } from "vitest";
import {
  APP_ROUTES,
  AT_PARAM,
  CHART_HREF,
  SETTINGS_HREF,
  accountHref,
  siteNavGroups,
  mapAsk,
  SITE_SECTIONS,
  asksChart,
  asksSettings,
  cameFromFinder,
  siteSections,
  chartAddress,
  isChartAddress,
  isOldFinderPath,
  isSpotPath,
  isStarsPath,
  mapSpotHref,
  pointFromId,
  pointHref,
  pointId,
  spotHref,
  spotIdFromPath,
  isAiPath,
  isCommunityPath,
  infoPageOf,
  isInfoPath,
  isMarketPath,
  isSwitchedOffPath,
  OWN_BUNDLE_PATHS,
  isMissingPath,
} from "./siteNav";

describe("isMissingPath", () => {
  it("is an address nothing answers", () => {
    expect(isMissingPath("/no/such/page")).toBe(true);
    expect(isMissingPath("/404.html")).toBe(true);
    expect(isMissingPath("/marketplace-of-ideas")).toBe(true);
  });
  it("is not the root, a section or the finder's old address", () => {
    for (const path of [
      "/",
      "/index.html",
      "/market",
      "/community/t/1",
      "/ai",
      "/spot/brandon",
      "/stars",
      "/spots",
    ])
      expect(isMissingPath(path), path).toBe(false);
  });
});

describe("OWN_BUNDLE_PATHS", () => {
  const claimed = (path: string) => OWN_BUNDLE_PATHS.some((p) => p.test(path));

  // The build preloads the map's chunk wherever none of these match, so it
  // must claim exactly what the entry point splits off.
  it("claims every path the entry point gives a bundle of its own", () => {
    for (const path of [
      "/market",
      "/market/sell",
      "/community/c/general",
      "/ai",
      "/spot/brandon",
      "/stars",
      "/privacy",
      "/terms",
      "/support/",
    ]) {
      expect(claimed(path)).toBe(true);
      expect(
        isMarketPath(path) ||
          isCommunityPath(path) ||
          isAiPath(path) ||
          isSpotPath(path) ||
          isInfoPath(path),
      ).toBe(true);
    }
  });

  it("leaves the map's paths alone", () => {
    for (const path of ["/", "", "/?spot=brandon", "/spots", "/marketplace"])
      expect(claimed(path)).toBe(false);
  });
});

describe("isMarketPath", () => {
  it("claims /market and everything under it", () => {
    expect(isMarketPath("/market")).toBe(true);
    expect(isMarketPath("/market/")).toBe(true);
    expect(isMarketPath("/market/sell")).toBe(true);
    expect(isMarketPath("/market/listing/abc123")).toBe(true);
    expect(isMarketPath("/market/listing/abc123/edit")).toBe(true);
  });

  it("does not claim a path that merely starts with the word", () => {
    expect(isMarketPath("/marketplace")).toBe(false);
    expect(isMarketPath("/markets")).toBe(false);
    expect(isMarketPath("/market-report")).toBe(false);
  });

  it("does not claim the map, or anything else on the site", () => {
    expect(isMarketPath("/")).toBe(false);
    expect(isMarketPath("")).toBe(false);
    expect(isMarketPath("/about")).toBe(false);
    // The query string is not part of a pathname, but a caller that passes one
    // should still land on the map rather than half-matching.
    expect(isMarketPath("/?spot=brandon")).toBe(false);
  });
});

describe("isCommunityPath", () => {
  it("claims /community and everything under it", () => {
    expect(isCommunityPath("/community")).toBe(true);
    expect(isCommunityPath("/community/")).toBe(true);
    expect(isCommunityPath("/community/following")).toBe(true);
    expect(isCommunityPath("/community/c/wings")).toBe(true);
    expect(isCommunityPath("/community/t/abc123/5m-or-6m")).toBe(true);
  });

  it("does not claim a path that merely starts with the word", () => {
    expect(isCommunityPath("/community-guidelines")).toBe(false);
    expect(isCommunityPath("/communityx")).toBe(false);
  });

  it("does not claim the map or the marketplace", () => {
    expect(isCommunityPath("/")).toBe(false);
    expect(isCommunityPath("")).toBe(false);
    expect(isCommunityPath("/market")).toBe(false);
    expect(isCommunityPath("/market/community")).toBe(false);
    expect(isCommunityPath("/?to=/community")).toBe(false);
  });
});

describe("isAiPath", () => {
  it("claims /ai and everything under it, and nothing that starts with the letters", () => {
    expect(isAiPath("/ai")).toBe(true);
    expect(isAiPath("/ai/")).toBe(true);
    expect(isAiPath("/air")).toBe(false);
    expect(isAiPath("/aid")).toBe(false);
    expect(isAiPath("/")).toBe(false);
    expect(isAiPath("/community/ai")).toBe(false);
  });
});

describe("SITE_SECTIONS", () => {
  it("links with absolute paths, because crossing sections is a page load", () => {
    for (const section of SITE_SECTIONS)
      expect(section.href.startsWith("/")).toBe(true);
  });

  it("offers exactly the sections the entry point branches on", () => {
    expect(SITE_SECTIONS).toEqual([
      { id: "map", href: "/", label: "Wind map" },
      { id: "market", href: "/market", label: "Marketplace" },
      { id: "community", href: "/community", label: "Community" },
      { id: "lost-found", href: "/lost-and-found", label: "Lost and found" },
      { id: "sessions", href: "/dashboard", label: "Your activities" },
      { id: "leaderboards", href: "/leaderboards", label: "Leaderboards" },
      {
        id: "contributions",
        href: "/contributions",
        label: "Your contributions",
      },
      { id: "ai", href: "/ai", label: "Use with AI" },
    ]);
  });

  it("gives each section an href the entry point routes to that section", () => {
    for (const section of SITE_SECTIONS) {
      expect(isMarketPath(section.href)).toBe(section.id === "market");
      expect(isCommunityPath(section.href)).toBe(section.id === "community");
      expect(isAiPath(section.href)).toBe(section.id === "ai");
    }
  });
});

describe("the menu's navigation", () => {
  const all = {
    market: true,
    community: true,
    lostFound: true,
    sessions: true,
  };
  const none = { market: false, community: false };

  it("is the forecast, what riders share, help, then what is yours with Settings last", () => {
    expect(
      siteNavGroups(all).map((group) => [
        group.name,
        group.rows.map((row) => row.label),
      ]),
    ).toEqual([
      ["Forecast", ["Spot finder", "Chart"]],
      [
        "Riders",
        ["Community", "Lost and found", "Marketplace", "Leaderboards"],
      ],
      [
        "Help",
        [
          "About the map",
          "Our model, explained",
          "Take the tour",
          "Use with AI",
        ],
      ],
      ["Yours", ["Your account", "Your activities", "Settings"]],
    ]);
  });

  it("leaves out what is switched off, and a group with nothing in it", () => {
    expect(siteNavGroups(none).map((group) => group.name)).toEqual([
      "Forecast",
      "Riders",
      "Help",
      "Yours",
    ]);
    expect(
      siteNavGroups(none).flatMap((group) => group.rows.map((row) => row.href)),
    ).toEqual([
      "/",
      "/?map",
      "/community",
      "/?about",
      "/stars",
      "/?tour",
      "/ai",
      "/?settings",
    ]);
  });

  it("keeps the community, switched off, as a row that is coming", () => {
    const row = (community: boolean) =>
      siteNavGroups({ ...all, community })
        .flatMap((group) => group.rows)
        .find(({ id }) => id === "community");
    expect(row(false)?.soon).toBe(true);
    expect(row(true)?.soon).toBeFalsy();
  });

  it("goes to the account where there is one to see", () => {
    expect(accountHref(all)).toBe("/community/u/me");
    // The community is off: the account has a page of its own.
    for (const on of ["market", "comments", "lostFound", "events", "sessions"])
      expect(accountHref({ ...none, [on]: true }), on).toBe("/account");
    expect(isSwitchedOffPath("/account", { ...none, comments: true })).toBe(
      false,
    );
    expect(isSwitchedOffPath("/account", none)).toBe(true);
    expect(accountHref(none)).toBeNull();
  });

  it("reads what an address asks the map to open, once, on the home page", () => {
    const at = (href: string) => new URL(href, "https://wingfoil.ie");
    expect(mapAsk(at("/?settings"))).toBe("settings");
    expect(mapAsk(at("/?customise"))).toBe("settings");
    // The display options were taken into Settings: their word opens it.
    expect(mapAsk(at("/?options"))).toBe("settings");
    expect(mapAsk(at("/?about"))).toBe("about");
    expect(mapAsk(at("/?tour"))).toBe("tour");
    expect(mapAsk(at("/?map"))).toBe(null);
    expect(mapAsk(at("/spot/keel?tour"))).toBe(null);
  });

  it("names the full chart with a word, and still reads the old one", () => {
    const at = (href: string) => new URL(href, "https://wingfoil.ie");
    expect(CHART_HREF).toBe("/?map");
    expect(asksChart(at(CHART_HREF))).toBe(true);
    expect(asksChart(at("/?chart"))).toBe(true);
    expect(asksChart(at("/?spot=keel&map"))).toBe(true);
    expect(asksChart(at("/"))).toBe(false);
    expect(asksChart(at("/?spot=map"))).toBe(false);
    expect(asksChart(at("/spots?map"))).toBe(false);
  });

  it("knows the full chart's addresses: its word, or a spot", () => {
    const at = (href: string) => new URL(href, "https://wingfoil.ie");
    expect(isChartAddress(at("/?map"))).toBe(true);
    expect(isChartAddress(at("/?spot=keel"))).toBe(true);
    expect(isChartAddress(at("/"))).toBe(false);
    expect(isChartAddress(at("/?settings"))).toBe(false);
    expect(isChartAddress(at("/spot/keel"))).toBe(false);
  });

  it("writes the full chart's address with a spot, or with its word for none", () => {
    expect(chartAddress("https://wingfoil.ie/?map", "keel")).toBe(
      "/?spot=keel",
    );
    expect(chartAddress("https://wingfoil.ie/?spot=keel", null)).toBe("/?map");
    expect(chartAddress("https://wingfoil.ie/?chart", null)).toBe("/?map");
    expect(chartAddress("https://wingfoil.ie/?map&x=1#k", null)).toBe(
      "/?map&x=1#k",
    );
  });

  it("asks the map for Settings with the word, and only on the chart's address", () => {
    const at = (href: string) => new URL(href, "https://wingfoil.ie");
    expect(SETTINGS_HREF).toBe("/?settings");
    expect(asksSettings(at(SETTINGS_HREF))).toBe(true);
    expect(asksSettings(at("/?spot=keel&settings"))).toBe(true);
    expect(asksSettings(at("/"))).toBe(false);
    expect(asksSettings(at("/?spot=settings"))).toBe(false);
    expect(asksSettings(at("/spots?settings"))).toBe(false);
  });

  it("still reads Settings' old word, Customise's, in links already out there", () => {
    const at = (href: string) => new URL(href, "https://wingfoil.ie");
    expect(asksSettings(at("/?customise"))).toBe(true);
    expect(asksSettings(at("/?spot=keel&customise"))).toBe(true);
    expect(asksSettings(at("/spots?customise"))).toBe(false);
  });
});

describe("isSpotPath", () => {
  it("claims /spot and every place under it", () => {
    expect(isSpotPath("/spot")).toBe(true);
    expect(isSpotPath("/spot/")).toBe(true);
    expect(isSpotPath("/spot/brandon")).toBe(true);
    expect(isSpotPath("/spot/brandon/")).toBe(true);
  });

  it("claims /stars, the bundle's other page, and isStarsPath tells it apart", () => {
    expect(isSpotPath("/stars")).toBe(true);
    expect(isSpotPath("/stars/")).toBe(true);
    expect(isSpotPath("/starship")).toBe(false);
    expect(isStarsPath("/stars")).toBe(true);
    expect(isStarsPath("/spot/brandon")).toBe(false);
    expect(isStarsPath("/starsign")).toBe(false);
  });

  it("does not claim a path that merely starts with the word", () => {
    expect(isSpotPath("/spots")).toBe(false);
    expect(isSpotPath("/spotify")).toBe(false);
    expect(isSpotPath("/")).toBe(false);
    expect(isSpotPath("/?spot=brandon")).toBe(false);
    expect(isSpotPath("/community/spot/brandon")).toBe(false);
  });
});

describe("spotIdFromPath", () => {
  it("reads the one segment after /spot, decoded", () => {
    expect(spotIdFromPath("/spot/brandon")).toBe("brandon");
    expect(spotIdFromPath("/spot/brandon/")).toBe("brandon");
    expect(spotIdFromPath("/spot/fi-inchydoney%20east")).toBe(
      "fi-inchydoney east",
    );
  });

  it("is null for the index, a deeper path, or a malformed escape", () => {
    expect(spotIdFromPath("/spot")).toBeNull();
    expect(spotIdFromPath("/spot/")).toBeNull();
    expect(spotIdFromPath("/spot/brandon/extra")).toBeNull();
    expect(spotIdFromPath("/spot/%E0%A4%A")).toBeNull();
  });

  it("round-trips with spotHref", () => {
    for (const id of ["brandon", "osm-blast-kilcrea", "a b/c"])
      expect(spotIdFromPath(spotHref(id))).toBe(id);
  });
});

describe("spotHref", () => {
  it("is the place's page, and the page at an hour when one is given", () => {
    expect(spotHref("brandon")).toBe("/spot/brandon");
    expect(spotHref("a b")).toBe("/spot/a%20b");
    expect(spotHref("brandon", "2026-09-14T13:00:00Z")).toBe(
      "/spot/brandon?at=2026-09-14T13%3A00%3A00Z",
    );
    expect(spotHref("brandon", "")).toBe("/spot/brandon");
  });

  it("keeps the hour readable as the page reads it", () => {
    const href = spotHref("brandon", "2026-09-14T13:00:00.000Z");
    const url = new URL(href, "https://example.com");
    expect(url.searchParams.get(AT_PARAM)).toBe("2026-09-14T13:00:00.000Z");
  });
});

describe("pointHref", () => {
  it("writes the point to four places, with its hour when one is given", () => {
    expect(pointHref(53.34123, -6.152)).toBe("/spot/@53.3412,-6.1520");
    expect(pointHref(53.34123, -6.152, "2026-09-14T13:00:00Z")).toBe(
      "/spot/@53.3412,-6.1520?at=2026-09-14T13%3A00%3A00Z",
    );
  });

  it("round-trips with spotIdFromPath and pointFromId", () => {
    const id = spotIdFromPath(pointHref(53.34123, -6.152));
    expect(id).toBe(pointId(53.34123, -6.152));
    expect(pointFromId(id!)).toEqual({ lat: 53.3412, lon: -6.152 });
    // A browser may write the "@" and the comma escaped.
    expect(spotIdFromPath("/spot/%4053.3412%2C-6.1520")).toBe(
      "@53.3412,-6.1520",
    );
  });
});

describe("pointFromId", () => {
  it("reads a point, and no riding place's id", () => {
    expect(pointFromId("@53.3412,-6.1520")).toEqual({
      lat: 53.3412,
      lon: -6.152,
    });
    expect(pointFromId("@-1,2")).toEqual({ lat: -1, lon: 2 });
    expect(pointFromId("brandon")).toBeNull();
    expect(pointFromId("53.3412,-6.1520")).toBeNull();
    expect(pointFromId("@53.3412")).toBeNull();
    expect(pointFromId("@95,-6.1")).toBeNull();
    expect(pointFromId("@53.3,-190")).toBeNull();
    expect(pointFromId("@53.3,-6.1,2")).toBeNull();
  });
});

describe("mapSpotHref", () => {
  it("opens the map on a place", () => {
    expect(mapSpotHref("keel")).toBe("/?spot=keel");
    expect(mapSpotHref("a b")).toBe("/?spot=a%20b");
  });
});

describe("siteSections", () => {
  it("leaves out the sections that are switched off, and never the map or /ai", () => {
    const ids = (market: boolean, community: boolean) =>
      siteSections({ market, community }).map((s) => s.id);
    expect(ids(true, true)).toEqual(["map", "market", "community", "ai"]);
    expect(ids(false, false)).toEqual(["map", "ai"]);
    expect(ids(true, false)).toEqual(["map", "market", "ai"]);
    expect(ids(false, true)).toEqual(["map", "community", "ai"]);
    expect(
      siteSections({ market: false, community: false, sessions: true }).map(
        (s) => s.id,
      ),
    ).toEqual(["map", "sessions", "leaderboards", "ai"]);
  });
});

describe("isSwitchedOffPath", () => {
  it("is lost and found's, unless a build has it on", () => {
    const rest = { market: true, community: true };
    for (const path of ["/lost-and-found", "/lost-and-found/abc"]) {
      expect(isSwitchedOffPath(path, rest)).toBe(true);
      expect(isSwitchedOffPath(path, { ...rest, lostFound: true })).toBe(false);
    }
  });

  it("is a switched-off section's path, and nothing else", () => {
    const off = { market: false, community: false };
    const on = { market: true, community: true };
    for (const path of ["/market", "/market/sell", "/community/t/1"]) {
      expect(isSwitchedOffPath(path, off), path).toBe(true);
      expect(isSwitchedOffPath(path, on), path).toBe(false);
    }
    expect(
      isSwitchedOffPath("/market", { market: false, community: true }),
    ).toBe(true);
    expect(
      isSwitchedOffPath("/community", { market: false, community: true }),
    ).toBe(false);
    for (const path of [
      "/",
      "/ai",
      "/spot/brandon",
      "/marketplace",
      "/communityx",
    ])
      expect(isSwitchedOffPath(path, off), path).toBe(false);
  });
});

describe("APP_ROUTES", () => {
  it("is every section with a bundle of its own, then the riders, the spot page, the stars, the information pages, the spot finder, the track, an event, a shared session, the account and how points work", () => {
    expect(APP_ROUTES).toEqual([
      "/market",
      "/community",
      "/lost-and-found",
      "/dashboard",
      "/leaderboards",
      "/contributions",
      "/ai",
      "/riders",
      "/spot",
      "/stars",
      "/privacy",
      "/terms",
      "/support",
      "/spots",
      "/track",
      "/event",
      "/activity",
      "/account",
      "/points",
    ]);
  });
});

describe("the information pages", () => {
  it("are /privacy, /terms and /support, with or without a trailing slash", () => {
    expect(infoPageOf("/privacy")).toBe("privacy");
    expect(infoPageOf("/terms/")).toBe("terms");
    expect(infoPageOf("/support")).toBe("support");
    for (const path of [
      "/",
      "/privacy-policy",
      "/termsx",
      "/ai",
      "/spot/terms",
    ]) {
      expect(isInfoPath(path), path).toBe(false);
      expect(infoPageOf(path), path).toBeNull();
    }
  });
});

describe("isOldFinderPath", () => {
  it("is /spots and under it, the spot finder's old address, and not a spot's page", () => {
    expect(isOldFinderPath("/spots")).toBe(true);
    expect(isOldFinderPath("/spots/")).toBe(true);
    expect(isOldFinderPath("/spot")).toBe(false);
    expect(isOldFinderPath("/spot/keel")).toBe(false);
    expect(isOldFinderPath("/spotsx")).toBe(false);
    expect(isSpotPath("/spots")).toBe(false);
  });
});

describe("cameFromFinder", () => {
  const origin = "https://wingfoil.ie";
  it("is the site's root, with or without the finder's tab", () => {
    expect(cameFromFinder("https://wingfoil.ie/", origin)).toBe(true);
    expect(cameFromFinder("https://wingfoil.ie/?tab=near", origin)).toBe(true);
  });
  it("is not the full chart, another page, another site or no page", () => {
    expect(cameFromFinder("https://wingfoil.ie/?map", origin)).toBe(false);
    expect(cameFromFinder("https://wingfoil.ie/?spot=keel", origin)).toBe(
      false,
    );
    expect(cameFromFinder("https://wingfoil.ie/spot/keel", origin)).toBe(false);
    expect(cameFromFinder("https://example.com/", origin)).toBe(false);
    expect(cameFromFinder("", origin)).toBe(false);
  });
});
