import {
  expect,
  test as base,
  type Locator,
  type Page,
} from "@playwright/test";
import { SAMPLE_CLOCK } from "./columns";
import { irishDate } from "../src/strip";

/**
 * Every e2e test runs at `SAMPLE_CLOCK` unless it says otherwise.
 *
 * The site under test is served a calendar frozen in September 2026 (see
 * scripts/sample-weather.mjs), and almost everything the dock draws is a
 * statement about now: which runs have expired, which are stale, where the Now
 * line falls, and which column the scrubber opens on. A spec left on the wall
 * clock therefore asserts something different every day it is run, and in 2027
 * it asserts nothing at all — every run has expired and the page says so.
 *
 * Pinning it in a fixture rather than in each spec means a new spec is
 * time-independent by default: there is no line to forget. A test that needs
 * another moment simply calls `page.clock.setFixedTime` or `page.clock.install`
 * itself, which replaces this one — the clock replays its log in order, so the
 * last word wins.
 */
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    await page.clock.setFixedTime(SAMPLE_CLOCK);
    // What the community's specs leave at the spots stands on no other map.
    await page.route(/\/api\/events\?/, (route) =>
      route.fulfill({ json: { events: [] } }),
    );
    await page.route(/\/api\/lost-found\/map/, (route) =>
      route.fulfill({ json: { reports: [] } }),
    );
    await use(page);
  },
});

/** Where the map keeps a visitor's stars and the spots they chose (shared/web/favourites). */
export const SPOTS_KEY = "wingfoil.spots.v1";

/**
 * Store `id` as the spot this visitor chose before, as the map's favourites
 * do. It opens nothing: the finder's own list is what it changes. The store
 * is written before the page's own scripts, and only while it is empty: a
 * spec that stars or reloads keeps what the page wrote.
 */
export async function rememberSpot(page: Page, id = "brandon") {
  await page.addInitScript(
    ([key, id]) => {
      if (localStorage.getItem(key) !== null) return;
      localStorage.setItem(
        key,
        JSON.stringify({
          starred: [],
          visits: { [id]: { id, count: 1, last: 1 } },
        }),
      );
    },
    [SPOTS_KEY, id] as const,
  );
}

/** The full chart's day and hour (src/ChartTime.tsx): all there is at its foot. */
export const chartTime = (page: Page) => page.locator("[data-chart-time]");

/** The chart's hours, every day's, as a slider. */
export const chartHour = (page: Page) =>
  chartTime(page).getByRole("slider", { name: "Hour" });

/** The chart's time in its thumb: "14:00", or "Tue 14:00" on another day. */
export const chartWhen = (page: Page) =>
  chartTime(page).locator("[data-hour-when]");

/** The full chart, up, with its time at its foot. */
export async function openChart(page: Page) {
  await page.goto("/?map");
  await expect(chartTime(page)).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".map-loading")).toHaveCount(0, { timeout: 30000 });
}

/** The chart `by` days on: a press of the day's arrow for each, or, where a
 *  phone's width has no arrows, of the day's name. */
export async function stepDays(page: Page, by: number) {
  const step = chartTime(page).locator(
    `[data-day-step=${by > 0 ? "on" : "back"}]`,
  );
  if (await step.isVisible()) {
    for (let i = 0; i < Math.abs(by); i++) await step.click();
    return;
  }
  const names = chartTime(page).locator("[data-week-day]");
  const at = await names.evaluateAll((all) =>
    all.findIndex((name) => name.classList.contains("is-on")),
  );
  await names.nth(at + by).click({ position: { x: 24, y: 10 } });
}

/** The chart at `time`, one of the forecast's. */
export async function setChartTime(page: Page, time: number) {
  await chartHour(page).fill(String(time));
  await chartHour(page).blur();
  await expect(chartHour(page)).toHaveValue(String(time));
}

/** The keys' zoom on the map, as MapLibre reads them (its keyboard handler). */
const ZOOM_OUT_KEY = { key: "-", code: "Minus", keyCode: 189 };
const ZOOM_IN_KEY = { key: "=", code: "Equal", keyCode: 187 };

/**
 * Zoom the chart a step as the keys do on the map: the full chart has no zoom
 * buttons (a finger pinches, a wheel turns). Sent in the page, one round
 * trip, rather than as a press that waits on a busy renderer.
 */
async function zoomStep(page: Page, key: typeof ZOOM_OUT_KEY) {
  await page.locator(".maplibregl-canvas").evaluate((chart, key) => {
    chart.dispatchEvent(
      new KeyboardEvent("keydown", { ...key, bubbles: true }),
    );
  }, key);
}

/** Zoom the chart out a step, as "−" on the map does. */
export const zoomOutOnce = (page: Page) => zoomStep(page, ZOOM_OUT_KEY);

/** Zoom the chart in a step, as "+" on the map does. */
export const zoomInOnce = (page: Page) => zoomStep(page, ZOOM_IN_KEY);

/** Where the chart is centred, which it keeps on the device (src/lastView.ts). */
const chartCentre = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("wingfoil.map.centre.v1") ?? "null") as {
        lat: number;
        lon: number;
      } | null,
  );

/**
 * The full chart moved in to `zoom` over a place, as the keys and a drag move
 * it. For a page with reduced motion, whose camera never glides.
 */
export async function chartTo(
  page: Page,
  [lat, lon]: readonly [number, number],
  zoom: number,
) {
  const mercator = (lat: number) =>
    (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  const canvas = page.locator(".maplibregl-canvas");
  const box = (await canvas.boundingBox())!;
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const settled = async (was: unknown) => {
    await expect
      .poll(async () => JSON.stringify(await chartCentre(page)))
      .not.toBe(JSON.stringify(was));
    return (await chartCentre(page))!;
  };
  // A step in is to a whole zoom. A drag of 200 px then says which.
  await zoomInOnce(page);
  await page.waitForTimeout(600);
  const drag = async (dx: number, dy: number) => {
    const was = await chartCentre(page);
    await page.mouse.move(middle.x, middle.y);
    await page.mouse.down();
    await page.mouse.move(middle.x + dx / 2, middle.y + dy / 2);
    await page.mouse.move(middle.x + dx, middle.y + dy);
    // Held still, so it is not thrown.
    await page.waitForTimeout(200);
    await page.mouse.up();
    return settled(was);
  };
  const from = await drag(-100, 0);
  const to = await drag(-100, 0);
  // The first few pixels of a drag only start it.
  let at = Math.round(Math.log2((360 * 100) / (to.lon - from.lon) / 512));
  let centre = to;
  const perDegree = () => (512 * 2 ** at) / 360;
  const off = () => ({
    x: (lon - centre.lon) * perDegree(),
    y: (mercator(centre.lat) - mercator(lat)) * perDegree(),
  });
  const clamp = (n: number, by: number) => Math.max(-by, Math.min(by, n));
  for (let step = 0; step < 40; step++) {
    const { x, y } = off();
    if (Math.hypot(x, y) > 8) {
      const [dx, dy] = [
        clamp(-x, box.width * 0.35),
        clamp(-y, box.height * 0.3),
      ];
      // Past what a drag takes to start, however small the move.
      centre = await drag(dx, dy);
    } else if (at < zoom) {
      await zoomInOnce(page);
      at++;
      await page.waitForTimeout(400);
    } else return;
  }
  throw new Error("the chart never came to the place");
}

/**
 * Change the stored rider in the page and say so, as Settings does.
 */
export async function setRider(page: Page, rider: Record<string, unknown>) {
  await page.evaluate((rider) => {
    const key = "force5.prefs.v1";
    const prefs = JSON.parse(localStorage.getItem(key) ?? "{}");
    localStorage.setItem(
      key,
      // Written as the current shape, so a rating of the rider's own is read.
      JSON.stringify({
        version: 3,
        ...prefs,
        rider: { ...prefs.rider, ...rider },
      }),
    );
    dispatchEvent(new CustomEvent("wingfoil:prefs", { detail: "device" }));
  }, rider);
}

export { expect } from "@playwright/test";
export type { Locator, Page } from "@playwright/test";

/**
 * Wait until the page draws at frame rate: the longest of ten frames under
 * 50 ms. For a gesture that is judged on timing — a double-click inside the
 * map's single-click wait, a camera said to be at rest because two readings
 * a quarter-second apart agree — right after load, while the page is still
 * reading every model's manifest and placing every riding place's marker.
 */
export async function steadyFrames(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            new Promise<number>((resolve) => {
              const times: number[] = [];
              const tick = (time: number) => {
                times.push(time);
                if (times.length < 11) requestAnimationFrame(tick);
                else
                  resolve(
                    Math.max(...times.slice(1).map((t, i) => t - times[i])),
                  );
              };
              requestAnimationFrame(tick);
            }),
        ),
      { timeout: 30000 },
    )
    .toBeLessThan(50);
}

/** The setting open beside the list (src/SettingsParts.tsx), a part of the account over the map. */
export const settingsPage = (page: Page) => page.locator("[data-settings]");

/** The list down the side of an account or of Help (ui/ListPage.tsx), by its title. */
export const partList = (page: Page, title: "Your account" | "Help") =>
  page.getByRole("navigation", { name: title, exact: true });

/** The part open beside it. */
export const openPart = (page: Page) => page.locator("[data-part]");

/** Show one part of a page with a list, already open: by its row in the list, which is the page before it on a phone. */
async function showPart(
  page: Page,
  title: "Your account" | "Help",
  name: string,
) {
  const list = partList(page, title);
  const back = page.locator("[data-part] [data-back]");
  await expect(list.or(back).first()).toBeVisible({ timeout: 30000 });
  if (await back.count()) await back.click();
  await list
    .locator("a")
    .filter({ has: page.getByText(name, { exact: true }) })
    .click();
  await expect(
    openPart(page).getByRole("heading", { level: 1, name, exact: true }),
  ).toBeVisible();
}

/** The settings, by their names in the account's list. */
export type SettingsPart =
  | "Look and weight"
  | "Units"
  | "Forecast"
  | "Wind strength"
  | "Wind direction"
  | "Riding upwind"
  | "Notifications"
  | "Privacy";

/** Show one setting, with the account already open. */
export const settingsPart = (page: Page, name: SettingsPart) =>
  showPart(page, "Your account", name);

/** Show one part of Help, already open ("Water depth", "Sources & credits"). */
export const helpPart = (page: Page, name: string) =>
  showPart(page, "Help", name);

/** Open the account from the site menu, at one setting. */
export async function openSetting(page: Page, name: SettingsPart) {
  await openMenu(page);
  await siteRow(page, "Your account").click();
  await settingsPart(page, name);
}

/** Leave Settings for the map under it: what was set is kept already. */
export async function closeSettings(page: Page) {
  await page.keyboard.press("Escape");
  await expect(openPart(page)).toHaveCount(0);
}

/**
 * A row's list in Settings, by the row's name ("Wind speed", "Wave height",
 * "Hours", "Model", "Wave model"): each is the platform's own list behind
 * the answer's name (ui/SettingRows.tsx `SettingChoice`).
 */
export const settingChoice = (page: Page, name: string) =>
  settingsPage(page).getByRole("combobox", { name, exact: true });

/** Settings' wind units, by their name in the list ("Knots", "m/s", "Force"…). */
export async function chooseUnits(page: Page, label: string) {
  await settingsPart(page, "Units");
  await settingChoice(page, "Wind speed").selectOption({ label });
}

/**
 * What the site menu leads to over the chart: the settings, in the account;
 * Help, where the map is explained and the tour starts; and the layers, which
 * are the chart's own Layers sheet (src/LayersSheet.tsx) rather than a row.
 */
export type ChartTool = "Settings" | "Layers" | "Help" | "Take the tour";

/**
 * The site's navigation, the same on every page (force5/src/siteNav.ts
 * siteNavGroups): the forecast, what riders share, then the account and Help,
 * with every section switched on in this suite's build.
 */
export const SITE_ROWS = [
  "Spot finder",
  "Chart",
  "Community",
  "Add a webcam",
  "Lost and found",
  "Marketplace",
  "Leaderboards",
  "Your account",
  "Help",
];

/**
 * The rows as their links read: a section in preview says "Preview" at its
 * end, for the eye only (the accessible names are the rows' own).
 */
export const SITE_ROW_TEXTS = SITE_ROWS.map(
  (name) => new RegExp(`^${name}(Preview)?$`),
);

/** A row's words without what is said for the eye only. */
export const rowName = (text: string) => text.replace(/Preview$/, "");

/** The site's navigation in the open menu: the same on every page. */
export const siteNav = (page: Page) =>
  page.getByRole("navigation", { name: "Site" });

/** A row of the site's navigation, by its name. */
export const siteRow = (page: Page, name: string) =>
  siteNav(page).getByRole("link", { name, exact: true });

/**
 * Open the site menu, a drawer from the right (force5/src/SiteMenu.tsx), and
 * wait for it to finish sliding in, so what is measured in it holds still.
 */
export async function openMenu(page: Page) {
  const menu = page.getByRole("button", { name: "Site menu" });
  if ((await menu.getAttribute("aria-expanded")) !== "true") await menu.click();
  const drawer = page.getByRole("dialog", { name: "Site menu" });
  await expect(drawer).toBeVisible();
  const width = page.viewportSize()!.width;
  await expect
    .poll(
      async () => {
        const box = await drawer.boundingBox();
        return box && Math.round(box.x + box.width);
      },
      { timeout: 15000 },
    )
    .toBe(width);
  return drawer;
}

/** The full chart's Layers button, at its top right beside the menu. */
export const layersButton = (page: Page) =>
  page
    .locator("[data-chart-tools]")
    .getByRole("button", { name: "Layers", exact: true });

/** The chart's Layers sheet (src/LayersSheet.tsx), while it is open. */
export const layersSheet = (page: Page) =>
  page.getByRole("dialog", { name: "Layers", exact: true });

/** Open the Layers sheet, from the Layers button, if it is not open. */
export async function openLayers(page: Page) {
  if (!(await layersSheet(page).isVisible())) await layersButton(page).click();
  await expect(layersSheet(page)).toBeVisible();
}

/**
 * Pull a phone's sheet down by its handle, as a finger does, and let go. Real
 * touches, through the browser's own input: `by` pixels down from the handle,
 * or from `at`.
 */
export async function pullSheet(
  page: Page,
  sheet: Locator,
  { by = 300, at }: { by?: number; at?: { x: number; y: number } } = {},
) {
  // Once it has risen into place.
  await sheet.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)),
  );
  const box = (await sheet.boundingBox())!;
  const { x, y } = at ?? { x: box.x + box.width / 2, y: box.y + 10 };
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", down = 0) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y: y + down }],
    });
  await touch("touchStart");
  for (let step = 1; step <= 10; step++)
    await touch("touchMove", (by * step) / 10);
  // Held still, so that how far it came is what counts and not a flick.
  await page.waitForTimeout(150);
  await touch("touchMove", by);
  await touch("touchEnd");
  await cdp.detach();
}

/**
 * Shut the Layers sheet, if it is open: on its close button, or on a phone,
 * where it has a handle instead, with Escape.
 */
export async function closeLayers(page: Page) {
  const sheet = layersSheet(page);
  if (await sheet.isVisible()) {
    if (page.viewportSize()!.width < 640) await page.keyboard.press("Escape");
    else
      await sheet.getByRole("button", { name: "Close", exact: true }).click();
  }
  await expect(sheet).toHaveCount(0);
}

/**
 * Open the layers, the map's information, Settings or the tour as a rider
 * does: the layers from the Layers button, the rest from the site menu.
 */
export async function openFromMenu(page: Page, name: ChartTool) {
  if (name === "Layers") return openLayers(page);
  await openMenu(page);
  if (name === "Settings") {
    await siteRow(page, "Your account").click();
    await settingsPart(page, "Wind strength");
    return;
  }
  await siteRow(page, "Help").click();
  await expect(partList(page, "Help")).toBeVisible();
  if (name === "Take the tour")
    await partList(page, "Help").getByRole("link", { name }).click();
}

/**
 * A layer's switch in the open Layers sheet, by its name: each is a switch
 * at the right of its row, its state in `aria-checked`.
 */
export const layerTile = (page: Page, name: string) =>
  layersSheet(page).getByRole("switch", { name, exact: true });

/** A choice from a few in the open Layers sheet, by its row's name. */
export const layerChoice = (
  page: Page,
  name: "Wind model" | "Wave model" | "Satellite photo",
) => layersSheet(page).getByRole("combobox", { name, exact: true });

/**
 * Turn a layer on or off, as `check()` and `uncheck()` did a checkbox:
 * pressed only if it is not already as asked, and then it must be. The
 * sheet is shut again after, the chart in reach.
 */
export async function setLayer(page: Page, name: string, on: boolean) {
  await openLayers(page);
  const tile = layerTile(page, name);
  if ((await tile.getAttribute("aria-checked")) !== String(on))
    await tile.click();
  await expect(tile).toHaveAttribute("aria-checked", String(on));
  await closeLayers(page);
}

/**
 * The satellite photo under the chart, in the Layers sheet: none, or the
 * high tide's or the low tide's. The sheet is shut again after.
 */
export async function setSatellite(
  page: Page,
  option: "Off" | "High tide" | "Low tide",
) {
  await openLayers(page);
  const choice = layerChoice(page, "Satellite photo");
  await choice.selectOption({ label: option });
  await expect(choice.locator("option:checked")).toHaveText(option);
  await closeLayers(page);
}

/**
 * Where the map's one field is kept (force5/src/mapField.ts), "none" (the
 * plain map) too.
 */
export const FIELD_KEY = "wingfoil.map.field.v2";
/** Where it was kept before Tide had a chip, its "none" the shallows glowing. */
export const OLD_FIELD_KEY = "wingfoil.map.field.v1";
/** The full chart's own field (force5/src/mapField.ts), Wind by default. */
export const CHART_FIELD_KEY = "wingfoil.chart.field.v1";

/** A field chip's name. */
export type FieldName = "Wind" | "Waves" | "Weather" | "Tide";

/** The finder's map dock (src/MapDock.tsx): the hours, the legend, and the fields' one round button. */
export const mapDock = (page: Page) => page.locator(".map-dock");

/** The fields' one round button over the right end of the hours, which says the field that is on. */
export const fieldsButton = (page: Page) =>
  mapDock(page).locator("[data-map-fold]");

/**
 * At every width the fields are one round button over the right end of the
 * hours (src/MapDock.tsx). Press it, and the chips open in its place, one
 * above the other.
 */
export async function openChips(page: Page) {
  const fold = fieldsButton(page);
  await expect(fold).toBeVisible({ timeout: 20000 });
  await fold.click();
  await expect(mapDock(page)).toHaveAttribute("data-folded", "open");
}

/** The dock's group of field chips. */
export const fieldChips = (page: Page) =>
  page.getByRole("group", { name: "Map layer, one at a time" });

/** One of the finder's map's field chips: Wind, Waves, Weather or Tide. */
export const fieldChip = (page: Page, name: FieldName) =>
  fieldChips(page).getByRole("button", { name, exact: true });

/** The map's colours in the full chart's Layers sheet: a field, or Off. */
export const fieldChoice = (page: Page, name: FieldName | "Off") =>
  layersSheet(page)
    .getByRole("group", { name: "Colour the sea by", exact: true })
    .getByRole("button", { name, exact: true });

/**
 * Turn a field on or off: on the finder with its chip, behind the dock's one
 * round button, pressed only if it is not already as asked; on the full chart
 * in its Layers sheet, shut again after. Then it must be as asked.
 */
export async function setField(page: Page, name: FieldName, on: boolean) {
  if (await layersButton(page).isVisible()) {
    await openLayers(page);
    const choice = fieldChoice(page, name);
    if ((await choice.getAttribute("aria-pressed")) !== String(on))
      await (on ? choice : fieldChoice(page, "Off")).click();
    await expect(choice).toHaveAttribute("aria-pressed", String(on));
    await closeLayers(page);
    return;
  }
  // The round button says the field that is on: opened, the chip is pressed,
  // and the chips close again.
  const fold = fieldsButton(page);
  await expect(fold).toBeVisible({ timeout: 20000 });
  const id = name.toLowerCase();
  if (((await fold.getAttribute("data-map-fold")) === id) !== on) {
    await fold.click();
    await fieldChip(page, name).click();
  }
  await expect(fold).toHaveAttribute("data-map-fold", on ? id : "none");
}

/** Settings' list of models: its value is the chosen model's id. */
export const modelChoice = (page: Page) => settingChoice(page, "Model");

/**
 * Ask for a model the map draws and the stars rate, from Settings.
 * Asked, not had: a run that cannot be read leaves the rider on the one they
 * had.
 */
export async function chooseModel(page: Page, id: string) {
  await openSetting(page, "Forecast");
  await modelChoice(page).selectOption(id);
  await closeSettings(page);
}

/**
 * Open the full chart on `model` rather than its own default, ECMWF: the
 * chart's model kept on the device before the page's own scripts run, as a
 * rider who picked it in Layers left it (force5/src/chartModel.ts). For a
 * spec about a model's run on the chart, HARMONIE's hand-over to ECMWF past
 * its end among them. The rider's model, and so the stars, are not touched.
 */
export async function chartModelStored(page: Page, model = "harmonie") {
  await page.addInitScript((model) => {
    const key = "force5.prefs.v1";
    let stored: Record<string, unknown> = {};
    try {
      stored = JSON.parse(localStorage.getItem(key) ?? "{}") ?? {};
    } catch {
      stored = {};
    }
    if (stored.chartModel === undefined)
      localStorage.setItem(
        key,
        JSON.stringify({ ...stored, chartModel: model }),
      );
  }, model);
}

/**
 * Ask for the wind model the full chart draws, in its Layers sheet: the
 * chart's own, apart from the rider's (force5/src/chartModel.ts). Asked, not
 * had: a run that cannot be read leaves the chart on the one it had.
 */
export async function chooseChartModel(page: Page, id: string) {
  await openLayers(page);
  await layerChoice(page, "Wind model").selectOption(id);
  await closeLayers(page);
}

/**
 * Every row of the spot page's graphs switched on before the page loads, the
 * models, the current and the swells among them (they start off,
 * force5/src/prefs.ts `DEFAULT_SPOT_ROWS`), merged into whatever else is
 * stored: for a spec about what those rows draw.
 */
export async function allSpotRows(page: Page) {
  await page.addInitScript(() => {
    const key = "force5.prefs.v1";
    let stored: Record<string, unknown> = {};
    try {
      stored = JSON.parse(localStorage.getItem(key) ?? "{}") ?? {};
    } catch {
      stored = {};
    }
    const on = Object.fromEntries(
      [
        "stars",
        "dir",
        "models",
        "sky",
        "rain",
        "tide",
        "current",
        "wstars",
        "wdir",
        "wmodels",
        "swells",
      ].map((k) => [k, true]),
    );
    localStorage.setItem(key, JSON.stringify({ ...stored, spotRows: on }));
  });
}

/**
 * The spot page opened on its graph, as a rider who chose it finds it: the
 * page opens on the table unless asked (force5/src/prefs.ts `spotView`). For
 * a spec about the graphs.
 */
export async function openOnGraph(page: Page) {
  await page.addInitScript(() => {
    const key = "force5.prefs.v1";
    let stored: Record<string, unknown> = {};
    try {
      stored = JSON.parse(localStorage.getItem(key) ?? "{}") ?? {};
    } catch {
      stored = {};
    }
    // Once: a test that then picks the table keeps it on the next page.
    if (sessionStorage.getItem("e2e.graph")) return;
    sessionStorage.setItem("e2e.graph", "1");
    localStorage.setItem(
      key,
      JSON.stringify({ ...stored, spotHours: "graph" }),
    );
  });
}
