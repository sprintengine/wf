import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  BRANDS,
  brandAsked,
  brandOf,
  brandOfAlias,
  inBrand,
} from "../../site/shared/brand";
import { redirectFor, renderPath } from "./document";
import type { HeadSpot } from "./head";
import worker from "./worker";

const INDEX = readFileSync("index.html", "utf8");
const SPOTS = new Map<string, HeadSpot>([
  [
    "dollymount",
    {
      id: "dollymount",
      name: "Dollymount",
      county: "Dublin",
      lat: 53.37,
      lon: -6.14,
    },
  ],
]);
const page = (path: string, id: "ie" | "uk", ukOpen: boolean) =>
  renderPath(INDEX, path, SPOTS, null, { brand: BRANDS[id], ukOpen })!;

describe("the brand of an address", () => {
  it("is the host's own, whatever a link asks for", () => {
    expect(brandOf(new URL("https://wingfoiler.co.uk/")).id).toBe("uk");
    expect(brandOf(new URL("https://wingfoil.ie/?brand=uk")).id).toBe("ie");
  });

  it("is wingfoil.ie anywhere else, unless another is asked for", () => {
    expect(brandOf(new URL("https://staging.example/")).id).toBe("ie");
    expect(brandOf(new URL("https://staging.example/?brand=uk")).id).toBe("uk");
    expect(brandAsked("?brand=nobody")).toBeNull();
    expect(brandOf(new URL("https://uk.preview.example/")).id).toBe("uk");
  });

  it("sends a brand's other names on to its address", () => {
    expect(brandOfAlias("www.wingfoiler.co.uk")?.id).toBe("uk");
    for (const [from, to] of [
      ["https://www.wingfoiler.co.uk/ai", "https://wingfoiler.co.uk/ai"],
      ["https://wingfoiler.ie/ai", "https://wingfoil.ie/ai"],
    ])
      expect(redirectFor(new URL(from))?.toString()).toBe(to);
    expect(redirectFor(new URL("https://wingfoiler.co.uk/ai"))).toBeNull();
  });

  it("leaves the data host as it is", () => {
    expect(
      inBrand("https://wingfoil.ie/ https://data.wingfoil.ie/", BRANDS.uk),
    ).toBe("https://wingfoiler.co.uk/ https://data.wingfoil.ie/");
  });
});

describe("the spots a page counts, with Britain's among them", () => {
  const both = new Map(SPOTS).set("gb-bantham", {
    id: "gb-bantham",
    name: "Bantham",
    county: "Devon",
    lat: 50.28,
    lon: -3.88,
  });
  const html = (path: string, id: "ie" | "uk") =>
    renderPath(INDEX, path, both, null, { brand: BRANDS[id], ukOpen: true })!
      .html;

  it("are Ireland's in wingfoil.ie's title, and all of them in the list", () => {
    expect(html("/", "ie")).toContain(
      "<title>Wing foil forecast Ireland: 1 spots rated hourly | wingfoil.ie</title>",
    );
    expect(html("/spot", "ie")).toContain(
      "<title>Wing foil spots in Ireland and the UK: 2 places by county | wingfoil.ie</title>",
    );
  });

  it("are all of them on wingfoiler.co.uk", () => {
    expect(html("/", "uk")).toContain("UK and Ireland: 2 spots rated hourly");
    expect(html("/spot", "uk")).toContain("in the UK and Ireland: 2 places");
  });
});

describe("a page under each name", () => {
  it("leaves wingfoil.ie's as it was until the UK's is open", () => {
    const now = renderPath(INDEX, "/", SPOTS)!;
    expect(page("/", "ie", false).html).toBe(now.html);
    expect(now.html).not.toContain("wingfoiler");
    expect(now.noindex).toBe(false);
  });

  it("names wingfoiler.co.uk throughout its own", () => {
    for (const path of ["/", "/spot/dollymount", "/ai", "/terms"]) {
      const { html } = page(path, "uk", false);
      expect(html, path).not.toMatch(/(?<!data\.)wingfoil\.ie/);
      expect(html, path).toContain('<html lang="en-GB"');
      expect(html, path).toMatch(/<title>[^<]*wingfoiler\.co\.uk<\/title>/);
      expect(html, path).toContain("https://wingfoiler.co.uk/og-uk.png");
      expect(html, path).toContain('href="/uk/favicon.ico"');
      expect(html, path).toContain('href="/uk/icon-192.png"');
      expect(html, path).toContain('href="/uk/apple-touch-icon.png"');
    }
  });

  it("keeps the UK's out of search until it is open", () => {
    expect(page("/", "uk", false).noindex).toBe(true);
    expect(page("/", "uk", true).noindex).toBe(false);
  });

  it("names its twin once both are open, and itself as canonical", () => {
    for (const id of ["ie", "uk"] as const) {
      const { html } = page("/spot/dollymount", id, true);
      expect(html).toMatch(
        new RegExp(
          `rel="canonical"\\s+href="${BRANDS[id].origin}/spot/dollymount"`,
        ),
      );
      expect(
        [...html.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [
          m[1],
          m[2],
        ]),
      ).toEqual([
        ["en-IE", "https://wingfoil.ie/spot/dollymount"],
        ["en-GB", "https://wingfoiler.co.uk/spot/dollymount"],
        ["x-default", "https://wingfoil.ie/spot/dollymount"],
      ]);
    }
  });
});

describe("the files a crawler reads", () => {
  const ask = (url: string) =>
    worker.fetch(new Request(url), {
      ASSETS: {
        fetch: vi.fn(
          async () => new Response("Sitemap: https://wingfoil.ie/sitemap.xml"),
        ) as unknown as typeof fetch,
      },
    } as never);

  it("are in the name of the host asked", async () => {
    const uk = await ask("https://wingfoiler.co.uk/robots.txt");
    expect(await uk.text()).toBe(
      "Sitemap: https://wingfoiler.co.uk/sitemap.xml",
    );
    const ie = await ask("https://wingfoil.ie/robots.txt");
    expect(await ie.text()).toBe("Sitemap: https://wingfoil.ie/sitemap.xml");
  });
});
