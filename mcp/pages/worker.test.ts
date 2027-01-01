import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { isMissingSpot, pageHead, withHead } from "./head";
import { forecastBase } from "./worker";

const INDEX = `<html><head>
  <meta name="wingfoil:forecast-base" content="https://data.example/" />
  </head><body></body></html>`;

const SPOTS = [
  {
    id: "dollymount",
    name: "Dollymount",
    county: "Dublin",
    lat: 53.37,
    lon: -6.14,
  },
];

/** The static files, as Pages' ASSETS binding answers them. */
function assets(files: Record<string, unknown>) {
  const asked: string[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    asked.push(pathname);
    if (pathname === "/") return new Response(INDEX);
    if (pathname.slice(1) in files)
      return Response.json(files[pathname.slice(1)]);
    return new Response("Not found", { status: 404 });
  });
  return {
    env: { ASSETS: { fetch: fetch as typeof globalThis.fetch } },
    asked,
  };
}

const rpc = (method: string, params: unknown = {}, path = "/api/mcp") =>
  new Request(`https://wingfoil.test${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });

/** The worker keeps one app per isolate; each test gets a fresh isolate. */
let worker: typeof import("./worker").default;
beforeEach(async () => {
  vi.resetModules();
  worker = (await import("./worker")).default;
});
afterEach(() => vi.unstubAllGlobals());

describe("forecastBase", () => {
  it("reads the base configure-site wrote", () => {
    expect(forecastBase(INDEX, "https://wingfoil.ie")).toBe(
      "https://data.example/",
    );
  });

  it("falls back to the site's own origin", () => {
    expect(forecastBase("<html></html>", "https://wingfoil.ie")).toBe(
      "https://wingfoil.ie/",
    );
  });
});

describe("the Pages worker", () => {
  it("hands every other path to the static files", async () => {
    const { env, asked } = assets({});
    const res = await worker.fetch(
      new Request("https://wingfoil.test/weather/forecast.json"),
      env,
    );
    expect(res.status).toBe(404);
    expect(asked).toEqual(["/weather/forecast.json"]);
  });

  it("answers an MCP client's initialize", async () => {
    const { env } = assets({});
    const res = await worker.fetch(
      rpc("initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test", version: "1" },
      }),
      env,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      result: { serverInfo: { name: string } };
    };
    expect(body.result.serverInfo.name).toBe("wingfoil-ie");
  });

  it("explains itself to a GET, also with a trailing slash", async () => {
    const { env } = assets({});
    for (const path of ["/api/mcp", "/api/mcp/"]) {
      const res = await worker.fetch(
        new Request(`https://wingfoil.test${path}`),
        env,
      );
      expect(res.status).toBe(405);
      expect(await res.text()).toContain("wingfoil.ie MCP endpoint");
    }
  });

  it("reads the Met Office's warnings as they are asked for", async () => {
    const { env, asked } = assets({});
    const read = vi.fn(
      async () =>
        new Response(
          `<rss version="2.0"><channel><title>Met Office warnings for UK</title><pubDate>Thu, 31 Dec 2026 12:01:01 GMT</pubDate></channel></rss>`,
        ),
    );
    vi.stubGlobal("fetch", read);
    const ask = () =>
      worker.fetch(new Request("https://wingfoil.test/api/uk-warnings"), env);
    const res = await ask();
    expect(await res.json()).toMatchObject({
      kind: "warnings",
      issuer: "met-office",
      warnings: [],
    });
    expect(res.headers.get("cache-control")).toBe("public, max-age=60");
    // A feed it cannot read is an error, never "no warnings".
    read.mockResolvedValueOnce(new Response("<html></html>"));
    expect((await ask()).status).toBe(502);
    expect(asked).toEqual([]);
  });

  it("reads the spots from the site and the forecast from the base", async () => {
    const data = vi.fn(async () => new Response("Not found", { status: 404 }));
    vi.stubGlobal("fetch", data);
    const { env, asked } = assets({ "riding-locations.json": SPOTS });
    const res = await worker.fetch(
      rpc("tools/call", { name: "list_spots", arguments: {} }),
      env,
    );
    const body = (await res.json()) as {
      result: { content: { text: string }[] };
    };
    expect(body.result.content[0].text).toContain("Dollymount");
    expect(asked).toContain("/riding-locations.json");
    // Of the forecast base, list_spots reads only Met Éireann's warnings.
    expect(data.mock.calls.map((call) => String(call[0]))).toEqual([
      "https://data.example/marine/warnings.json",
    ]);
    data.mockClear();

    await worker.fetch(
      rpc("tools/call", { name: "forecast_sources", arguments: {} }),
      env,
    );
    const read = data.mock.calls.map((call) => String(call[0]));
    expect(read.length).toBeGreaterThan(0);
    expect(read.every((url) => url.startsWith("https://data.example/"))).toBe(
      true,
    );
  });
});

describe("the watch forecast", () => {
  it("is answered here, from the site's spots and the forecast base", async () => {
    const data = vi.fn(async () => new Response("Not found", { status: 404 }));
    vi.stubGlobal("fetch", data);
    const { env, asked } = assets({ "riding-locations.json": SPOTS });
    const get = (path: string) =>
      worker.fetch(new Request(`https://wingfoil.test/api/watch${path}`), env);
    expect((await get("/spots/nowhere")).status).toBe(404);
    // The place is known, but the base has no forecast for it.
    expect((await get("/spots/dollymount")).status).toBe(503);
    expect(asked).toContain("/riding-locations.json");
    expect(data).toHaveBeenCalled();
  });
});

describe("the pages with heads of their own", () => {
  /** The real index.html and riding places, as Pages would serve them. */
  const html = readFileSync(
    new URL("../../index.html", import.meta.url),
    "utf8",
  );
  const places = readFileSync(
    new URL("../../public/riding-locations.json", import.meta.url),
    "utf8",
  );
  const site = () => {
    const asked: string[] = [];
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const { pathname } = new URL(
        input instanceof Request ? input.url : input,
      );
      asked.push(pathname);
      if (pathname === "/riding-locations.json") return new Response(places);
      return pathname === "/"
        ? new Response(html, {
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Content-Length": String(html.length),
            },
          })
        : new Response("Not found", { status: 404 });
    });
    return {
      env: { ASSETS: { fetch: fetch as typeof globalThis.fetch } },
      asked,
    };
  };
  const get = (path: string, method = "GET") =>
    new Request(`https://wingfoil.test${path}`, { method });

  it("names a spot's page for the spot, in every tag the map's head has", async () => {
    const { env } = site();
    const res = await worker.fetch(get("/spot/kilcrea"), env);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/text\/html/);
    expect(res.headers.get("content-length")).toBeNull();
    const page = await res.text();
    const title =
      "Kilcrea — Malahide Estuary wing foil forecast, Co. Dublin: wind, tide &amp; stars | wingfoil.ie";
    expect(page).toContain(`<title>${title}</title>`);
    /** A tag's content, however index.html has the tag laid out. */
    const tag = (attr: string, key: string) =>
      new RegExp(`<meta\\s+${attr}="${key}"\\s+content="([^"]*)"`).exec(
        page,
      )?.[1];
    expect(tag("property", "og:title")).toBe(title);
    expect(tag("name", "twitter:title")).toBe(title);
    expect(page).toMatch(
      /<meta\s+name="description"\s+content="Hourly wing foil forecast for Kilcrea — Malahide Estuary, Co\. Dublin: wind, gusts, tide/,
    );
    expect(page).toContain(
      '<link rel="canonical" href="https://wingfoil.ie/spot/kilcrea" />',
    );
    expect(tag("property", "og:url")).toBe("https://wingfoil.ie/spot/kilcrea");
    expect(tag("property", "og:image")).toBe(
      "https://wingfoil.test/share/spot/kilcrea.png",
    );
    expect(tag("name", "twitter:card")).toBe("summary_large_image");
    expect(tag("name", "twitter:image")).toBe(
      "https://wingfoil.test/share/spot/kilcrea.png",
    );
    // Nothing of the map's own head is left to say otherwise.
    expect(page).not.toContain("spots rated hourly");
    const ld =
      /<script type="application\/ld\+json" id="ld-json">([\s\S]*?)<\/script>/.exec(
        page,
      )?.[1];
    const data = JSON.parse(ld ?? "") as {
      "@graph": { "@type": string; geo?: { latitude: number } }[];
    };
    const place = data["@graph"].find((node) => node["@type"] === "Place");
    expect(place?.geo?.latitude).toBeCloseTo(53.469, 3);
    expect(
      data["@graph"].some((node) => node["@type"] === "BreadcrumbList"),
    ).toBe(true);
    // The app is still the page. In front of it, text and links a crawler
    // reads before the script takes that block out.
    expect(page).toContain('<div id="root"></div>');
    expect(page).toContain(
      "<h1>Kilcrea — Malahide Estuary wing foil forecast</h1>",
    );
    expect(page).toContain('href="/spot/portmarnock"');
    expect(page).not.toContain('href="/spot/brandon"');
    expect(page).toContain('document.getElementById("crawl")?.remove()');
  });

  it("names the privacy policy, the terms and support, each at its own address", async () => {
    const { env } = site();
    for (const [path, title, url] of [
      ["/privacy", "Privacy | wingfoil.ie", "https://wingfoil.ie/privacy"],
      ["/terms/", "Terms of use | wingfoil.ie", "https://wingfoil.ie/terms"],
      [
        "/support",
        "Help and support | wingfoil.ie",
        "https://wingfoil.ie/support",
      ],
    ]) {
      const res = await worker.fetch(get(path), env);
      expect(res.status, path).toBe(200);
      expect(res.headers.get("x-robots-tag"), path).toBeNull();
      const page = await res.text();
      expect(page, path).toContain(`<title>${title}</title>`);
      expect(page, path).toContain(`<link rel="canonical" href="${url}" />`);
    }
    expect(pageHead("/privacy/extra", new Map())).toBeNull();
    expect(pageHead("/privacy-policy", new Map())).toBeNull();
  });

  it("names /stars and /ai, and answers a HEAD without a body", async () => {
    const { env } = site();
    expect(await (await worker.fetch(get("/stars"), env)).text()).toContain(
      "<title>Our model, explained: wing foil ratings for Ireland | wingfoil.ie</title>",
    );
    expect(await (await worker.fetch(get("/ai/"), env)).text()).toContain(
      '<link rel="canonical" href="https://wingfoil.ie/ai" />',
    );
    const head = await worker.fetch(get("/spot/brandon", "HEAD"), env);
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
  });

  it("keeps a shared day in search as its spot, and an event or a lost thing out of it", async () => {
    const { env } = site();
    const day = await worker.fetch(get("/spot/kilcrea?day=2020-01-01"), env);
    expect(await day.text()).toContain(
      '<link rel="canonical" href="https://wingfoil.ie/spot/kilcrea" />',
    );
    // With no API to ask, each is still the app.
    for (const path of [
      "/event/0123456789abcdef",
      "/activity/0123456789abcdef",
      "/award/0123456789abcdef",
      "/lost-and-found/0123456789abcdef",
    ]) {
      const res = await worker.fetch(get(path), env);
      expect(res.status, path).toBe(200);
      expect(res.headers.get("x-robots-tag")).toBe("noindex");
      expect(await res.text()).toContain('<div id="root"></div>');
    }
  });

  it("draws a spot's picture", async () => {
    const { env } = site();
    const res = await worker.fetch(get("/share/spot/kilcrea.png"), env);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    const none = await worker.fetch(get("/share/spot/nowhere.png"), env);
    expect(none.status).toBe(404);
  });

  it("answers a point on the water 200, under its own name, out of search", async () => {
    const { env } = site();
    for (const path of [
      "/spot/@53.3412,-6.1520",
      "/spot/%4053.3412%2C-6.1520",
    ]) {
      const res = await worker.fetch(get(path), env);
      expect(res.status, path).toBe(200);
      expect(res.headers.get("x-robots-tag")).toBe("noindex");
      const page = await res.text();
      expect(page).toContain(
        "<title>53.34° N, 6.15° W wing foil forecast: wind and waves | wingfoil.ie</title>",
      );
      expect(page).toContain(
        '<link rel="canonical" href="https://wingfoil.ie/spot/@53.3412,-6.1520" />',
      );
    }
    // A riding place's page stays in search.
    const spot = await worker.fetch(get("/spot/brandon"), env);
    expect(spot.headers.get("x-robots-tag")).toBeNull();
  });

  it("answers a spot no place has 404, with the app to say so", async () => {
    const { env } = site();
    for (const path of [
      "/spot/nonexistent-spot",
      "/spot/brandon-bay",
      "/spot/nowhere/",
      "/spot/%E0%A4%A",
    ]) {
      const res = await worker.fetch(get(path), env);
      expect(res.status, path).toBe(404);
      expect(res.headers.get("x-robots-tag")).toBe("noindex");
      expect(res.headers.get("content-type")).toMatch(/text\/html/);
      const page = await res.text();
      expect(page).toContain("<title>Spot not found | wingfoil.ie</title>");
      // The app itself, which says what was not found and what was meant,
      // and a line a crawler can read without it.
      expect(page).toContain('<div id="root"></div>');
      expect(page).toContain("<h1>Spot not found</h1>");
      expect(page).toContain('href="/spot"');
    }
    const head = await worker.fetch(get("/spot/nowhere", "HEAD"), env);
    expect(head.status).toBe(404);
    expect(await head.text()).toBe("");
    // A place that is there, and the list of them all, are pages.
    expect((await worker.fetch(get("/spot/brandon"), env)).status).toBe(200);
    expect((await worker.fetch(get("/spot/brandon/"), env)).status).toBe(200);
  });

  it("names the map and the list of places, and leaves a file to the static site", async () => {
    const { env, asked } = site();
    const count = JSON.parse(places).length;
    const home = await (await worker.fetch(get("/"), env)).text();
    expect(home).toContain(
      `<title>Wing foil forecast Ireland: ${count} spots rated hourly | wingfoil.ie</title>`,
    );
    expect(home).toContain(
      '<link rel="canonical" href="https://wingfoil.ie/" />',
    );
    expect(home).toContain("<h1>Wing foil forecast Ireland</h1>");
    expect(home).toContain('href="/spot/dollymount"');
    expect(home).toContain('"@type":"WebSite"');
    const index = await (await worker.fetch(get("/spot"), env)).text();
    expect(index).toContain(
      `<title>Wing foil spots in Ireland: ${count} places by county | wingfoil.ie</title>`,
    );
    expect(index).toContain(
      '<link rel="canonical" href="https://wingfoil.ie/spot" />',
    );
    expect(index).toContain("<h1>Wing foil spots in Ireland</h1>");
    expect(index).toContain("<h2>Dublin</h2>");
    expect((await worker.fetch(get("/spot/"), env)).status).toBe(200);
    const file = await worker.fetch(get("/spots.json"), env);
    expect(file.status).toBe(404);
    expect(asked).toContain("/spots.json");
  });

  it("sends /spots to the map, and www to the apex, in one hop", async () => {
    const { env } = site();
    const spots = await worker.fetch(get("/spots?tab=near"), env);
    expect(spots.status).toBe(301);
    expect(spots.headers.get("location")).toBe(
      "https://wingfoil.test/?tab=near",
    );
    const www = await worker.fetch(
      new Request("https://www.wingfoil.ie/spot/dollymount"),
      env,
    );
    expect(www.status).toBe(301);
    expect(www.headers.get("location")).toBe(
      "https://wingfoil.ie/spot/dollymount",
    );
    const both = await worker.fetch(
      new Request("https://www.wingfoil.ie/spots?tab=near"),
      env,
    );
    expect(both.headers.get("location")).toBe("https://wingfoil.ie/?tab=near");
  });

  it("keeps the marketplace and the community out of search", async () => {
    const { env } = site();
    for (const path of ["/market", "/market/sell", "/community/"]) {
      const res = await worker.fetch(get(path), env);
      expect(res.status, path).toBe(200);
      expect(res.headers.get("x-robots-tag"), path).toBe("noindex");
      const page = await res.text();
      expect(page, path).toContain('<meta name="robots" content="noindex" />');
      expect(page, path).toContain('<div id="root"></div>');
      expect(page, path).toContain(
        '<link rel="canonical" href="https://wingfoil.ie/" />',
      );
    }
  });
});

describe("a spot page whose places cannot be read", () => {
  it("is the map's own page, and the next request reads them again", async () => {
    const asked: string[] = [];
    let up = false;
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const { pathname } = new URL(
        input instanceof Request ? input.url : input,
      );
      asked.push(pathname);
      if (pathname === "/riding-locations.json")
        return up
          ? Response.json([
              { id: "kilcrea", name: "Kilcrea", county: "Dublin" },
            ])
          : new Response("Unavailable", { status: 503 });
      return new Response(INDEX.replace("<head>", "<head><title>Map</title>"));
    });
    const env = { ASSETS: { fetch: fetch as typeof globalThis.fetch } };
    const page = () =>
      worker.fetch(new Request("https://wingfoil.test/spot/kilcrea"), env);
    expect(await (await page()).text()).toContain("<title>Map</title>");
    // Nor is a spot not found while the places cannot be read.
    const unknown = await worker.fetch(
      new Request("https://wingfoil.test/spot/nowhere"),
      env,
    );
    expect(unknown.status).toBe(200);
    up = true;
    expect(await (await page()).text()).toContain("<title>Kilcrea wing foil");
    expect(asked.filter((p) => p === "/riding-locations.json")).toHaveLength(3);
  });
});

describe("withHead", () => {
  it("escapes what it writes into an attribute", () => {
    const out = withHead(
      '<title>x</title><meta name="description" content="x" />',
      { title: 'A "B" <C>', description: "D & E", url: "https://wingfoil.ie/" },
    );
    expect(out).toBe(
      '<title>A &quot;B&quot; &lt;C&gt;</title><meta name="description" content="D &amp; E" />',
    );
  });

  it("is the map's own head for every path it does not name", () => {
    const spots = new Map([
      ["brandon", { id: "brandon", name: "Brandon Bay" }],
    ]);
    expect(pageHead("/", spots)?.title).toContain("Wing foil forecast Ireland");
    expect(pageHead("/spot", spots)?.url).toBe("https://wingfoil.ie/spot");
    expect(pageHead("/spot/brandon/extra", spots)).toBeNull();
    expect(pageHead("/market", spots)).toBeNull();
    expect(pageHead("/spot/brandon", spots)?.description).not.toContain("Co.");
  });

  it("finds a spot page no place has, and only that", () => {
    const spots = new Map([
      ["brandon", { id: "brandon", name: "Brandon Bay" }],
    ]);
    expect(isMissingSpot("/spot/brandon-bay", spots)).toBe(true);
    expect(isMissingSpot("/spot/%E0%A4%A", spots)).toBe(true);
    expect(isMissingSpot("/spot/brandon", spots)).toBe(false);
    expect(isMissingSpot("/spot/brandon/", spots)).toBe(false);
    expect(isMissingSpot("/spot", spots)).toBe(false);
    expect(isMissingSpot("/spot/", spots)).toBe(false);
    expect(isMissingSpot("/nope", spots)).toBe(false);
    // A point on the water is a page, not a missing place; off the globe, it is.
    expect(isMissingSpot("/spot/@53.3412,-6.1520", spots)).toBe(false);
    expect(isMissingSpot("/spot/@95,-6.1", spots)).toBe(true);
    // Places that could not be read leave every spot a page.
    expect(isMissingSpot("/spot/brandon-bay", new Map())).toBe(false);
  });
});
