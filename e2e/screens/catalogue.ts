import { movie } from "../../spot/web/video/testing";
import type { Page } from "@playwright/test";
import {
  allSpotRows,
  chartHour,
  chartModelStored,
  chartTime,
  chooseChartModel,
  expect,
  fieldsButton,
  helpPart,
  layersSheet,
  layerTile,
  openChips,
  openFromMenu,
  openLayers,
  openMenu,
  openOnGraph,
  openPart,
  partList,
  setChartTime,
  setField,
  settingsPage,
  settingsPart,
  SPOTS_KEY,
  stepDays,
} from "../fixtures";
import { sampleStrip } from "../columns";
import { AOIFE, CIAN, STAFF } from "../community/people";
import { BUYER, NEWCOMER, SELLER } from "../market/fixtures";
import {
  AFTERNOON,
  MORNING,
  SIGNED_IN_KEY,
  type ClockAt,
  type Rig,
  type Size,
} from "./rig";

/**
 * Every screen of the site, and how a visitor gets to it.
 *
 * A screen is a page, or a page with something open over it. One `visit` may
 * take several pictures of it: a slider at each end, a list and then nothing
 * found. Put a new page, dialog or slider here when it is built; until it is,
 * `npm run screens` fails and names the component nobody photographed.
 */
export interface Screen {
  section: string;
  id: string;
  title: string;
  /** The dev identity the browser is. Left out, nobody is signed in. */
  as?: string;
  /** Left out, both. */
  sizes?: Size[];
  /**
   * What the page's clock is: the sample forecast's day (the default), a few
   * days after the listings were posted, or the real time.
   */
  clock?: ClockAt;
  visit: (rig: Rig) => Promise<void>;
}

const SLOW = { timeout: 45000 };

/** Favourites kept before the page's own scripts run. */
const star = (page: Page, ids: string[]) =>
  page.addInitScript(
    ([key, ids]) => {
      if (localStorage.getItem(key) === null)
        localStorage.setItem(key, JSON.stringify({ starred: ids, visits: {} }));
    },
    [SPOTS_KEY, ids] as const,
  );

const prefs = (page: Page, stored: Record<string, unknown>) =>
  page.addInitScript((stored) => {
    localStorage.setItem("force5.prefs.v1", JSON.stringify(stored));
  }, stored);

/** Help's own parts, by their rows, and what each picture is called. */
const HELP_PARTS = [
  ["The map’s key", "key"],
  ["Stars", "stars"],
  ["Wind & gusts", "wind"],
  ["Forecast models", "blend"],
  ["Water depth", "foil"],
  ["Currents", "currents"],
  ["Waves", "waves"],
  ["Weather", "rain"],
  ["Satellite", "satellite"],
  ["Sources & credits", "sources"],
  ["About us", "about"],
] as const;

const cards = (page: Page) => page.locator("li [data-spot-card]");

/**
 * The Spot finder. A window with no room for both (src/App.tsx SPLIT) opens on
 * its map, the list a switch away.
 */
async function finder({ page }: Rig, on: "list" | "map" = "list") {
  const one = page.viewportSize()!.width < 1100;
  await page.goto("/");
  await expect(page.locator("[data-spot-finder]")).toBeAttached(SLOW);
  if (one && on === "list")
    await page.locator('[data-view-switch][data-view="list"]:visible').tap();
  if (!one || on === "map")
    await expect(page.locator(".spot-marker").first()).toBeAttached(SLOW);
}

/** The full chart, its time at its foot and Gust in his corner. */
async function chart({ page }: Rig) {
  await page.goto("/?map");
  await expect(chartTime(page)).toBeVisible(SLOW);
  await expect(page.locator(".gust-launcher")).toBeVisible(SLOW);
}

const spotTitle = (page: Page) => page.getByRole("heading", { level: 1 });

/** A spot's page on its graph. */
async function spot({ page }: Rig, id: string, path = `/spot/${id}`) {
  await openOnGraph(page);
  await page.goto(path);
  await expect(page.locator("[data-graph-svg]").first()).toBeVisible(SLOW);
}

/** A spot's page as it opens: on the table. */
async function spotAsOpened({ page }: Rig, id: string) {
  await page.goto(`/spot/${id}`);
  await expect(page.locator("tr[data-hour]").first()).toBeVisible(SLOW);
}

const gust = (page: Page) => page.getByRole("dialog", { name: "Gust" });

async function openSearch(page: Page) {
  const opener = page.locator("[data-spot-search-open]:visible");
  if (await opener.count()) await opener.first().click();
  return page.getByRole("combobox", { name: "Search spots" });
}

const iso = (hours: number) =>
  new Date(MORNING.getTime() + hours * 3600000).toISOString();

/** A yellow, an orange and a red warning at Brandon Bay, as Met Éireann's file has them. */
async function warnings(page: Page) {
  const runTime = iso(-1).slice(0, 14) + "00:00.000Z";
  const one = (
    level: string,
    severity: string,
    headline: string,
    from: number,
    until: number,
  ) => ({
    id: 1,
    capId: `screens.${level}`,
    type: "Wind",
    severity,
    certainty: "Likely",
    status: "Warning",
    issued: iso(-3),
    updated: iso(-3),
    description:
      "<p>Southwest winds veering westerly will reach gale force 8 or higher at times.</p>",
    level,
    headline,
    onset: iso(from),
    expiry: iso(until),
    regions: ["EI11"],
  });
  await page.route("**/marine/warnings.json", (route) =>
    route.fulfill({
      json: {
        schemaVersion: 1,
        kind: "warnings",
        model: "warnings",
        run: runTime.slice(0, 13).replace(/[-T]/g, ""),
        runTime,
        generatedAt: runTime.replace(":00.000Z", ":25.000Z"),
        sourceUrl: "https://www.met.ie/Open_Data/json/warning_ALL.json",
        attribution: "Weather warnings from Met Éireann (met.ie), CC BY 4.0",
        licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
        warnings: [
          one(
            "yellow",
            "Moderate",
            "Status Yellow - Wind warning for Kerry",
            1,
            5,
          ),
          one(
            "orange",
            "Severe",
            "Status Orange - Wind warning for Kerry",
            20,
            23,
          ),
          one("red", "Extreme", "Status Red - Wind warning for Kerry", 23, 26),
        ],
      },
    }),
  );
}

/** Ten minutes of reaching off Dollymount, a point a second, slow at the turns. */
function gpx() {
  const start = AFTERNOON.getTime() - 3 * 3600000;
  const points = Array.from({ length: 601 }, (_, i) => {
    const leg = Math.floor(i / 100);
    const reach = 35 * (1 - Math.cos(((i % 100) / 100) * Math.PI));
    const along = leg % 2 ? 70 - reach : reach;
    return `<trkpt lat="${53.355 + along * 0.00005 + leg * 0.0003}" lon="${-6.13 + along * 0.0001}"><time>${new Date(start + i * 1000).toISOString()}</time></trkpt>`;
  });
  return `<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1"><trk><trkseg>${points.join("")}</trkseg></trk></gpx>`;
}

const trackFile = (text: string) => ({
  name: "session.gpx",
  mimeType: "application/gpx+xml",
  buffer: Buffer.from(text),
});

const FAVOURITES = ["brandon", "dollymount", "keel", "tramore"];

const LANDING: Screen[] = [
  {
    section: "landing",
    id: "welcome",
    title: "The landing page",
    async visit({ page, snap }) {
      await page.goto("/?welcome");
      await expect(spotTitle(page)).toBeVisible(SLOW);
      await snap("top");
      // Its last section is drawn once the reader is near it.
      await page.locator("#ai").scrollIntoViewIfNeeded();
      await expect(
        page.locator("#ai").getByRole("heading").first(),
      ).toBeVisible(SLOW);
      await page.evaluate(() => window.scrollTo(0, 0));
      await snap("whole", { full: true });
    },
  },
];

const FINDER: Screen[] = [
  {
    section: "finder",
    id: "favourites",
    title: "Spot finder, the rider's favourites",
    async visit(rig) {
      const { page, snap } = rig;
      await star(page, FAVOURITES);
      await finder(rig);
      await expect(cards(page)).toHaveCount(4, SLOW);
      await snap("today");
      // The hours on a card are pressed to pick one.
      const bar = cards(page).first().locator('[data-bar="wind"]');
      const box = (await bar.boundingBox())!;
      await bar.click({ position: { x: box.width * 0.75, y: box.height / 2 } });
      await snap("hour-picked");
      const next = page.getByRole("button", { name: "Next day" }).first();
      await next.click();
      await snap("tomorrow");
      for (let i = 0; i < 20 && (await next.isEnabled()); i++)
        await next.click();
      await snap("last-day");
    },
  },
  {
    section: "finder",
    id: "nearby",
    title: "Spot finder, the spots on the map",
    async visit(rig) {
      await finder(rig);
      await expect(cards(rig.page).first()).toBeVisible(SLOW);
      await rig.snap("list");
    },
  },
  {
    section: "finder",
    id: "no-favourites",
    title: "Spot finder with no favourites yet",
    async visit(rig) {
      await finder(rig);
      const heart = rig.page.locator("[data-finder-heart]");
      if ((await heart.getAttribute("aria-pressed")) !== "true")
        await heart.click();
      await expect(rig.page.locator("[data-finder-offer]")).toBeVisible(SLOW);
      await expect(cards(rig.page)).toHaveCount(4, SLOW);
      await rig.snap("empty");
    },
  },
  {
    section: "finder",
    id: "filter",
    title: "Spot finder's filter",
    async visit(rig) {
      const { page, snap } = rig;
      await star(page, FAVOURITES);
      await finder(rig);
      await expect(cards(page)).toHaveCount(4, SLOW);
      await page.locator("[data-finder-filter]").click();
      const dialog = page.getByRole("dialog", { name: "Filter" });
      await expect(dialog).toBeVisible();
      await snap("open");
      await dialog.getByRole("button", { name: "5 stars" }).click();
      await snap("narrowed");
      await dialog.getByRole("button", { name: "Done" }).click();
      await snap("result");
    },
  },
  {
    section: "finder",
    id: "map-fields",
    title: "The finder's map, each of its layers",
    async visit(rig) {
      const { page, snap } = rig;
      await star(page, FAVOURITES);
      await finder(rig, "map");
      await expect(fieldsButton(page)).toBeVisible(SLOW);
      await snap("opening");
      await openChips(page);
      await snap("layers-open");
      await page.keyboard.press("Escape");
      for (const field of ["Wind", "Waves", "Weather", "Tide"] as const) {
        await setField(page, field, true);
        await snap(field.toLowerCase());
      }
      await rig.sweep(page.getByRole("slider", { name: "Hour" }), "hour");
    },
  },
  {
    section: "finder",
    id: "peek",
    title: "A spot peeked at on the phone's map",
    sizes: ["phone"],
    async visit(rig) {
      const { page, snap } = rig;
      await star(page, FAVOURITES);
      await finder(rig, "map");
      await page
        .locator('.spot-marker[data-spot-id="brandon"]')
        .evaluate((light: HTMLElement) => light.click());
      await expect(page.locator("[data-spot-peek]")).toBeVisible(SLOW);
      await snap("open");
    },
  },
  {
    section: "finder",
    id: "location",
    title: "Spot finder at the rider's own location",
    async visit(rig) {
      const { page, snap } = rig;
      await page.context().grantPermissions(["geolocation"]);
      await page
        .context()
        .setGeolocation({ latitude: 53.35, longitude: -6.26 });
      await finder(rig, "map");
      await page.locator("[data-locate]:visible").first().click();
      await snap("found");
    },
  },
  {
    section: "finder",
    id: "search",
    title: "The search in the top bar",
    async visit(rig) {
      const { page, snap } = rig;
      await star(page, FAVOURITES);
      await finder(rig);
      const field = await openSearch(page);
      await field.fill("Dublin");
      await expect(page.locator("[data-spot-option]").first()).toBeVisible();
      await snap("results");
      await field.fill("zzzz");
      await snap("nothing-found");
    },
  },
  {
    section: "finder",
    id: "menu",
    title: "The site menu",
    async visit(rig) {
      await star(rig.page, FAVOURITES);
      await finder(rig);
      await openMenu(rig.page);
      await rig.snap("open");
    },
  },
  {
    section: "finder",
    id: "loading",
    title: "The Spot finder before its spots have come",
    async visit(rig) {
      const { page, snap } = rig;
      await star(page, FAVOURITES);
      // Known to have signed in before, so the account is asked too.
      await page.addInitScript(
        (key) => localStorage.setItem(key, "1"),
        SIGNED_IN_KEY,
      );
      await page.route("**/spots.json", () => {});
      await page.route("**/weather/**", () => {});
      await page.goto("/");
      if (rig.phone)
        await page
          .locator('[data-view-switch][data-view="list"]:visible')
          .tap();
      await expect(page.locator("[data-card-skeleton]").first()).toBeVisible(
        SLOW,
      );
      await snap("skeletons");
    },
  },
];

const CHART: Screen[] = [
  {
    section: "chart",
    id: "chart",
    title: "The full chart, and its time from end to end",
    async visit(rig) {
      await chart(rig);
      await rig.snap("now");
      await rig.sweep(chartHour(rig.page), "time");
      await stepDays(rig.page, 1);
      await rig.snap("next-day");
    },
  },
  {
    section: "chart",
    id: "layers",
    title: "Layers, and what each map colour draws",
    async visit(rig) {
      const { page, snap } = rig;
      await chart(rig);
      await openLayers(page);
      await snap("sheet");
      await layersSheet(page)
        .getByRole("button", { name: "Zoom out" })
        .scrollIntoViewIfNeeded();
      await snap("sheet-foot");
      await layersSheet(page)
        .locator('[data-disclosure="sources"] :is(summary, button)')
        .first()
        .click();
      await snap("sources");
      await page.keyboard.press("Escape");
      for (const field of ["Waves", "Weather", "Tide"] as const) {
        await setField(page, field, true);
        await snap(field.toLowerCase());
      }
    },
  },
  {
    section: "chart",
    id: "layers-on",
    title: "The chart with every layer on",
    async visit(rig) {
      const { page, snap } = rig;
      await chart(rig);
      await openLayers(page);
      const switches = layersSheet(page).getByRole("switch");
      for (const name of await switches.evaluateAll((all) =>
        all.map((el) => el.getAttribute("aria-label")!),
      )) {
        const tile = layerTile(page, name);
        if ((await tile.getAttribute("aria-checked")) !== "true")
          await tile.click();
      }
      await snap("sheet");
      await page.keyboard.press("Escape");
      await snap("chart");
      const station = page.locator(".obs").first();
      if (await station.count()) {
        await station.evaluate((el: HTMLElement) => el.click());
        await snap("station");
      }
    },
  },
  {
    section: "chart",
    id: "point",
    title: "A point on the open water chosen on the chart",
    async visit(rig) {
      const { page, phone, snap } = rig;
      await chart(rig);
      await page.locator(".maplibregl-canvas").click({
        position: phone ? { x: 24, y: 420 } : { x: 260, y: 460 },
      });
      await expect(page.locator(".pick-mark")).toHaveCount(1, SLOW);
      await snap("chosen");
    },
  },
  {
    section: "chart",
    id: "help",
    title: "Help, every part of it",
    async visit(rig) {
      const { page, snap } = rig;
      await chart(rig);
      await openFromMenu(page, "Help");
      await snap("list");
      for (const [name, id] of HELP_PARTS) {
        await helpPart(page, name);
        await snap(id);
      }
    },
  },
  {
    section: "chart",
    id: "settings",
    title: "Settings, and each of its sliders",
    async visit(rig) {
      const { page, snap, sweep } = rig;
      await chart(rig);
      await openFromMenu(page, "Settings");
      const settings = settingsPage(page);
      const parts = [
        ["Look and weight", "about"],
        ["Units", "units"],
        ["Forecast", "forecast"],
        ["Wind strength", "wind"],
        ["Wind direction", "shore"],
        ["Riding upwind", "upwind"],
        ["Notifications", "notifications"],
        ["Privacy", "privacy"],
      ] as const;
      for (const [name, id] of parts) {
        await settingsPart(page, name);
        await snap(id);
      }
      await settingsPart(page, "Riding upwind");
      const answers = settings.getByRole("group", {
        name: "Can you ride upwind?",
      });
      const count = await answers.getByRole("button").count();
      for (let i = 0; i < count; i++) {
        await answers.getByRole("button").nth(i).click();
        await snap(`upwind-answer-${i + 1}`);
      }
      for (const [label, name] of [
        ["How far upwind you can ride", "upwind"],
        ["How far downwind you will ride", "downwind"],
      ])
        await sweep(
          settings.getByRole("slider", { name: label }).first(),
          name,
        );
      await settingsPart(page, "Wind strength");
      for (const [label, name] of [
        ["Too light below", "lightest"],
        ["Too strong in gusts above", "strongest"],
      ])
        await sweep(settings.getByRole("slider", { name: label }), name);
      await settingsPart(page, "Wind direction");
      for (const dot of await settings.locator("[data-dot][role=slider]").all())
        await sweep(dot, `direction-${await dot.getAttribute("data-dot")}`, {
          // Five alike: one is photographed, and every one is moved.
          snap: (await dot.getAttribute("data-dot")) === "cross",
        });
    },
  },
  {
    section: "chart",
    id: "force",
    title: "The chart, a spot and Settings read in Force",
    async visit(rig) {
      const { page, snap } = rig;
      await prefs(page, { version: 3, units: "bft" });
      await chart(rig);
      await snap("chart");
      await openFromMenu(page, "Settings");
      await settingsPart(page, "Units");
      await snap("settings");
      await settingsPart(page, "Wind strength");
      await snap("settings-wind");
      await spot(rig, "brandon");
      await snap("spot");
    },
  },
  {
    section: "chart",
    id: "tour",
    title: "The tour",
    async visit(rig) {
      const { page, snap } = rig;
      await chart(rig);
      await openMenu(page);
      await page.getByRole("link", { name: "Take the tour" }).click();
      const card = page.locator(".tour-card");
      for (let step = 1; step < 8; step++) {
        await expect(card).toBeVisible(SLOW);
        await snap(`step-${step}`);
        const next = card.getByRole("button", { name: "Next" });
        if (!(await next.count())) break;
        await next.click();
      }
    },
  },
  {
    section: "chart",
    id: "gust",
    title: "Gust, the companion",
    async visit(rig) {
      const { page, snap } = rig;
      await chart(rig);
      await page.locator(".gust-launcher").click();
      await expect(gust(page)).toBeVisible();
      await snap("greeting");
      await gust(page)
        .getByRole("button", { name: "Where's best tomorrow?" })
        .click();
      await expect(
        gust(page).getByText(/your best bet|Nothing's looking rideable/),
      ).toBeVisible(SLOW);
      await snap("answer");
      const box = gust(page).getByRole("textbox", { name: "Message Gust" });
      await box.fill("I'm 85 kg and ride a 4, 5 and 6 m");
      await box.press("Enter");
      await expect(
        gust(page).getByRole("article", { name: "Rider profile proposal" }),
      ).toBeVisible(SLOW);
      await snap("proposal");
    },
  },
  {
    section: "chart",
    id: "gust-asleep",
    title: "Gust when he is not available",
    async visit(rig) {
      const { page, snap } = rig;
      await page.route("**/api/companion/status", (route) =>
        route.fulfill({ json: { configured: false, fake: false } }),
      );
      await chart(rig);
      await page.locator(".gust-launcher").click();
      await snap("open");
      // His month's answers used up in the middle of a chat.
      await page.unroute("**/api/companion/status");
      await page.route("**/api/companion/chat", (route) =>
        route.fulfill({
          status: 503,
          json: {
            code: "budget_exhausted",
            message: "Gust has answered all he can this month.",
            resumes: "2026-10-01T00:00:00.000Z",
          },
        }),
      );
      await chart(rig);
      await page.locator(".gust-launcher").click();
      await gust(page)
        .getByRole("button", { name: "Where's best tomorrow?" })
        .click();
      await expect(
        gust(page).getByText("Gust is resting", { exact: true }),
      ).toBeVisible(SLOW);
      await snap("resting");
    },
  },
  {
    section: "chart",
    id: "trouble",
    title: "The chart when something is wrong",
    async visit(rig) {
      const { page, snap } = rig;
      await chart(rig);
      // A model that never comes, and one that cannot be read.
      await page.route("**/weather/icon-eu-*/t/**", () => {});
      await chooseChartModel(page, "icon-eu");
      await snap("loading-a-model");
      await page.clock.setFixedTime(new Date("2030-01-01T12:00:00Z"));
      await page.goto("/?map");
      await expect(page.locator(".frame-status")).toContainText(
        "out of date",
        SLOW,
      );
      await snap("out-of-date");
    },
  },
  {
    section: "chart",
    id: "no-basemap",
    title: "The chart when the land under it cannot load",
    async visit({ page, snap }) {
      await page.route("https://tiles.openfreemap.org/planet", (route) =>
        route.fulfill({ status: 503, body: "Unavailable" }),
      );
      await page.goto("/?map");
      await expect(page.locator(".map-bare")).toBeVisible(SLOW);
      await snap("error");
    },
  },
  {
    section: "chart",
    id: "handover",
    title: "The chart past the end of its model",
    async visit(rig) {
      const { page, snap } = rig;
      await chartModelStored(page, "harmonie");
      await chart(rig);
      await setChartTime(page, sampleStrip.at(-1)!.time);
      await snap("last-hour");
    },
  },
];

const SPOT: Screen[] = [
  {
    section: "spot",
    id: "week",
    title: "A spot's page, hour by hour through its week",
    clock: "spot",
    async visit(rig) {
      const { page, snap } = rig;
      await spotAsOpened(rig, "brandon");
      await snap("top");
      await snap("whole", { full: true });
      const rated = page.locator("td[data-stars] button").first();
      await rated.scrollIntoViewIfNeeded();
      await rated.click();
      await snap("why-these-stars");
      await page.keyboard.press("Escape");
      const days = page.locator("[data-day-card]");
      await days.nth(1).click();
      await snap("tomorrow");
      await days.last().click();
      await snap("last-day");
    },
  },
  {
    section: "spot",
    id: "days",
    title: "A spot's days on one timeline",
    clock: "spot",
    async visit(rig) {
      const { page, snap } = rig;
      await spot(rig, "brandon");
      await snap("whole", { full: true });
      // The graph is the page's slider: the arrow keys move its hour.
      for (const name of ["Wind", "Waves"]) {
        const graph = page.getByRole("slider", { name: `${name} graph` });
        await rig.sweep(graph, `${name.toLowerCase()}-hour`, {
          snap: name === "Wind",
        });
      }
    },
  },
  {
    section: "spot",
    id: "share",
    title: "Sharing a spot, or a day at it",
    clock: "spot",
    async visit(rig) {
      const { page, snap } = rig;
      await spotAsOpened(rig, "brandon");
      await page.getByRole("button", { name: "Share Brandon Bay" }).click();
      const picture = page.locator("[data-share-picture]");
      const drawn = () =>
        expect
          .poll(() =>
            picture.evaluate((el: HTMLImageElement) => el.naturalWidth),
          )
          .toBe(1200);
      await drawn();
      await snap("today");
      await page.getByRole("button", { name: "The spot" }).click();
      await drawn();
      await snap("the-spot");
      await page.keyboard.press("Escape");
      await page.locator("[data-day-card]").nth(1).click();
      await page.getByRole("button", { name: "Share Brandon Bay" }).click();
      await drawn();
      await snap("a-day");
    },
  },
  {
    section: "spot",
    id: "all-rows",
    title: "A spot's graphs with every row on, and their key",
    clock: "spot",
    async visit(rig) {
      const { page, snap } = rig;
      await allSpotRows(page);
      await spot(rig, "brandon");
      await page.locator('[data-disclosure="key"] summary').click();
      await snap("whole", { full: true });
    },
  },
  {
    section: "spot",
    id: "rows-sheet",
    title: "Model and rows, the phone's sheet",
    sizes: ["phone"],
    clock: "spot",
    async visit(rig) {
      await spot(rig, "brandon");
      await rig.page.locator("[data-rows-button]").first().click();
      await expect(rig.page.locator("[data-rows-sheet]")).toBeVisible();
      await rig.snap("open");
    },
  },
  {
    section: "spot",
    id: "year",
    title: "The History tab: a usual month's wind and waves",
    clock: "spot",
    async visit(rig) {
      const { page, snap } = rig;
      await spot(rig, "brandon");
      await page.getByRole("button", { name: "History", exact: true }).click();
      await expect(page.locator("[data-climate-waves]")).toBeVisible(SLOW);
      await snap("open");
      await snap("whole", { full: true });
    },
  },
  {
    section: "spot",
    id: "sheltered",
    title: "A sheltered spot, with no swell of its own",
    clock: "spot",
    async visit(rig) {
      const { page, snap } = rig;
      await spot(rig, "cork-harbour");
      await page.getByRole("button", { name: "History", exact: true }).click();
      await expect(page.locator("[data-climate-sheltered]")).toBeVisible(SLOW);
      await snap("whole", { full: true });
    },
  },
  {
    section: "spot",
    id: "warnings",
    title: "A spot under Met Éireann's warnings",
    clock: "spot",
    async visit(rig) {
      const { page, snap } = rig;
      await warnings(page);
      await spot(rig, "brandon");
      const notices = page.locator('[data-notices="taking"]');
      await expect(notices).toBeVisible(SLOW);
      await snap("whole", { full: true });
      await notices.getByRole("button", { name: "Details" }).first().click();
      await notices.scrollIntoViewIfNeeded();
      await snap("details");
    },
  },
  {
    section: "spot",
    id: "open-water",
    title: "A point on the open water",
    clock: "spot",
    async visit(rig) {
      await spot(rig, "@52.3000,-10.1000");
      await rig.snap("whole", { full: true });
    },
  },
  {
    section: "spot",
    id: "index",
    title: "Every spot, by county",
    clock: "spot",
    async visit({ page, snap }) {
      await page.goto("/spot");
      await expect(spotTitle(page)).toBeVisible(SLOW);
      await snap("top");
      await snap("whole", { full: true });
    },
  },
  {
    section: "spot",
    id: "not-found",
    title: "A spot that is not there",
    clock: "spot",
    async visit({ page, snap }) {
      await page.goto("/spot/brandon-bay");
      await expect(page.getByText("We couldn’t find this spot")).toBeVisible(
        SLOW,
      );
      await snap("suggestions");
    },
  },
  {
    section: "spot",
    id: "failed",
    title: "A spot whose forecast cannot load",
    clock: "spot",
    async visit({ page, snap }) {
      await page.route("**/weather/**", (route) => route.abort());
      await page.goto("/spot/brandon");
      await expect(spotTitle(page)).toBeVisible(SLOW);
      await snap("no-forecast", { full: true });
      await page.route("**/riding-locations.json", (route) => route.abort());
      await page.goto("/spot/brandon");
      await expect(page.getByRole("button", { name: "Try again" })).toBeVisible(
        SLOW,
      );
      await snap("nothing-loads");
    },
  },
  {
    section: "spot",
    id: "stars",
    title: "Our model, explained",
    clock: "spot",
    async visit({ page, snap, sweep }) {
      await page.goto("/stars");
      await expect(page.locator("[data-force5-days]")).toBeVisible(SLOW);
      await snap("top");
      await snap("whole", { full: true });
    },
  },
];

const OTHER: Screen[] = [
  {
    section: "other",
    id: "track",
    title: "A rider's session on the chart",
    async visit({ page, snap }) {
      await page.goto("/track");
      const input = page.locator("input[type=file]");
      await expect(spotTitle(page)).toBeVisible(SLOW);
      await snap("empty");
      await input.setInputFiles(trackFile("not a track"));
      await snap("no-track");
      await input.setInputFiles(trackFile(gpx()));
      await expect(
        page.getByRole("region", { name: "Your activity on the chart" }),
      ).toHaveAttribute("data-drawn", "", SLOW);
      await snap("session");
      await page.getByRole("button", { name: "Share your activity" }).click();
      await expect(page.locator("[data-session-picture]")).toBeVisible(SLOW);
      await snap("picture");
    },
  },
  {
    section: "other",
    id: "dashboard",
    title: "Your activities, signed out",
    async visit({ page, snap }) {
      await page.goto("/dashboard");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible(SLOW);
      await snap("top");
    },
  },
  {
    section: "other",
    id: "leaderboards",
    title: "The leaderboards",
    async visit({ page, snap }) {
      await page.goto("/leaderboards");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible(SLOW);
      await snap("top");
    },
  },
  {
    section: "other",
    id: "ai",
    title: "Use with AI",
    async visit({ page, snap }) {
      await page.goto("/ai");
      await expect(page.locator("[data-app]").first()).toBeVisible(SLOW);
      await snap("top");
      await snap("whole", { full: true });
    },
  },
  {
    section: "other",
    id: "missing",
    title: "A page that is not there",
    async visit({ page, snap }) {
      await page.goto("/no-such-page");
      await expect(spotTitle(page)).toBeVisible(SLOW);
      await snap("page");
    },
  },
];

/** Words in the page that say it has loaded. */
const loaded = (page: Page) =>
  expect(page.locator("main [aria-busy=true]")).toHaveCount(0, SLOW);

/** What riders do on the site: their events, sessions, comments and losses. */
const RIDERS: Screen[] = [
  {
    section: "riders",
    id: "event",
    title: "An event's page, and adding one",
    as: AOIFE,
    async visit({ page, world, snap }) {
      await page.goto(`/event/${world.event}`);
      await expect(page.locator("[data-event-page]")).toBeVisible(SLOW);
      await snap("page", { full: true });
      await page.goto("/");
      await page.locator("[data-events-menu]:visible button").first().click();
      await snap("menu");
      await page.getByRole("button", { name: "Add an event" }).click();
      await expect(
        page.getByRole("dialog", { name: "Add an event" }),
      ).toBeVisible(SLOW);
      await snap("form");
    },
  },
  {
    section: "riders",
    id: "lost-and-found",
    title: "Lost and found, with one of mine and its answers",
    as: AOIFE,
    clock: "wall",
    async visit({ page, world, snap }) {
      await page.goto("/lost-and-found");
      await expect(page.locator("[data-answer]").first()).toBeVisible(SLOW);
      await snap("list", { full: true });
      await page.goto(`/lost-and-found/${world.report}`);
      await expect(page.locator("[data-report]").first()).toBeVisible(SLOW);
      await snap("one", { full: true });
      await page.getByRole("button", { name: "I lost something" }).click();
      await expect(page.getByRole("dialog").first()).toBeVisible(SLOW);
      await snap("form");
    },
  },
  {
    section: "riders",
    id: "spot-social",
    title: "A spot's events, activities and comments",
    as: AOIFE,
    async visit({ page, snap }) {
      await page.goto("/spot/dollymount");
      const next = page.locator("[data-next-event]");
      await expect(next).toBeVisible(SLOW);
      await snap("next-event");
      await page.getByRole("tab", { name: "Social" }).click();
      await expect(page.locator("[data-event]").first()).toBeVisible(SLOW);
      await expect(page.locator("[data-ride]").first()).toBeVisible(SLOW);
      await snap("tab", { full: true });
      // None of its own, and some near it.
      await page.goto("/spot/sandymount#social");
      await expect(page.locator("[data-event]").first()).toBeVisible(SLOW);
      await snap("nearby", { full: true });
    },
  },
  {
    section: "riders",
    id: "comments",
    title: "Comments on a spot",
    as: AOIFE,
    clock: "spot",
    async visit({ page, snap }) {
      await page.goto("/spot/brandon#comments");
      await expect(page.locator("[data-comment]").first()).toBeVisible(SLOW);
      await page.locator("[data-comments]").scrollIntoViewIfNeeded();
      await snap("list");
      await page
        .getByRole("button", { name: /^Report .* comment$/ })
        .first()
        .click();
      await snap("report");
    },
  },
  {
    section: "riders",
    id: "video",
    title: "Sending a video of a spot",
    as: AOIFE,
    clock: "spot",
    async visit({ page, snap }) {
      await page.goto("/spot/brandon");
      await page
        .getByRole("button", { name: "Webcam", exact: true })
        .click({ timeout: 30000 });
      await snap("none");
      await page.goto("/add-webcam?spot=brandon");
      const choose = page.getByRole("button", { name: "Choose a video" });
      await expect(choose).toBeVisible(SLOW);
      await snap("film");
      const asked = page.waitForEvent("filechooser");
      await choose.click();
      await (
        await asked
      ).setFiles({
        name: "beach.mp4",
        mimeType: "video/mp4",
        buffer: Buffer.from(movie({ made: "2026-09-12T12:34:56Z" })),
      });
      await expect(
        page.getByRole("region", { name: /Where you filmed it/ }),
      ).toHaveAttribute("data-drawn", "", SLOW);
      await snap("check");
      await page.getByRole("button", { name: "Send" }).click();
      await expect(
        page.getByRole("heading", { name: "Thanks, we have it" }),
      ).toBeVisible(SLOW);
      await snap("sent");
    },
  },
  {
    section: "riders",
    id: "account",
    title: "Your account, its first part, and the events you are going to",
    as: AOIFE,
    clock: "wall",
    async visit({ page, phone, snap }) {
      await page.goto("/account");
      await expect(partList(page, "Your account")).toBeVisible(SLOW);
      if (phone) await snap("list", { full: true });
      await page.goto("/account#general");
      await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible(
        SLOW,
      );
      await snap("general");
      await page.goto("/account#events");
      await expect(
        openPart(page).getByRole("heading", { level: 1 }),
      ).toBeVisible(SLOW);
      await snap("events");
    },
  },
  {
    section: "riders",
    id: "dashboard",
    title: "My activities, with a season on them",
    as: AOIFE,
    clock: "wall",
    async visit({ page, snap }) {
      await page.goto("/dashboard");
      await expect(page.locator("[data-ride]").first()).toBeVisible(SLOW);
      await snap("whole", { full: true });
      await page.locator("[data-ride]").first().click();
      await expect(page.getByRole("dialog").first()).toBeVisible(SLOW);
      await snap("one");
      await page.keyboard.press("Escape");
      await page
        .getByRole("region", { name: "Awards" })
        .getByRole("button")
        .first()
        .click();
      await expect(
        page.getByRole("dialog", { name: "Your award" }),
      ).toBeVisible();
      await snap("award");
    },
  },
  {
    section: "riders",
    id: "award-news",
    title: "An award, just won",
    as: "oisin",
    clock: "wall",
    async visit({ page, snap }) {
      await page.goto("/leaderboards");
      await expect(
        page.getByRole("dialog", { name: "You won an award" }),
      ).toBeVisible(SLOW);
      await snap("page");
    },
  },
  {
    section: "riders",
    id: "award",
    title: "An award, from its link",
    as: CIAN,
    clock: "wall",
    async visit({ page, world, snap }) {
      await page.goto(`/award/${world.award}`);
      await expect(page.locator("[data-award-page]")).toBeVisible(SLOW);
      await snap("page", { full: true });
    },
  },
  {
    section: "riders",
    id: "rider",
    title: "Another rider's page",
    as: AOIFE,
    clock: "wall",
    async visit({ page, snap }) {
      await page.goto("/riders/oisin");
      await loaded(page);
      await snap("whole", { full: true });
    },
  },
  {
    section: "riders",
    id: "friends",
    title: "Friends, and who has added you",
    as: AOIFE,
    clock: "wall",
    async visit({ page, snap }) {
      await page.goto("/friends");
      await expect(page.locator("[data-friends] li").first()).toBeVisible(SLOW);
      await snap("whole", { full: true });
      await page
        .getByRole("searchbox", { name: "Search by nickname or email" })
        .fill("n");
      await expect(page.locator("[data-found] li").first()).toBeVisible(SLOW);
      await snap("search");
    },
  },
  {
    section: "riders",
    id: "leaderboards",
    title: "The leaderboards, contested",
    as: AOIFE,
    clock: "wall",
    async visit({ page, snap }) {
      await page.goto("/leaderboards");
      await expect(
        page.getByRole("group", { name: "Leaderboard" }),
      ).toBeVisible(SLOW);
      await snap("whole", { full: true });
    },
  },
  {
    section: "riders",
    id: "shared-session",
    title: "A shared activity's page",
    as: CIAN,
    clock: "wall",
    async visit({ page, world, snap }) {
      await page.goto(`/activity/${world.shared}`);
      await expect(
        page.locator("[data-session-page] [data-drawn]"),
      ).toBeVisible(SLOW);
      await snap("page", { full: true });
    },
  },
];

/** A page of the marketplace, whole. */
const market = (
  id: string,
  title: string,
  as: string | undefined,
  path: string | ((rig: Rig) => string),
  more?: (rig: Rig) => Promise<void>,
): Screen => ({
  section: "market",
  id,
  title,
  as,
  clock: "market",
  async visit(rig) {
    await rig.page.goto(typeof path === "string" ? path : path(rig));
    await expect(
      rig.page.getByRole("main").getByRole("heading").first(),
    ).toBeVisible(SLOW);
    await rig.snap("page", { full: true });
    await more?.(rig);
  },
});

const MARKET: Screen[] = [
  market("browse", "Marketplace", BUYER, "/market", async (rig) => {
    const { page, phone, snap } = rig;
    if (phone) {
      await page.getByRole("button", { name: /^Filters/ }).click();
      await snap("filters");
    }
    await page.goto("/market?q=drysuit");
    await expect(page.getByText("0 listings")).toBeVisible(SLOW);
    await snap("nothing-found");
  }),
  {
    section: "market",
    id: "browse-empty",
    title: "Marketplace before its first listing",
    as: BUYER,
    clock: "market",
    async visit({ page, snap }) {
      await page.route(/\/api\/market\/listings(\?|$)/, async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        await route.fulfill({
          response,
          json: { ...json, items: [], total: 0 },
        });
      });
      await page.goto("/market");
      await expect(page.getByText("No listings yet")).toBeVisible(SLOW);
      await snap("page", { full: true });
    },
  },
  {
    section: "market",
    id: "browse-pages",
    title: "Marketplace with more than a page of listings",
    as: BUYER,
    clock: "market",
    async visit({ page, snap }) {
      // The few that are posted, said to be the first page of three.
      await page.route(/\/api\/market\/listings(\?|$)/, async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        await route.fulfill({ response, json: { ...json, total: 45 } });
      });
      await page.goto("/market");
      const pager = page.getByRole("button", { name: "Next", exact: true });
      await expect(pager).toBeVisible(SLOW);
      await pager.scrollIntoViewIfNeeded();
      await snap("foot");
    },
  },
  market(
    "listing",
    "A listing",
    BUYER,
    ({ world }) => `/market/listing/${world.market.featured.id}`,
    async ({ page, snap }) => {
      await page.getByRole("button", { name: "Report this listing" }).click();
      await expect(
        page.getByRole("heading", { name: "Report this listing" }),
      ).toBeVisible();
      await snap("report-dialog");
    },
  ),
  market(
    "listing-contacted",
    "A listing the buyer has asked about and reviewed",
    BUYER,
    ({ world }) => `/market/listing/${world.market.reviewed.id}`,
    async ({ page, snap }) => {
      await page.getByRole("button", { name: "Contact seller" }).click();
      await expect(page.getByText("Contact Maeve Doyle")).toBeVisible(SLOW);
      await snap("contact", { full: true });
    },
  ),
  market(
    "listing-no-photo",
    "A listing with no photo",
    BUYER,
    ({ world }) => `/market/listing/${world.market.noPhoto.id}`,
  ),
  market(
    "listing-sold",
    "A listing that is sold",
    BUYER,
    ({ world }) => `/market/listing/${world.market.sold.id}`,
  ),
  market(
    "listing-signed-out",
    "A listing, signed out",
    undefined,
    ({ world }) => `/market/listing/${world.market.featured.id}`,
  ),
  market(
    "listing-owner",
    "The seller's own listing",
    SELLER,
    ({ world }) => `/market/listing/${world.market.featured.id}`,
    async ({ page, snap }) => {
      await page.getByRole("button", { name: "Remove listing" }).click();
      await expect(
        page.getByRole("heading", { name: "Remove this listing?" }),
      ).toBeVisible();
      await snap("remove-dialog");
    },
  ),
  market("sell", "Sell something", SELLER, "/market/sell", async (rig) => {
    await rig.page.getByRole("button", { name: "Publish listing" }).click();
    await rig.page.evaluate(() => window.scrollTo(0, 0));
    await rig.snap("errors", { full: true });
  }),
  market(
    "sell-edit",
    "Edit a listing",
    SELLER,
    ({ world }) => `/market/listing/${world.market.featured.id}/edit`,
  ),
  market("sell-first", "Selling for the first time", NEWCOMER, "/market/sell"),
  market("sell-signed-out", "Selling, signed out", undefined, "/market/sell"),
  market("me-listings", "My listings", SELLER, "/market/me"),
  market(
    "failed",
    "The marketplace when it cannot load",
    BUYER,
    "/market",
    async ({ page, snap }) => {
      await page.route("**/api/market/**", (route) => route.abort());
      await page.goto("/market");
      await snap("error");
    },
  ),
  market("me-saved", "My saved listings", BUYER, "/market/me/saved"),
  market("me-reviews", "My reviews", BUYER, "/market/me/reviews"),
  market("me-profile", "My profile", SELLER, "/market/me/profile"),
  market(
    "me-reports",
    "Reported listings, for staff",
    STAFF,
    "/market/me/reports",
  ),
  market("me-signed-out", "My account, signed out", undefined, "/market/me"),
  market(
    "seller",
    "A seller's page",
    BUYER,
    ({ world }) => `/market/seller/${world.market.sellerId}`,
    async ({ page, snap }) => {
      for (const tab of ["Sold (1)", "Reviews (1)"]) {
        await page.getByRole("tab", { name: tab }).click();
        await snap(tab.split(" ")[0].toLowerCase(), { full: true });
      }
    },
  ),
  market(
    "not-found",
    "A marketplace page that is not there",
    BUYER,
    "/market/no-such-page",
  ),
];

/** A page of the community. */
const community = (
  id: string,
  title: string,
  as: string | undefined,
  path: string | ((rig: Rig) => string),
  more?: (rig: Rig) => Promise<void>,
): Screen => ({
  section: "community",
  id,
  title,
  as,
  clock: "wall",
  async visit(rig) {
    await rig.page.goto(typeof path === "string" ? path : path(rig));
    await expect(rig.page.getByRole("main")).toBeVisible(SLOW);
    await rig.snap("page", { full: true });
    await more?.(rig);
  },
});

const COMMUNITY: Screen[] = [
  community(
    "home",
    "Community, signed in",
    AOIFE,
    "/community",
    async (rig) => {
      const { page, snap } = rig;
      const channels = page.getByRole("button", { name: "Channels" });
      if (await channels.isVisible()) {
        await channels.click();
        await snap("channels");
      } else {
        await page.getByRole("link", { name: /^Notifications/ }).click();
        await expect(
          page.getByRole("dialog", { name: "Notifications" }),
        ).toBeVisible();
        await snap("bell");
      }
      await page.goto("/community?q=zzzz");
      await expect(page.getByText(/Nothing found for/)).toBeVisible(SLOW);
      await snap("nothing-found");
    },
  ),
  community(
    "home-signed-out",
    "Community, signed out",
    undefined,
    "/community",
  ),
  community("channel", "A channel", AOIFE, "/community/c/spots-and-conditions"),
  community("channel-empty", "A quiet channel", AOIFE, "/community/c/foils"),
  community(
    "new-thread",
    "Start a thread",
    AOIFE,
    "/community/c/spots-and-conditions?new=1",
    async ({ page, snap }) => {
      await page.getByRole("button", { name: "Post thread" }).click();
      await snap("errors");
    },
  ),
  community(
    "thread",
    "A thread on a spot",
    AOIFE,
    ({ world }) => world.thread.path,
    async ({ page, touch, snap }) => {
      await page.getByRole("button", { name: /^Following/ }).click();
      await snap("follow-menu");
      await page.keyboard.press("Escape");
      const message = (words: string) =>
        page.locator('article[id^="m-"]').filter({ hasText: words });
      /** A message's tools come to a pointer over it, or a finger held on it. */
      const tools = async (words: string) => {
        const one = message(words);
        await one.scrollIntoViewIfNeeded();
        if (touch) {
          await one.dispatchEvent("pointerdown", { pointerType: "touch" });
          await expect(
            one.getByRole("toolbar", { name: "Message actions" }),
          ).toHaveCSS("opacity", "1");
          await one.dispatchEvent("pointerup", { pointerType: "touch" });
        } else await one.hover();
        return one;
      };
      const theirs = await tools("mussel beds");
      await snap("message-tools");
      await theirs.getByRole("button", { name: "Add a reaction" }).click();
      await snap("reactions");
      await page.keyboard.press("Escape");
      await (
        await tools("mussel beds")
      )
        .getByRole("button", { name: "Report" })
        .click();
      await snap("report");
      await page.keyboard.press("Escape");
      const mine = await tools("Saturday it is");
      await mine.getByRole("button", { name: "Edit", exact: true }).click();
      await snap("editing");
      await page.keyboard.press("Escape");
      await (
        await tools("either side of low")
      )
        .getByRole("button", { name: "Reply to this message" })
        .click();
      await snap("replying");
    },
  ),
  community(
    "thread-signed-out",
    "A thread, signed out",
    undefined,
    ({ world }) => world.thread.path,
  ),
  community(
    "thread-staff",
    "A thread, for the site's team",
    STAFF,
    ({ world }) => world.thread.path,
    async ({ page, snap }) => {
      const more = page.getByRole("button", { name: "More", exact: true });
      const item = (name: string) =>
        page
          .getByRole("group", { name: "Thread actions" })
          .getByRole("button", { name });
      await more.click();
      await snap("actions");
      await item("Lock…").click();
      await snap("lock-dialog");
      await page.keyboard.press("Escape");
      await more.click();
      await item("Remove thread…").click();
      await snap("remove-dialog");
    },
  ),
  community(
    "thread-locked",
    "A locked thread",
    AOIFE,
    ({ world }) => world.locked.path,
  ),
  community(
    "thread-missing",
    "A thread that is not there",
    AOIFE,
    "/community/t/0000000000000000",
  ),
  community("following", "What I follow", AOIFE, "/community/following"),
  community("rules", "House rules", AOIFE, "/community/rules"),
  community(
    "profile-staff",
    "A member, for the site's team",
    STAFF,
    `/community/u/${CIAN}`,
    async ({ page, snap }) => {
      await page.getByRole("button", { name: "Suspend…" }).click();
      await snap("suspend-dialog");
    },
  ),
  community("mentions", "My mentions", AOIFE, "/community/mentions"),
  community("mentions-none", "No mentions yet", CIAN, "/community/mentions"),
  community(
    "notifications",
    "My notifications",
    AOIFE,
    "/community/notifications",
  ),
  community(
    "members-only",
    "A member's page, signed out",
    undefined,
    "/community/following",
  ),
  community(
    "profile-own",
    "My profile",
    AOIFE,
    "/community/u/me",
    async ({ page, snap }) => {
      await page.getByRole("button", { name: "Edit profile" }).click();
      await snap("editing", { full: true });
    },
  ),
  community("profile", "Somebody's profile", AOIFE, `/community/u/${CIAN}`),
  community(
    "not-found",
    "A community page that is not there",
    AOIFE,
    "/community/no/such/page",
  ),
];

export const SCREENS: readonly Screen[] = [
  ...LANDING,
  ...FINDER,
  ...CHART,
  ...SPOT,
  ...OTHER,
  ...RIDERS,
  ...MARKET,
  ...COMMUNITY,
];
