/**
 * index.html as one address answers it: the head for that address
 * (head.ts) and, in `#crawl`, the text and links a crawler can read without
 * running the app (crawl.ts). The preview server (vite.config.ts) and the
 * Pages worker (worker.ts) both go through here, so the two cannot disagree.
 *
 * `/spots` was the spot finder's address until 26 October 2026 and is the
 * map now (src/lastView.ts). `www` is the same site as the apex; Pages'
 * `_redirects` cannot say so, because it matches paths and not hostnames, so
 * the worker redirects the pages it serves; the same goes for every other
 * name a brand has (site/shared/brand.ts `aliases`). A zone redirect still has to
 * cover every other path (assets, the sitemap, this file's image).
 */

import {
  BRANDS,
  HOME_BRAND,
  brandOfAlias,
  inBrand,
  type Brand,
} from "../../site/shared/brand.js";
import { crawlHtml, escapeHtml, jsonLd } from "./crawl.js";
import {
  MISSING_PAGE,
  MISSING_SPOT,
  isMissingSpot,
  isPagePath,
  isSharedPath,
  isStubPath,
  pageHead,
  stubHead,
  withHead,
  type HeadSpot,
  type PageHead,
} from "./head.js";

export interface RenderedPage {
  status: number;
  noindex: boolean;
  html: string;
}

/** Which of the site's names a page is for, and whether the UK's is open. */
export interface BrandedFor {
  brand: Brand;
  /**
   * wingfoiler.co.uk is open to the public. Until it is, its pages are kept out
   * of search, and wingfoil.ie's do not name them.
   */
  ukOpen: boolean;
}

const HOME: BrandedFor = { brand: HOME_BRAND, ukOpen: false };

/**
 * The same page under each of the site's names, as search reads it: the two are
 * one language for two countries, so each page names its twin and itself
 * (hreflang), and each keeps its own address as its canonical. Anyone elsewhere
 * is sent to wingfoil.ie.
 */
const alternates = (canonical: string) => {
  const path = canonical.slice(HOME_BRAND.origin.length);
  const link = (lang: string, origin: string) =>
    `<link rel="alternate" hreflang="${lang}" href="${escapeHtml(origin + path)}" />`;
  return [
    ...Object.values(BRANDS).map((b) => link(b.lang, b.origin)),
    link("x-default", HOME_BRAND.origin),
  ].join("\n    ");
};

/** `html`, written for wingfoil.ie, as `brand`'s own page. */
function branded(html: string, brand: Brand): string {
  return inBrand(html, brand)
    .replace(/<html lang="[^"]*"/, `<html lang="${brand.lang}"`)
    .replace(
      /(<meta\s+property="og:locale"\s+content=")[^"]*(")/,
      (_, a: string, b: string) => a + brand.lang.replace("-", "_") + b,
    )
    .replace(
      /(<meta\s+property="og:image:alt"\s+content="[^"]* for )Ireland(")/,
      (_, a: string, b: string) => a + brand.place + b,
    );
}

/**
 * Where a request should be sent instead, or null to answer it here.
 * `www` and `/spots` fold in one hop: `www.wingfoil.ie/spots?tab=near`
 * becomes `https://wingfoil.ie/?tab=near`. The MCP endpoint is left on
 * whichever host it was called, so a POST is not turned into a GET.
 */
export function redirectFor(url: URL): URL | null {
  if (url.pathname === "/api/mcp" || url.pathname === "/api/mcp/") return null;
  const dest = new URL(url.href);
  let changed = false;
  const brand = brandOfAlias(dest.hostname);
  if (brand) {
    dest.hostname = brand.host;
    changed = true;
  }
  if (/^\/spots(\/|$)/.test(dest.pathname)) {
    dest.pathname = "/";
    changed = true;
  }
  return changed ? dest : null;
}

/**
 * The page for `pathname`, or null where the static file stands (the path
 * is not one of these, or a spot page whose places could not be read). `share`
 * is what a chat is told of it (share/api/share.ts), over the page's own head.
 */
export function renderPath(
  template: string,
  pathname: string,
  spots: ReadonlyMap<string, HeadSpot>,
  share: Partial<PageHead> | null = null,
  { brand, ukOpen }: BrandedFor = HOME,
): RenderedPage | null {
  const page = renderHome(template, pathname, spots, share, brand);
  if (!page) return null;
  const noindex = page.noindex || (brand.id === "uk" && !ukOpen);
  let html = branded(page.html, brand);
  if (ukOpen && !noindex)
    // After the brand is written in: these name both addresses.
    html = html.replace(
      /<link\s+rel="canonical"\s+href="([^"]*)"\s*\/?>/,
      (tag, href: string) =>
        `${tag}\n    ${alternates(HOME_BRAND.origin + href.slice(brand.origin.length))}`,
    );
  return { ...page, noindex, html };
}

/** `renderPath` with `brand`'s words for where it is, at wingfoil.ie's address. */
function renderHome(
  template: string,
  pathname: string,
  spots: ReadonlyMap<string, HeadSpot>,
  share: Partial<PageHead> | null,
  brand: Brand,
): RenderedPage | null {
  if (isSharedPath(pathname)) {
    const head = { ...stubHead(spots, brand), ...share };
    return {
      status: 200,
      noindex: true,
      html: applyDocument(
        template,
        head,
        share
          ? `<h1>${escapeHtml(head.title)}</h1><p>${escapeHtml(head.description)}</p>`
          : `<p><a href="/">Wing foil forecast for ${brand.place}</a></p>`,
        "",
      ),
    };
  }
  if (isStubPath(pathname)) {
    const head = stubHead(spots, brand);
    return {
      status: 200,
      noindex: true,
      html: applyDocument(
        template,
        head,
        `<p><a href="/">Wing foil forecast for ${brand.place}</a></p>`,
        "",
      ),
    };
  }
  if (!isPagePath(pathname)) return null;
  const missing = isMissingSpot(pathname, spots);
  const own = missing ? MISSING_SPOT : pageHead(pathname, spots, brand);
  if (!own) return null;
  // Search keeps one page for a spot: a day of it is not another.
  const head = missing ? own : { ...own, ...share, canonical: own.url };
  return {
    status: missing ? 404 : 200,
    noindex: Boolean(head.noindex),
    html: applyDocument(
      template,
      head,
      crawlHtml(pathname, spots, brand),
      missing ? "" : jsonLd(pathname, spots, own.description),
    ),
  };
}

/** The site's 404.html: the app, titled as a missing page and kept out of search. */
export function renderMissing(template: string): string {
  return applyDocument(
    template,
    MISSING_PAGE,
    `<nav aria-label="Breadcrumb"><ol><li><a href="/">Wing foil forecast</a></li><li>Page not found</li></ol></nav><h1>Page not found</h1><p>This address is not a page on wingfoil.ie. <a href="/">The forecast</a>, or <a href="/spot">all spots by county</a>.</p>`,
    "",
  );
}

/**
 * `template` with this page's head, its JSON-LD and its crawlable body.
 * The markers live in index.html; a template that has not got one yet gains
 * it, so a short fixture in a test still renders.
 */
export function applyDocument(
  template: string,
  head: PageHead,
  crawl: string,
  ld: string,
): string {
  let out = withHead(template, head);
  const ldTag = `<script type="application/ld+json" id="ld-json">${ld}</script>`;
  if (/id="ld-json"/.test(out)) {
    out = out.replace(
      /\s*<script type="application\/ld\+json" id="ld-json">[\s\S]*?<\/script>/,
      ld ? `\n    ${ldTag}` : "",
    );
  } else if (ld && out.includes("</head>")) {
    out = out.replace("</head>", `${ldTag}\n  </head>`);
  }
  const crawlTag = `<div id="crawl">${crawl}</div>`;
  if (/id="crawl"/.test(out)) {
    out = out.replace(/<div id="crawl">[\s\S]*?<\/div>/, () => crawlTag);
  } else if (out.includes('<div id="root"></div>')) {
    out = out.replace(
      '<div id="root"></div>',
      `<div id="root"></div>\n    ${crawlTag}\n    <script>document.getElementById("crawl")?.remove()</script>`,
    );
  } else if (out.includes("</body>")) {
    out = out.replace(
      "</body>",
      `${crawlTag}<script>document.getElementById("crawl")?.remove()</script>\n</body>`,
    );
  }
  if (head.noindex && !/name="robots"/.test(out) && out.includes("</head>")) {
    out = out.replace(
      "</head>",
      `<meta name="robots" content="noindex" />\n  </head>`,
    );
  }
  return out;
}
