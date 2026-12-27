import { mkdirSync, writeFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";
import { OPENFREEMAP } from "../../force5/src/chartStyle";
import { THEME_KEY } from "../../shared/web/theme";
import { SAMPLE_CLOCK } from "../columns";
import { DEV_USER_KEY, pinMemberSince } from "../market/fixtures";
import { withWaves } from "../waveFixtures";
import { seaAndSky, seaNow } from "./nature";
import { OUT, type World } from "./world";

/**
 * The camera of `npm run screens`: a window at a size and in a theme, held
 * still, and a shutter that writes the picture with what can be measured on
 * it. What is photographed is catalogue.ts; what was missed is worked out by
 * scripts/screens.mjs from what this writes.
 */

export const SIZES = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
} as const;
export type Size = keyof typeof SIZES;
export type Theme = "dark" | "light";

/** Half past one, Irish time, on the sample's day: the hours ahead are lit. */
export const AFTERNOON = new Date(SAMPLE_CLOCK.getTime() - 7.5 * 3600000);

/**
 * Ten the next morning, for a spot's page: the hour now is lit, and the
 * sample's tide and waves have begun.
 */
export const MORNING = new Date(SAMPLE_CLOCK.getTime() + 12 * 3600000);

export type ClockAt = "forecast" | "spot" | "market" | "wall";

/** One control a page showed: what the report checks was tried. */
interface Seen {
  role: "slider" | "tab" | "dialog";
  name: string;
  /** A tab that is chosen. */
  on?: boolean;
}

export interface Frame {
  screen: string;
  section: string;
  title: string;
  state: string;
  size: Size;
  theme: Theme;
  file: string;
  path: string;
  basemap: boolean;
  /** What was still loading when the wait ran out, if anything was. */
  unsettled: string[];
  seen: Seen[];
  measured: Measured;
  axe: {
    id: string;
    impact: string;
    help: string;
    nodes: number;
    /** The first of them, as a selector. */
    first: string;
  }[];
}

export interface Measured {
  /** How far the page scrolls sideways, in pixels: 0 where it does not. */
  overflow: number;
  smallestText: number;
  /** The font sizes on the page, and how many pieces of text are in each. */
  sizes: Record<string, number>;
  /** Buttons, links and fields under 24px either way, WCAG 2.2's floor. */
  tinyTargets: string[];
  /** Those under the 44px the brand asks for on a finger. */
  smallTargets: number;
  targets: number;
}

export interface Rig {
  page: Page;
  size: Size;
  theme: Theme;
  phone: boolean;
  world: World;
  /**
   * Take the picture. `full` is the whole page, not only the window;
   * `check: false` skips the accessibility check, for a state that differs
   * from the last one by a value.
   */
  snap(
    state: string,
    options?: { full?: boolean; check?: boolean },
  ): Promise<void>;
  /**
   * Move a slider to its start, middle and end, and take each; or only move
   * it, for one of several that look alike.
   */
  sweep(
    slider: Locator,
    name: string,
    options?: { snap?: boolean },
  ): Promise<void>;
}

/** The shipped basemap's host, answered empty: the maps draw with no coast. */
async function emptyBasemap(context: BrowserContext) {
  await context.route(`${OPENFREEMAP}/**`, (route) =>
    new URL(route.request().url()).pathname === "/planet"
      ? route.fulfill({
          json: {
            tilejson: "3.0.0",
            tiles: [`${OPENFREEMAP}/planet/none/{z}/{x}/{y}.pbf`],
            minzoom: 0,
            maxzoom: 14,
            vector_layers: [],
          },
        })
      : route.fulfill({
          status: 200,
          contentType: "application/x-protobuf",
          body: Buffer.alloc(0),
        }),
  );
}

/** What the page says is still on its way, by what draws it. */
const PENDING = {
  "a busy region": "[aria-busy='true']",
  "the map": ".map-loading",
  // Beside the list only the places on it are rated.
  "a light's stars":
    ".spot-marker.lt-pilled.pending, .map-canvas:not(.is-plain) .spot-marker.pending",
  "the camera": ".map-lights.is-moving",
};

/** Wait for the page to finish, and answer with what never did. */
async function settle(page: Page): Promise<string[]> {
  const look = () =>
    page.evaluate(
      (pending) =>
        Object.entries(pending)
          .filter(([, selector]) =>
            [...document.querySelectorAll(selector)].some((el) =>
              el.checkVisibility(),
            ),
          )
          .map(([name]) => name),
      PENDING,
    );
  let left = await look();
  let quiet = 0;
  // Twice running, so that a gap between two loads is not taken for the end.
  for (let i = 0; i < 60 && quiet < 2; i++) {
    quiet = left.length ? 0 : quiet + 1;
    await page.waitForTimeout(250);
    left = await look();
  }
  await page.evaluate(async () => {
    await document.fonts.ready;
    // A whole-page picture never scrolls, so a lazy image is asked for here.
    for (const image of document.querySelectorAll("img"))
      image.loading = "eager";
    await Promise.race([
      Promise.all([...document.images].map((i) => i.decode().catch(() => {}))),
      new Promise((done) => setTimeout(done, 8000)),
    ]);
  });
  return left;
}

/** The sliders, tabs and dialogs in sight, by the names a screen reader hears. */
const census = (page: Page): Promise<Seen[]> =>
  page.evaluate(() => {
    const name = (el: Element) =>
      (
        el.getAttribute("aria-label") ??
        el
          .getAttribute("aria-labelledby")
          ?.split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent ?? "")
          .join(" ") ??
        (el as HTMLInputElement).labels?.[0]?.textContent ??
        el.textContent ??
        ""
      )
        .replace(/\s+/g, " ")
        .trim();
    const all = (selector: string) =>
      [...document.querySelectorAll(selector)].filter((el) =>
        el.checkVisibility(),
      );
    return [
      ...all("input[type=range], [role=slider]").map((el) => ({
        role: "slider" as const,
        name: name(el),
      })),
      ...all("[role=tab]").map((el) => ({
        role: "tab" as const,
        // Without its count, which comes and goes: "Saved" and "Saved 1".
        name: name(el).replace(/\s*\d+$/, ""),
        on: el.getAttribute("aria-selected") === "true",
      })),
      ...all("dialog[open], [role=dialog]").map((el) => ({
        role: "dialog" as const,
        name: name(el),
      })),
    ];
  });

const measure = (page: Page): Promise<Measured> =>
  page.evaluate(() => {
    const sizes: Record<string, number> = {};
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    while (walker.nextNode()) {
      const el = walker.currentNode.parentElement;
      if (!el || !walker.currentNode.textContent?.trim()) continue;
      const box = el.getBoundingClientRect();
      // Words kept for a screen reader are a pixel square.
      if (box.width < 2 || box.height < 2 || !el.checkVisibility()) continue;
      const px = String(
        Math.round(parseFloat(getComputedStyle(el).fontSize) * 10) / 10,
      );
      sizes[px] = (sizes[px] ?? 0) + 1;
    }
    const targets = [
      ...document.querySelectorAll<HTMLElement>(
        "button, a[href], input:not([type=hidden]), select, textarea, [role=slider], [role=switch]",
      ),
    ].filter((el) => {
      const box = el.getBoundingClientRect();
      return el.checkVisibility() && box.width > 1 && box.height > 1;
    });
    const under = (px: number) =>
      targets.filter((el) => {
        const box = el.getBoundingClientRect();
        // A link in a line of text is as tall as the line, as WCAG allows.
        const inline = getComputedStyle(el).display === "inline";
        return !inline && (box.width < px || box.height < px);
      });
    return {
      overflow: Math.max(
        0,
        document.documentElement.scrollWidth - window.innerWidth,
      ),
      smallestText: Math.min(...Object.keys(sizes).map(Number)),
      sizes,
      tinyTargets: under(24)
        .slice(0, 12)
        .map((el) =>
          (el.getAttribute("aria-label") ?? el.textContent ?? el.tagName)
            .trim()
            .slice(0, 40),
        ),
      smallTargets: under(44).length,
      targets: targets.length,
    };
  });

/** A slider's value, as either kind of slider says it. */
const valueOf = (slider: Locator) =>
  slider.evaluate((el) =>
    el instanceof HTMLInputElement
      ? Number(el.value)
      : Number(el.getAttribute("aria-valuenow")),
  );

/** Step a slider by its keys until it is at `to`, or will go no further. */
async function drive(slider: Locator, to: number) {
  if (await slider.evaluate((el) => el instanceof HTMLInputElement))
    return slider.fill(String(Math.round(to)));
  await slider.focus();
  // Most go to an end in one key; the steps below are for those that do not.
  const ends = await slider.evaluate((el) => [
    Number(el.getAttribute("aria-valuemin")),
    Number(el.getAttribute("aria-valuemax")),
  ]);
  if (to === ends[0]) await slider.press("Home");
  if (to === ends[1]) await slider.press("End");
  // By the page first (a day, five knots), then by the step.
  for (const [on, back, most] of [
    ["PageUp", "PageDown", 20],
    ["ArrowRight", "ArrowLeft", 24],
  ] as const)
    for (let i = 0; i < most; i++) {
      const was = await valueOf(slider);
      if (was === to) return;
      await slider.press(was < to ? on : back);
      const now = await valueOf(slider);
      if (now === was || was < to !== now < to) break;
    }
}

/** Every slider moved in this test, for the report. */
const moved: string[] = [];

export async function withRig(
  options: {
    browser: Browser;
    baseURL: string;
    world: World;
    size: Size;
    theme: Theme;
    as?: string;
    clock: ClockAt;
    screen: { id: string; section: string; title: string };
  },
  run: (rig: Rig) => Promise<void>,
) {
  const { browser, world, size, theme, screen } = options;
  const phone = size === "phone";
  const context = await browser.newContext({
    baseURL: options.baseURL,
    viewport: SIZES[size],
    isMobile: phone,
    hasTouch: phone,
    deviceScaleFactor: 2,
    colorScheme: theme,
    // The pages drop their transitions under it, and the maps their particles.
    reducedMotion: "reduce",
  });
  const frames: Frame[] = [];
  const slug = `${screen.section}/${screen.id}`;
  moved.length = 0;
  try {
    if (!world.basemap) await emptyBasemap(context);
    await context.addInitScript(
      ([key, theme]) => localStorage.setItem(key, theme),
      [THEME_KEY, theme] as const,
    );
    if (options.as)
      await context.addInitScript(
        ([key, who]) => localStorage.setItem(key, who),
        [DEV_USER_KEY, options.as] as const,
      );
    const page = await context.newPage();
    if (options.clock === "forecast") {
      await page.clock.setFixedTime(AFTERNOON);
      await seaNow(page);
    }
    if (options.clock === "spot") {
      await page.clock.setFixedTime(MORNING);
      // Whole wave runs at Brandon Bay, in place of the sample's few hours. A
      // spot's page alone reads them: they have no frames for a map to draw.
      await withWaves(page);
    }
    if (options.clock === "forecast" || options.clock === "spot")
      await seaAndSky(page);
    if (options.clock === "market") {
      await page.clock.setFixedTime(world.market.clock);
      await pinMemberSince(page);
    }

    // Which functions ran, by where they are in the built files. The report
    // turns each into the component it was written as. Read at every picture:
    // the browser forgets a page's functions some time after it is left.
    const functions = new Map<
      string,
      { file: string; name: string; offset: number }
    >();
    const watch = () =>
      page.coverage.startJSCoverage({ resetOnNavigation: false });
    const harvest = async () => {
      for (const entry of await page.coverage.stopJSCoverage())
        for (const f of entry.functions) {
          const { count, startOffset: offset } = f.ranges[0];
          if (!count || !/^[A-Z]/.test(f.functionName)) continue;
          const file = new URL(entry.url).pathname;
          functions.set(`${file}:${offset}`, {
            file,
            name: f.functionName,
            offset,
          });
        }
    };
    await watch();

    const snap: Rig["snap"] = async (
      state,
      { full = false, check = true } = {},
    ) => {
      // A bar pinned to the window would be drawn across a scrolled page.
      if (full) await page.evaluate(() => window.scrollTo(0, 0));
      const unsettled = await settle(page);
      const file = `${slug}--${state}--${size}-${theme}.jpg`;
      mkdirSync(`${OUT}/shots/${screen.section}`, { recursive: true });
      await page.screenshot({
        path: `${OUT}/shots/${file}`,
        type: "jpeg",
        quality: 82,
        fullPage: full,
        animations: "disabled",
        caret: "hide",
      });
      await harvest();
      await watch();
      const violations = check
        ? (
            await new AxeBuilder({ page })
              .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
              .analyze()
          ).violations
        : [];
      const url = new URL(page.url());
      frames.push({
        screen: screen.id,
        section: screen.section,
        title: screen.title,
        state,
        size,
        theme,
        file,
        path: url.pathname + url.search,
        basemap: world.basemap,
        unsettled,
        seen: await census(page),
        measured: await measure(page),
        axe: violations.map((v) => ({
          id: v.id,
          impact: v.impact ?? "",
          help: v.help,
          nodes: v.nodes.length,
          first: String(v.nodes[0]?.target ?? ""),
        })),
      });
    };

    const sweep: Rig["sweep"] = async (
      slider,
      name,
      { snap: take = true } = {},
    ) => {
      const [low, high] = await slider.evaluate((el) =>
        el instanceof HTMLInputElement
          ? [Number(el.min), Number(el.max)]
          : [
              Number(el.getAttribute("aria-valuemin")),
              Number(el.getAttribute("aria-valuemax")),
            ],
      );
      const began = await valueOf(slider);
      moved.push((await slider.getAttribute("aria-label")) ?? name);
      for (const [end, to] of [
        ["start", low],
        ["middle", (low + high) / 2],
        ["end", high],
      ] as const) {
        await drive(slider, Math.round(to));
        if (take) await snap(`${name}-${end}`, { check: false });
      }
      await drive(slider, began);
    };

    await run({ page, size, theme, phone, world, snap, sweep });

    await harvest();
    mkdirSync(`${OUT}/runs`, { recursive: true });
    writeFileSync(
      `${OUT}/runs/${screen.section}-${screen.id}-${size}-${theme}.json`,
      JSON.stringify({ frames, ran: [...functions.values()], moved }),
    );
  } finally {
    await context.close();
  }
}
