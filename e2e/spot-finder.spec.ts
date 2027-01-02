import {
  expect,
  openChart,
  openMenu,
  type Page,
  SITE_ROW_TEXTS,
  siteNav,
  siteRow,
  SPOTS_KEY,
  test,
  settingsPage,
  openPart,
  settingsPart,
} from "./fixtures";
import { SAMPLE_CLOCK } from "./columns";

/**
 * The spot finder, the home page (src/finder): the rider's places as cards,
 * the best on the day shown first, each with its picture and rose, and the
 * day hour by hour from first light to last; ‹ Today › steps through ten
 * days, and after dark it opens on tomorrow. No timeline, not tied to the
 * chart's time; on a wide screen the chart stands beside it
 * (e2e/home-chart.spec.ts). The heart at the list's head on, the rider's
 * favourites, once they have saved a place; else off, the spots in view, or
 * with no map beside the list every place near the rider.
 */

const DUBLIN = { latitude: 53.35, longitude: -6.26 };
/** The middle of Ireland, with no spot within 30 km. */
const ATHLONE = { latitude: 53.42, longitude: -7.94 };
const LOCATION_KEY = "wingfoil.finder.location.v1";

/**
 * A browser that asks where the rider is and has not been answered: the
 * answer comes when the test calls `window.answerWhere()`.
 */
const unanswered = (page: Page, at: { latitude: number; longitude: number }) =>
  page.addInitScript((at) => {
    const waiting: PositionCallback[] = [];
    const w = window as unknown as { answerWhere: () => void };
    w.answerWhere = () =>
      waiting.splice(0).forEach((ok) =>
        ok({
          coords: { ...at, accuracy: 10 },
          timestamp: Date.now(),
        } as unknown as GeolocationPosition),
      );
    Object.defineProperty(navigator, "geolocation", {
      value: {
        getCurrentPosition: (ok: PositionCallback) => waiting.push(ok),
        watchPosition: () => 0,
        clearWatch: () => {},
      },
    });
  }, at);

/**
 * Half past two in the afternoon, Irish time, on the sample's day: inside
 * HARMONIE's run, with the afternoon's light ahead. The suite's own clock
 * (`SAMPLE_CLOCK`) is that evening, after last light, when today's row is
 * all hours gone and the finder opens on tomorrow.
 */
const AFTERNOON = new Date(SAMPLE_CLOCK.getTime() - 7.5 * 3600000);

/** Star these places before the page's own scripts run. */
const star = (page: Page, ids: string[]) =>
  page.addInitScript(
    ([key, ids]) => {
      if (localStorage.getItem(key) === null)
        localStorage.setItem(key, JSON.stringify({ starred: ids, visits: {} }));
    },
    [SPOTS_KEY, ids] as const,
  );

const finder = (page: Page) => page.locator("[data-spot-finder]");
/** The day the finder shows, and its arrows (src/finder/DaySteps.tsx). */
/** The list's own day and its steps; the map's time line has them too. */
const days = (page: Page) =>
  page.getByRole("group", { name: "Day", exact: true });
const shownDay = (page: Page) =>
  page.locator("[data-spot-finder] [data-finder-day]");
const earlier = (page: Page) =>
  days(page).getByRole("button", { name: "Previous day" });
const later = (page: Page) =>
  days(page).getByRole("button", { name: "Next day" });
/**
 * The hour the chart's pills beside the list stand at, as they say it to a
 * screen reader ("Brandon Bay, Kerry: 13:00 3 stars, …"); null before any.
 */
const mapHour = (page: Page) =>
  page.locator(".spot-marker.lt-pilled").evaluateAll((els) => {
    for (const el of els) {
      const hour = /: (\d\d:\d\d) /.exec(el.getAttribute("aria-label") ?? "");
      if (hour) return hour[1];
    }
    return null;
  });
/** The Irish date of a moment, and of the day after it. */
const irishDate = (time: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin" }).format(
    new Date(time),
  );
const SAMPLE_DAY = irishDate(SAMPLE_CLOCK.getTime());
const SAMPLE_TOMORROW = irishDate(SAMPLE_CLOCK.getTime() + 24 * 3600000);
/** Every card's bars are this day's. */
const barsOn = (page: Page) =>
  page
    .locator("[data-day-bars]")
    .evaluateAll((els) => [
      ...new Set(els.map((el) => el.getAttribute("data-day-bars"))),
    ]);
/**
 * The way the browser is asked where the rider is: the locate button on the
 * map beside the list, or with no map beside it "Use my location" in the
 * filter sheet.
 */
const useMyLocation = async (page: Page) => {
  if (page.viewportSize()!.width >= 1100) {
    await page
      .getByRole("region", { name: "The chart, at the spots on the list" })
      .getByRole("button", { name: "Use my location" })
      .click();
    return;
  }
  // Under that width the map has it too, over the dock; the list follows.
  const map = page.locator('[data-view-switch][data-view="map"]:visible');
  if (await map.count()) await map.click();
  await page
    .locator("[data-narrow-foot]")
    .getByRole("button", { name: "Use my location" })
    .click();
  await toList(page);
};
/** Under the width for the list beside the map: the list, from the map. */
const toList = async (page: Page) => {
  // The switch is one button: List among the buttons floating over the map,
  // Map in the list's top bar. It is drawn only once the finder has its
  // forecast, which can be after the page has loaded. Wait for it before
  // reading which view it offers: read too soon, it is not there, and the
  // list is never opened.
  const button = page.locator("[data-view-switch]:visible");
  await expect(button).toBeVisible({ timeout: 30000 });
  // It names the view that it leads to: "list" while the map is shown.
  if ((await button.getAttribute("data-view")) === "list") await button.click();
  await expect(
    page.locator('[data-view-switch][data-view="map"]:visible'),
  ).toBeVisible();
};
const cards = (page: Page) => page.locator("[data-spot-card]");
/** The block each card's hour is in, on its wind. */
const hoursOn = (page: Page) =>
  cards(page).locator('[data-block][aria-pressed="true"]');
/** The heart at the list's head: on, the favourites; off, the spots in view. */
const heart = (page: Page) =>
  page
    .locator("[data-finder-list]")
    .getByRole("button", { name: "Favourites" });
/** Turn the heart on or off, from whichever it is. */
const setHeart = async (page: Page, on: boolean) => {
  if ((await heart(page).getAttribute("aria-pressed")) !== String(on))
    await heart(page).click();
  await expect(heart(page)).toHaveAttribute("aria-pressed", String(on));
};
/** The top bar's search, a combobox (ui/SpotSearch.tsx). */
const search = (page: Page) =>
  page.getByRole("combobox", { name: "Search spots" });
/** The list's filters, in view under its heading. */
const filters = (page: Page) => page.locator("[data-finder-filters]");
/** The filter button, and the sheet it opens. */
const openFilters = async (page: Page) => {
  await page.locator("[data-finder-filter]").click();
  await expect(page.getByRole("dialog", { name: "Filter" })).toBeVisible();
};

/** The finder up in the afternoon, its places rated. */
async function openFinder(page: Page, path = "/") {
  await page.clock.setFixedTime(AFTERNOON);
  await page.goto(path);
  // Under the width for the map beside the list the map comes first: the
  // list is a switch away.
  if (page.viewportSize()!.width < 1100) await toList(page);
  await expect(finder(page)).toBeVisible({ timeout: 30000 });
}

/** Wait until every card is rated, and say each one's best. */
async function rated(page: Page) {
  await expect
    .poll(
      async () =>
        (await cards(page).evaluateAll((els) =>
          els.every((el) => Number(el.getAttribute("data-best")) >= 0),
        )) && (await cards(page).count()) > 0,
      { timeout: 30000 },
    )
    .toBe(true);
  return cards(page).evaluateAll((els) =>
    els.map((el) => ({
      id: el.getAttribute("data-spot-card")!,
      best: Number(el.getAttribute("data-best")),
      day: Number(el.getAttribute("data-best-day") ?? 99),
    })),
  );
}

/** The best first, the soonest among equals. */
const inOrder = (list: { best: number; day: number }[]) =>
  list.every(
    (x, i) =>
      i === 0 ||
      list[i - 1].best > x.best ||
      (list[i - 1].best === x.best && list[i - 1].day <= x.day),
  );

test.describe("on a desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("opens with the heart on, the favourites the best first, one card a row in a narrow list beside a plain chart", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await star(page, ["brandon", "dollymount", "keel", "tramore"]);
    await openFinder(page);
    await expect(page).toHaveURL(/\/$/);
    await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(4);
    expect(inOrder(await rated(page))).toBe(true);
    // One column, a narrow list (400px), the chart taking the rest.
    const [a, b] = [
      (await cards(page).nth(0).boundingBox())!,
      (await cards(page).nth(1).boundingBox())!,
    ];
    expect(b.x).toBe(a.x);
    expect(b.y).toBeGreaterThan(a.y + a.height);
    expect(a.width).toBeLessThanOrEqual(420);
    const chart = (await page
      .getByRole("region", { name: "The chart, at the spots on the list" })
      .boundingBox())!;
    expect(chart.x).toBeGreaterThan(a.x + a.width);
    expect(chart.width).toBeGreaterThan(900);
    // A card: its picture, its name and county, its best stars and the hours
    // that have them; under them a graph with a column for every
    // hour of light, its wind, its gust and its stars, the hour shown pressed;
    // and the rest of that hour in a line.
    const brandon = cards(page).filter({ hasText: "Brandon Bay" });
    await expect(brandon).toContainText("Co. Kerry");
    await expect(brandon.locator("[data-card-best]")).toHaveText(
      /^\d\d:\d\d–\d\d:\d\d$|^No stars today$/,
    );
    const blocks = brandon.locator("[data-bar='wind'] [data-block]");
    expect(await blocks.count()).toBeGreaterThan(8);
    await expect(blocks.locator("[data-block-stars]")).toHaveCount(
      await blocks.count(),
    );
    await expect(blocks.first().locator("[data-block-wind]")).toHaveText(
      /^\d+$/,
    );
    await expect(blocks.first().locator("[data-block-gust]")).toHaveText(
      /^\d+$/,
    );
    await expect(blocks.first()).toHaveAttribute(
      "aria-label",
      /^\d\d:00, \d+ kn, gusts \d+ kn, from [NESW]+, \d stars?$/,
    );
    await expect(hoursOn(page)).toHaveCount(4);
    await expect(
      brandon.locator('[data-card-reading="weather"]'),
    ).toContainText(/-?\d+°$/);
    expect(errors).toEqual([]);
  });

  test("a press on a card's bars picks that hour on every card", async ({
    page,
  }) => {
    await star(page, ["brandon", "keel"]);
    await openFinder(page);
    await rated(page);
    const tick = (card: number) =>
      hoursOn(page).nth(card).getAttribute("data-block");
    const before = [await tick(0), await tick(1)];
    const bar = cards(page).nth(0).locator('[data-bar="wind"]');
    const box = (await bar.boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.2, box.y + box.height / 2);
    await expect(page.locator("[data-picked-hour]")).toHaveCount(2);
    await expect.poll(() => tick(0)).not.toBe(before[0]);
    expect(await tick(1)).toBe(await tick(0));
    // The arrow keys go on from the block, the focus with them.
    const pressed = await tick(0);
    await hoursOn(page).nth(0).focus();
    await page.keyboard.press("ArrowRight");
    await expect(hoursOn(page).nth(0)).toBeFocused();
    await expect.poll(() => tick(0)).not.toBe(pressed);
    await expect(page).toHaveURL(/\/$/);
  });

  test("the day steps through today and the nine days after it, on every card and the chart", async ({
    page,
  }) => {
    await star(page, ["brandon", "keel", "dollymount"]);
    await openFinder(page);
    await rated(page);
    // In the afternoon it opens on today, the hour now ticked on each card.
    await expect(shownDay(page)).toHaveAttribute("data-finder-day", SAMPLE_DAY);
    await expect(shownDay(page)).toContainText("Today");
    await expect(earlier(page)).toBeDisabled();
    await expect.poll(() => mapHour(page)).toMatch(/^\d\d:00$/);
    expect(await barsOn(page)).toEqual([SAMPLE_DAY]);
    // One on: tomorrow, on every card, at the hour it opens on, which the
    // chart's pills stand at too.
    await later(page).click();
    await expect(shownDay(page)).toHaveAttribute(
      "data-finder-day",
      SAMPLE_TOMORROW,
    );
    await expect(shownDay(page)).toContainText("Tomorrow");
    await expect.poll(() => barsOn(page)).toEqual([SAMPLE_TOMORROW]);
    const opening = await page
      .locator("[data-rose-hour]")
      .first()
      .getAttribute("data-rose-hour");
    expect(opening).toMatch(/^\d\d:00$/);
    await expect.poll(() => mapHour(page)).toBe(opening);
    await expect(hoursOn(page)).toHaveCount(3);
    await expect(earlier(page)).toBeEnabled();
    // A press on the bars picks an hour of tomorrow's, on every card.
    const bar = cards(page).nth(0).locator('[data-bar="wind"]');
    const box = (await bar.boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.15, box.y + box.height / 2);
    await expect(page.locator("[data-picked-hour]")).toHaveCount(3);
    await expect.poll(() => mapHour(page)).toMatch(/^\d\d:00$/);
    await expect.poll(() => mapHour(page)).not.toBe(opening);
    // The arrow keys step it from either button; at the last day its arrow
    // is off and the focus stays in the control.
    await later(page).focus();
    // The sixth day is said as the others are; past it the forecast is less
    // certain, and the day says so with its date.
    const far = page.locator("[data-spot-finder] [data-day-far]");
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
    await expect(shownDay(page)).not.toContainText(/Today|Tomorrow/);
    await expect(far).toHaveCount(0);
    await page.keyboard.press("ArrowRight");
    await expect(far).toHaveText(/^\d+ \w+, less certain$/);
    await expect(hoursOn(page)).toHaveCount(3);
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
    await expect(far).toHaveCount(1);
    await expect(later(page)).toBeDisabled();
    await expect(earlier(page)).toBeFocused();
    await expect(shownDay(page)).not.toContainText(/Today|Tomorrow/);
    await expect.poll(() => mapHour(page)).toMatch(/^\d\d:\d\d$/);
    // Back to today, with Enter on the other arrow and the left key.
    for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowLeft");
    await expect(shownDay(page)).toContainText("Tomorrow");
    await page.keyboard.press("Enter");
    await expect(shownDay(page)).toHaveAttribute("data-finder-day", SAMPLE_DAY);
    await expect(earlier(page)).toBeDisabled();
    await expect(later(page)).toBeFocused();
    await expect(page.locator("[data-picked-hour]")).toHaveCount(0);
  });

  test("after dark it opens on tomorrow, and today ticks no hour it is not", async ({
    page,
  }) => {
    // The suite's own clock: 22:00 Irish summer time, after last light.
    await star(page, ["brandon", "keel"]);
    await page.goto("/");
    await expect(finder(page)).toBeVisible({ timeout: 30000 });
    await rated(page);
    await expect(shownDay(page)).toHaveAttribute(
      "data-finder-day",
      SAMPLE_TOMORROW,
    );
    await expect(shownDay(page)).toContainText("Tomorrow");
    expect(await barsOn(page)).toEqual([SAMPLE_TOMORROW]);
    await expect.poll(() => mapHour(page)).toMatch(/^\d\d:00$/);
    await expect(hoursOn(page)).toHaveCount(2);
    // Back to today: its rows ended at dusk, so no card ticks its last
    // hour for the hour now, and the pills stand at the hour now, nearest.
    await earlier(page).click();
    await expect(shownDay(page)).toContainText("Today");
    await expect.poll(() => barsOn(page)).toEqual([SAMPLE_DAY]);
    await expect(hoursOn(page)).toHaveCount(0);
    await expect.poll(() => mapHour(page)).toBe("22:00");
  });

  test("the hour now is the nearest one, on the cards and the chart's pills", async ({
    page,
  }) => {
    await star(page, ["brandon", "keel"]);
    // 14:59 Irish time: 15:00, not 14:00.
    await page.clock.setFixedTime(new Date(AFTERNOON.getTime() + 29 * 60000));
    await page.goto("/");
    await expect(finder(page)).toBeVisible({ timeout: 30000 });
    await rated(page);
    await expect.poll(() => mapHour(page)).toBe("15:00");
    await expect(hoursOn(page)).toHaveCount(2);
  });

  test("while the places and their hours load, the cards hold their shape and say so", async ({
    page,
  }) => {
    await star(page, ["brandon", "dollymount"]);
    let places!: () => void;
    const placesHeld = new Promise<void>((done) => (places = done));
    await page.route("**/spots.json", async (route) => {
      await placesHeld;
      await route.continue();
    });
    await page.clock.setFixedTime(AFTERNOON);
    await page.goto("/");
    const list = page.locator("[data-finder-list]");
    const ghosts = page.locator("[data-card-skeleton]");
    await expect(ghosts).toHaveCount(2);
    await expect(ghosts.first()).toContainText("Loading the spots…");
    await expect(list).toHaveAttribute("aria-busy", "true");
    const ghost = (await ghosts.first().boundingBox())!;
    places();
    await expect(cards(page)).toHaveCount(2);
    await expect(ghosts).toHaveCount(0);
    const card = (await cards(page).first().boundingBox())!;
    expect(Math.abs(card.y - ghost.y)).toBeLessThan(2);
    expect(Math.abs(card.height - ghost.height)).toBeLessThan(4);
  });

  test("a spot with a webcam has a camera on its picture, and no other has", async ({
    page,
  }) => {
    await star(page, ["kilcrea", "dollymount"]);
    await openFinder(page);
    await expect(cards(page)).toHaveCount(2);
    const camera = page.locator("[data-card-webcam]");
    await expect(camera).toHaveCount(1);
    await expect(
      page
        .locator('[data-spot-card="kilcrea"] [data-card-picture]')
        .getByRole("img", { name: "Webcam" }),
    ).toBeVisible();
  });

  test("a card opens the spot's page, its picture too; the menu's Chart opens the full chart", async ({
    page,
  }) => {
    await star(page, ["brandon", "keel"]);
    await openFinder(page);
    await rated(page);
    // No way from a card to the chart: the chart is the top bar's.
    await expect(
      cards(page).getByRole("button", { name: /on the chart$/ }),
    ).toHaveCount(0);
    const keel = cards(page).filter({ hasText: "Keel Beach" });
    await keel.locator("[data-card-picture]").click();
    await expect(page).toHaveURL(/\/spot\/keel$/);
    await page.goBack();
    await expect(finder(page)).toBeVisible();
    await cards(page)
      .filter({ hasText: "Brandon Bay" })
      .getByText("Co. Kerry")
      .click();
    await expect(page).toHaveURL(/\/spot\/brandon$/);
    await page.goBack();
    await expect(finder(page)).toBeVisible();
    await expect(
      cards(page).getByRole("link", { name: "Brandon Bay" }),
    ).toHaveAttribute("href", "/spot/brandon");
    // No Full chart button on the map beside the list, and no Chart in the
    // top bar: the site menu has Chart.
    await expect(page.getByRole("button", { name: "Full chart" })).toHaveCount(
      0,
    );
    await expect(
      page.locator("[data-top-bar]").getByRole("link", { name: "Chart" }),
    ).toHaveCount(0);
    await openMenu(page);
    await siteRow(page, "Chart").click();
    await expect(page.locator('.workspace[data-chart="full"]')).toBeVisible({
      timeout: 30000,
    });
  });

  test("a card's loupe keeps its own colours: a white rim, never the page's default black", async ({
    page,
  }) => {
    await star(page, ["brandon"]);
    await openFinder(page);
    const rim = cards(page).first().locator("[data-loupe-rim]");
    await expect(rim).toHaveCSS("stroke", "rgb(255, 255, 255)");
  });

  test("the waves in whole feet, and water the sea's waves do not reach says no waves", async ({
    page,
  }) => {
    // GFS-Wave alone: the sample's SWAN run, which the finder would read
    // first, starts a day after the evening this test looks at, and its
    // ECMWF Wave run reads Keel, so Keel would not read as a lough. Read from
    // the models, as the cards are where their own readings are not published.
    for (const pointer of ["readings", "mi-swan", "ecmwf-wave"])
      await page.route(`**/weather/${pointer}.json`, (route) =>
        route.fulfill({ status: 404 }),
      );
    // Keel as a lough: the wave run is read, and does not have it.
    await page.route("**/gfs-wave-*/spots/*.json", async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      for (const key of ["spotSeries", "spotCoverage"])
        if (json[key]) delete json[key].keel;
      await route.fulfill({ response, json });
    });
    await star(page, ["brandon", "keel"]);
    await openFinder(page);
    await rated(page);
    // The sample's one wave run is three days out, three-hourly, its steps
    // at 19:00 and 22:00 Irish time on the evening of that day.
    for (let i = 0; i < 3; i++) await later(page).click();
    const brandon = cards(page).filter({ hasText: "Brandon Bay" });
    const keel = cards(page).filter({ hasText: "Keel Beach" });
    await brandon.locator("[data-block]").last().click();
    await expect(brandon.locator('[data-card-reading="waves"]')).toHaveText(
      /^Waves (\d+(–\d+)?|<1) ft$/,
      { timeout: 30000 },
    );
    await expect(keel.locator('[data-card-reading="waves"]')).toHaveCount(0);
    // The weather is said whatever the sea.
    await expect(keel.locator('[data-card-reading="weather"]')).toContainText(
      /-?\d+°$/,
    );
  });

  test("a card's star unstars it, and the list follows", async ({ page }) => {
    await star(page, ["brandon", "dollymount", "keel"]);
    await openFinder(page);
    await expect(cards(page)).toHaveCount(3);
    await cards(page)
      .filter({ hasText: "Keel" })
      .getByRole("button", { name: "Save Keel Beach" })
      .click();
    await expect(cards(page)).toHaveCount(2);
    await expect(page).toHaveURL(/\/$/);
    const stored = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? "{}"),
      SPOTS_KEY,
    );
    expect(stored.starred).toEqual(["brandon", "dollymount"]);
  });

  test("a first visit, with no favourites, opens with the heart off; on, it says how to have some", async ({
    page,
    context,
  }) => {
    // Under the width for the map beside the list: the map a switch away.
    await page.setViewportSize({ width: 800, height: 900 });
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation(DUBLIN);
    await openFinder(page);
    await expect(finder(page)).toHaveAttribute("data-scope", "near");
    await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
    // Not asked yet: the spots nearest the middle of Ireland and nothing over
    // them, with no distance that is not the rider's.
    await expect(cards(page)).toHaveCount(12, { timeout: 30000 });
    await expect(
      page.getByRole("button", { name: "Use my location" }),
    ).toHaveCount(0);
    await expect(cards(page).filter({ hasText: / km · / })).toHaveCount(0);
    // The page's one heading is for a screen reader, not drawn over the
    // list; the way to every place by county is at the list's foot.
    const heading = page.getByRole("heading", {
      level: 1,
      name: "Wing foil forecast Ireland",
    });
    await expect(heading).toHaveCount(1);
    await expect(heading).toHaveClass(/sr-only/);
    const all = page.locator("[data-finder-all]");
    await expect(
      all.getByRole("link", { name: "All spots by county" }),
    ).toHaveAttribute("href", "/spot");
    // Asked on the rider's word, and the browser said where they are.
    await useMyLocation(page);
    await expect(cards(page).filter({ hasText: "Dollymount" })).toHaveCount(1, {
      timeout: 30000,
    });
    await expect(cards(page).first()).toContainText(/Co\. .*\d+ km/);
    await setHeart(page, true);
    await expect(page.locator("[data-finder-offer]")).toHaveText(
      "You have no favourites yet. Press the heart on a spot to keep it here.",
    );
    // The four nearest, each with its heart to press, and every place below.
    await expect(cards(page)).toHaveCount(4);
    await expect(cards(page).first()).toContainText(/\d+ km/);
    await expect(all).toHaveCount(1);
    await expect(search(page)).toBeVisible();
    // Pressed, it is the one favourite, and the offer has done its work.
    const offered = cards(page).first();
    const name = (await offered.getAttribute("aria-label")) ?? "";
    await offered.getByRole("button", { name: `Save ${name}` }).click();
    await expect(page.locator("[data-finder-offer]")).toHaveCount(0);
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page).first()).toContainText(name);
  });

  test("the heart is in the address: pressed, reloaded, linked to, and kept through the full chart", async ({
    page,
  }) => {
    await star(page, ["brandon", "dollymount"]);
    await openFinder(page);
    // A bare root opens as it always did, the heart on, and names nothing.
    await expect(finder(page)).toHaveAttribute("data-scope", "favourites");
    await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/\/$/);
    await setHeart(page, false);
    await expect(page).toHaveURL(/\/\?tab=near$/);
    await page.reload();
    await expect(finder(page)).toHaveAttribute("data-scope", "near");
    await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
    // Through the full chart and back, the address still names it.
    await openMenu(page);
    await siteRow(page, "Chart").click();
    await expect(page).toHaveURL(/\/\?map$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/\?tab=near$/);
    await expect(finder(page)).toHaveAttribute("data-scope", "near");
    // A link to the favourites opens with the heart on.
    await openFinder(page, "/?tab=favourites");
    await expect(finder(page)).toHaveAttribute("data-scope", "favourites");
    await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(2);
    // So does the old address, sent on to the root.
    await openFinder(page, "/spots?tab=near");
    await expect(page).toHaveURL(/\/\?tab=near$/);
    await expect(finder(page)).toHaveAttribute("data-scope", "near");
  });

  test("the list's head is one row, the day, the heart and the filter, and names the list with no count", async ({
    page,
  }) => {
    await star(page, ["brandon", "dollymount"]);
    await openFinder(page);
    await expect(cards(page)).toHaveCount(2);
    const heading = page.locator("[data-finder-heading]");
    await expect(heading).toHaveText("Favourites");
    await expect(
      page.getByRole("region", { name: "Favourites" }),
    ).toBeVisible();
    // No count anywhere at the head, and no tabs.
    await expect(page.locator("[data-finder-list]")).not.toContainText(
      /\d+ spots?\b(?! in view)/,
    );
    await expect(page.getByRole("group", { name: "Which spots" })).toHaveCount(
      0,
    );
    // ‹ Day ›, the heart, the filter: one row, in that order.
    const [day, love, filter] = [
      (await days(page).boundingBox())!,
      (await heart(page).boundingBox())!,
      (await page.locator("[data-finder-filter]").boundingBox())!,
    ];
    expect(love.x).toBeGreaterThanOrEqual(day.x + day.width);
    expect(filter.x).toBeGreaterThanOrEqual(love.x + love.width);
    const middle = (box: { y: number; height: number }) =>
      box.y + box.height / 2;
    expect(Math.abs(middle(love) - middle(day))).toBeLessThan(4);
    expect(Math.abs(middle(filter) - middle(day))).toBeLessThan(4);
    await setHeart(page, false);
    await expect(heading).toHaveText(/^Spots (in view|near you)$/);
    // On the screen; the filter opens the order, the stars and the model in
    // a sheet.
    await expect(days(page)).toBeInViewport();
    await expect(filters(page)).toBeHidden();
    await openFilters(page);
    await expect(filters(page)).toBeVisible();
    // The sheet shows every filter, not a body folded to its padding under
    // the first heading: on a desktop, and as a sheet at a phone's width.
    const unfolded = () =>
      filters(page).evaluate((el) => {
        const body = el.parentElement!;
        return body.clientHeight >= body.scrollHeight - 1;
      });
    expect(await unfolded()).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await unfolded()).toBe(true);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Done" })
      .click();
    await expect(filters(page)).toBeHidden();
  });

  test("the top bar's search finds a spot by name, from every spot, and chooses it on the map", async ({
    page,
  }) => {
    await star(page, ["brandon", "dollymount"]);
    await openFinder(page);
    await expect(cards(page)).toHaveCount(2);
    // "/" from the page comes to the search.
    await page.keyboard.press("/");
    await expect(search(page)).toBeFocused();
    // With nothing typed, the rider's own spots.
    const results = page.getByRole("listbox", { name: "Spots" });
    await expect(results.getByRole("option")).toHaveText([
      /Brandon Bay/,
      /Dollymount/,
    ]);
    // Filtered at once as it is typed, accents and case let go of, from
    // every spot and not only the tab's, a name's start first.
    await search(page).fill("KEEL");
    await expect(results.getByRole("option").first()).toContainText(
      "Keel Beach",
    );
    await expect(search(page)).toHaveAttribute("aria-expanded", "true");
    // The list behind is the tab's still.
    await expect(cards(page)).toHaveCount(2);
    await search(page).fill("no such place");
    await expect(page.locator("[data-spot-search-none]")).toHaveText(
      "No spots match “no such place”",
    );
    // Escape clears the words, then closes.
    await search(page).press("Escape");
    await expect(search(page)).toHaveValue("");
    await search(page).press("Escape");
    await expect(results).toHaveCount(0);
    // The keys move through the results, and Enter opens the one they are on.
    await search(page).focus();
    await search(page).fill("brand");
    await search(page).press("ArrowDown");
    await search(page).press("ArrowUp");
    const active = await search(page).getAttribute("aria-activedescendant");
    expect(active).toBeTruthy();
    await expect(page.locator(`[id="${active}"]`)).toContainText("Brandon Bay");
    await search(page).press("Enter");
    // The map flies to it, its pill light, and its card is outlined in view;
    // the page stays the finder.
    await expect(
      page.locator('.spot-marker.sel[data-spot-id="brandon"]'),
    ).toHaveCount(1, { timeout: 30000 });
    await expect(
      page.locator('[data-spot-card="brandon"][data-found]'),
    ).toBeInViewport({ timeout: 30000 });
    expect(new URL(page.url()).pathname).toBe("/");
  });

  test("the browser is never asked unasked: only the locate button asks", async ({
    page,
  }) => {
    await unanswered(page, DUBLIN);
    await page.addInitScript(() => {
      const w = window as unknown as { asked: number };
      w.asked = 0;
      const geo = navigator.geolocation;
      const ask = geo.getCurrentPosition.bind(geo);
      geo.getCurrentPosition = (...args) => {
        w.asked++;
        ask(...args);
      };
    });
    const asked = () =>
      page.evaluate(() => (window as unknown as { asked: number }).asked);
    await openFinder(page);
    await expect(finder(page)).toHaveAttribute("data-scope", "near");
    await expect(cards(page)).toHaveCount(12, { timeout: 30000 });
    await setHeart(page, true);
    await setHeart(page, false);
    // No "Use my location" in the filter sheet beside the map: the map has it.
    await openFilters(page);
    await expect(
      page.getByRole("dialog").getByRole("button", { name: "Use my location" }),
    ).toHaveCount(0);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Done" })
      .click();
    expect(await asked()).toBe(0);
    await useMyLocation(page);
    expect(await asked()).toBe(1);
    // With the heart on, the locate button turns it off, for the spots round
    // the rider.
    await setHeart(page, true);
    await useMyLocation(page);
    await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
  });

  test("the list put in order, by its stars, and rated from another model", async ({
    page,
  }) => {
    await star(page, ["tramore", "brandon", "keel", "dollymount"]);
    await openFinder(page);
    await rated(page);
    // The filters are behind the filter button, and the list follows them
    // as they are set.
    await expect(page.locator("[data-finder-filter]")).not.toHaveAttribute(
      "data-narrowed",
    );
    await openFilters(page);
    const order = filters(page).getByRole("group", { name: "Order" });
    // A to Z.
    await order.getByRole("button", { name: "A to Z" }).click();
    await expect(order.getByRole("button", { name: "A to Z" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const names = await cards(page).evaluateAll((els) =>
      els.map((el) => el.querySelector("h3")?.textContent?.trim() ?? ""),
    );
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    // Nearest needs the rider's place, which this browser has not given.
    await expect(order.getByRole("button")).toHaveText([
      "Best first",
      "A to Z",
    ]);
    // Only the places with five stars on the day shown, or a line saying
    // there are none.
    const stars = filters(page).getByRole("group", { name: "Stars today" });
    await stars.getByRole("button", { name: "5 stars" }).click();
    await expect(
      stars.getByRole("button", { name: "5 stars" }),
    ).toHaveAttribute("aria-pressed", "true");
    const best = await cards(page).evaluateAll((els) =>
      els.map((el) => Number(el.getAttribute("data-best"))),
    );
    if (best.length) expect(best.every((n) => n === 5)).toBe(true);
    else
      await expect(page.locator("[data-finder-empty]")).toHaveText(
        "No spot on this list has 5 stars today.",
      );
    // The button says the list is narrowed; Clear puts the order and the
    // stars back.
    await expect(page.locator("[data-finder-filter]")).toHaveAttribute(
      "data-narrowed",
      "true",
    );
    await page.locator("[data-finder-clear]").click();
    await expect(
      order.getByRole("button", { name: "Best first" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      stars.getByRole("button", { name: "Any stars" }),
    ).toHaveAttribute("aria-pressed", "true");
    // The model: the rider's own, kept, as the spot page sets it.
    await filters(page)
      .getByRole("combobox", { name: "Forecast model for the stars" })
      .selectOption({ label: "ECMWF" });
    await expect
      .poll(() =>
        page.evaluate(() => localStorage.getItem("force5.prefs.v1") ?? ""),
      )
      .toContain("ecmwf");
  });

  test("a first visit with the location refused lists the spots nearest the middle of Ireland, and never asks again", async ({
    page,
  }) => {
    // Under the width for the map beside the list: the map a switch away.
    await page.setViewportSize({ width: 800, height: 900 });
    // No permission: the browser says no, once asked.
    await openFinder(page);
    await expect(finder(page)).toHaveAttribute("data-scope", "near");
    await expect(cards(page)).toHaveCount(12, { timeout: 30000 });
    await useMyLocation(page);
    await expect(page.locator("[data-finder-empty]")).toHaveCount(0);
    // No distance from a place the rider is not at.
    await expect(cards(page).filter({ hasText: / km · / })).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate((key) => localStorage.getItem(key), LOCATION_KEY),
      )
      .toBe(JSON.stringify({ refused: true }));
    // Back again: the same list, and the browser is not asked.
    await page.addInitScript(() => {
      const w = window as unknown as { asked: number };
      w.asked = 0;
      const geo = navigator.geolocation;
      const ask = geo.getCurrentPosition.bind(geo);
      geo.getCurrentPosition = (...args) => {
        w.asked++;
        ask(...args);
      };
    });
    await page.reload();
    await expect(cards(page)).toHaveCount(12, { timeout: 30000 });
    expect(
      await page.evaluate(() => (window as unknown as { asked: number }).asked),
    ).toBe(0);
  });

  test("while the browser is asked, says so; the rider's answer lists the spots round them", async ({
    page,
  }) => {
    await unanswered(page, DUBLIN);
    await openFinder(page);
    await useMyLocation(page);
    await expect(page.locator("[data-finder-empty]")).toHaveText(
      "Finding spots nearby…",
    );
    await expect(cards(page)).toHaveCount(0);
    await page.evaluate(() =>
      (window as unknown as { answerWhere: () => void }).answerWhere(),
    );
    await expect(cards(page).filter({ hasText: "Dollymount" })).toHaveCount(1, {
      timeout: 30000,
    });
    await expect(page.locator("[data-finder-empty]")).toHaveCount(0);
  });

  test("a browser that never answers: after a few seconds, the spots on the map", async ({
    page,
  }) => {
    // Under the width for the map beside the list: the map a switch away.
    await page.setViewportSize({ width: 800, height: 900 });
    await unanswered(page, DUBLIN);
    await openFinder(page);
    await useMyLocation(page);
    await expect(page.locator("[data-finder-empty]")).toHaveText(
      "Finding spots nearby…",
    );
    // Under this width too the list is the map's spots, the heart off.
    await expect
      .poll(() => cards(page).count(), { timeout: 30000 })
      .toBeGreaterThan(0);
    // A late answer still brings the spots round the rider.
    await page.evaluate(() =>
      (window as unknown as { answerWhere: () => void }).answerWhere(),
    );
    await expect(cards(page).filter({ hasText: "Dollymount" })).toHaveCount(1, {
      timeout: 30000,
    });
  });

  test("a rider with nothing within 30 km has the map round them and the nearest spots", async ({
    page,
    context,
  }) => {
    // Under the width for the map beside the list: the map a switch away.
    await page.setViewportSize({ width: 800, height: 900 });
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation(ATHLONE);
    await openFinder(page);
    await useMyLocation(page);
    // The list is the map's, and the map opens round them and the few
    // nearest spots: never empty.
    await expect
      .poll(() => cards(page).count(), { timeout: 30000 })
      .toBeGreaterThan(0);
    expect(await cards(page).count()).toBeLessThanOrEqual(30);
  });

  test("with favourites, opens on them and does not ask where the rider is", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { asked: number };
      w.asked = 0;
      Object.defineProperty(navigator, "geolocation", {
        value: {
          getCurrentPosition: () => w.asked++,
          watchPosition: () => 0,
          clearWatch: () => {},
        },
      });
    });
    await star(page, ["brandon"]);
    await openFinder(page);
    await expect(finder(page)).toHaveAttribute("data-scope", "favourites");
    await expect(cards(page)).toHaveCount(1);
    expect(
      await page.evaluate(() => (window as unknown as { asked: number }).asked),
    ).toBe(0);
  });

  test("the locate button lists the spots round the rider, close in the nearest the map's middle first", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation(DUBLIN);
    await star(page, ["brandon"]);
    await openFinder(page);
    await setHeart(page, false);
    await expect(finder(page)).toHaveAttribute("data-scope", "near");
    await useMyLocation(page);
    // Dublin's beaches, and not Brandon, the far side of the country.
    await expect(cards(page).filter({ hasText: "Dollymount" })).toHaveCount(1, {
      timeout: 30000,
    });
    await expect(cards(page).filter({ hasText: "Brandon" })).toHaveCount(0);
    expect(await cards(page).count()).toBeGreaterThan(3);
    // The map opens round the rider, under 120 km across: the list is the
    // nearest its middle first, which is the rider, whatever their stars.
    await rated(page);
    await expect(cards(page).first()).toContainText(/Co\. .*\d+ km/);
    // Once the map has come to rest round them.
    const nearestFirst = async () => {
      const km = await cards(page)
        .locator("[data-km]")
        .evaluateAll((els) =>
          els.map((el) => Number(/\d+/.exec(el.textContent ?? "")?.[0] ?? 0)),
        );
      return km.length > 3 && km.every((d, i) => !i || d >= km[i - 1] - 1);
    };
    await expect.poll(nearestFirst, { timeout: 15000 }).toBe(true);
    const kept = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("wingfoil.finder.location.v1") ?? "{}"),
    );
    expect(kept.at.lat).toBeCloseTo(DUBLIN.latitude, 3);
  });

  test("nearby, refused, looks round where the chart was, and never asks again", async ({
    page,
  }) => {
    // Under the width for the map beside the list: the map a switch away.
    await page.setViewportSize({ width: 800, height: 900 });
    await star(page, ["brandon"]);
    // No permission: the browser says no.
    await page.addInitScript(() =>
      localStorage.setItem(
        "wingfoil.map.centre.v1",
        JSON.stringify({ lat: 53.35, lon: -6.2 }),
      ),
    );
    await openFinder(page);
    await setHeart(page, false);
    await useMyLocation(page);
    await expect(cards(page).filter({ hasText: "Dollymount" })).toHaveCount(1, {
      timeout: 30000,
    });
    await expect
      .poll(() =>
        page.evaluate(() =>
          localStorage.getItem("wingfoil.finder.location.v1"),
        ),
      )
      .toBe(JSON.stringify({ refused: true }));
  });

  test("a card says the tide's next turn, and nothing where no tide is known", async ({
    page,
  }) => {
    // Brandon's station has published turns today; Keel has none.
    const day = AFTERNOON.toISOString().slice(0, 10);
    const events = [
      { time: `${day}T09:10:00Z`, kind: "low", height: 0.8 },
      { time: `${day}T15:25:00Z`, kind: "high", height: 3.6 },
      { time: `${day}T21:40:00Z`, kind: "low", height: 0.9 },
    ];
    await page.route("**/marine/tides.json", (route) =>
      route.fulfill({
        json: {
          schemaVersion: 1,
          kind: "tide",
          stations: [{ id: "Fenit", name: "Fenit", lat: 52.27, lon: -9.86 }],
          spots: {
            brandon: { station: "Fenit", distanceKm: 10.9 },
            keel: { station: null, distanceKm: 60, reason: "Too far." },
          },
        },
      }),
    );
    await page.route("**/marine/tides/Fenit.json", (route) =>
      route.fulfill({
        json: {
          stepMinutes: 30,
          from: `${day}T00:00:00Z`,
          to: `${day}T23:30:00Z`,
          datum: "LAT",
          curve: Array.from({ length: 48 }, () => 2),
          events,
        },
      }),
    );
    await star(page, ["brandon", "keel"]);
    await openFinder(page);
    const brandon = cards(page).filter({ hasText: "Brandon Bay" });
    const keel = cards(page).filter({ hasText: "Keel Beach" });
    await rated(page);
    await expect(brandon.locator('[data-bar="wind"]')).toBeVisible();
    await expect(brandon.locator('[data-card-reading="tide"]')).toHaveText(
      /^(High|Low) tide \d\d:\d\d$/,
    );
    await expect(keel.locator('[data-card-reading="tide"]')).toHaveCount(0);
  });

  test("is in the site menu, the home page, and the chart is in its menu", async ({
    page,
  }) => {
    await openChart(page);
    await page.getByRole("button", { name: "Site menu" }).click();
    const row = siteRow(page, "Spot finder");
    await expect(row).toHaveAttribute("href", "/");
    await page.evaluate(() => ((window as { stayed?: boolean }).stayed = true));
    // First in the navigation, over the chart, with Help last.
    const chart = (await siteRow(page, "Chart").boundingBox())!;
    const help = (await siteRow(page, "Help").boundingBox())!;
    const box = (await row.boundingBox())!;
    expect(box.y).toBeLessThan(chart.y);
    expect(chart.y).toBeLessThan(help.y);
    await row.click();
    await expect(page).toHaveURL(/\/$/);
    await expect(finder(page)).toBeVisible();
    // No page load: the chart's own data, and its lights, wait behind it.
    expect(
      await page.evaluate(() => (window as { stayed?: boolean }).stayed),
    ).toBe(true);
    // The finder's menu: the same navigation, the finder marked as the page.
    await page.getByRole("button", { name: "Site menu" }).click();
    await expect(siteRow(page, "Spot finder")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(siteRow(page, "Your account")).toBeVisible();
    await siteRow(page, "Chart").click();
    await expect(page).toHaveURL(/\/\?map$/);
    await expect(page.locator("[data-chart-time]")).toBeVisible();
    expect(
      await page.evaluate(() => (window as { stayed?: boolean }).stayed),
    ).toBe(true);
    // The account from the finder opens over it, with no page load.
    await page.goBack();
    await expect(finder(page)).toBeVisible();
    await page.getByRole("button", { name: "Site menu" }).click();
    await siteRow(page, "Your account").click();
    await settingsPart(page, "Wind strength");
    await expect(page).toHaveURL(/\/settings#wind$/);
    expect(
      await page.evaluate(() => (window as { stayed?: boolean }).stayed),
    ).toBe(true);
  });

  test("the spot page's menu is the same navigation, the finder and the account in it", async ({
    page,
  }) => {
    await page.goto("/spot/brandon");
    await page.getByRole("button", { name: "Site menu" }).click();
    await expect(siteNav(page).getByRole("link")).toHaveText(SITE_ROW_TEXTS);
    // Neither of the menu's pages is this one, and it has no tools of its own:
    // and no group: light, dark or auto is a setting.
    await expect(siteNav(page).locator('[aria-current="page"]')).toHaveCount(0);
    await expect(
      page.getByRole("dialog", { name: "Site menu" }).getByRole("group"),
    ).toHaveCount(0);
    await expect(siteRow(page, "Your account")).toHaveAttribute(
      "href",
      "/account",
    );
    const row = siteRow(page, "Spot finder");
    await expect(row).toHaveAttribute("href", "/");
    await row.click();
    await expect(finder(page)).toBeVisible({ timeout: 30000 });
  });

  test("a setting opened from a spot's page is over the home page", async ({
    page,
  }) => {
    await page.goto("/spot/brandon");
    await page.getByRole("button", { name: "Site menu" }).click();
    await siteRow(page, "Your account").click();
    await settingsPart(page, "Wind strength");
    await expect(page).toHaveURL(/\/settings#wind$/);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/$/);
    await expect(finder(page)).toBeVisible();
  });

  test("an old link to Customise opens Settings", async ({ page }) => {
    await page.goto("/?customise");
    await expect(settingsPage(page)).toBeVisible({
      timeout: 30000,
    });
    await expect(page).toHaveURL(/\/settings$/);
  });

  test("the account from a spot's page over the finder is over the finder too", async ({
    page,
  }) => {
    await star(page, ["brandon"]);
    await openFinder(page);
    await page.evaluate(() => ((window as { stayed?: boolean }).stayed = true));
    // The spot's page, over the finder (src/PagesOverMap.tsx).
    await cards(page).getByRole("link", { name: "Brandon Bay" }).click();
    await expect(page).toHaveURL(/\/spot\/brandon$/);
    await expect(page.locator(".map-under-page")).toHaveCount(1);
    await page.getByRole("button", { name: "Site menu" }).click();
    await siteRow(page, "Your account").click();
    await expect(openPart(page)).toBeVisible();
    await expect(page).toHaveURL(/\/account$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/spot\/brandon$/);
    expect(
      await page.evaluate(() => (window as { stayed?: boolean }).stayed),
    ).toBe(true);
  });

  test("the menu's Chart is always the full chart, and its Spot finder the home page, from a page loaded alone", async ({
    page,
  }) => {
    await page.goto("/spot/brandon");
    await page.getByRole("button", { name: "Site menu" }).click();
    await expect(siteRow(page, "Chart")).toHaveAttribute("href", "/?map");
    await siteRow(page, "Chart").click();
    await expect(page.locator("[data-chart-tools]")).toBeVisible({
      timeout: 30000,
    });
    await expect(page).toHaveURL(/\/\?map$/);

    await page.goto("/spot/brandon");
    await page.getByRole("button", { name: "Site menu" }).click();
    await siteRow(page, "Spot finder").click();
    await expect(finder(page)).toBeVisible({ timeout: 30000 });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("[data-chart-tools]")).toHaveCount(0);

    // The AI page's menu's Chart is the chart too.
    await page.goto("/ai");
    await page.getByRole("button", { name: "Site menu" }).click();
    await siteRow(page, "Chart").click();
    await expect(page.locator("[data-chart-tools]")).toBeVisible({
      timeout: 30000,
    });
    await expect(page).toHaveURL(/\/\?map$/);
  });

  test("the menu's Chart from a spot's page over the finder is the chart", async ({
    page,
  }) => {
    await star(page, ["brandon"]);
    await openFinder(page);
    await page.evaluate(() => ((window as { stayed?: boolean }).stayed = true));
    await cards(page).getByRole("link", { name: "Brandon Bay" }).click();
    await expect(page.locator(".map-under-page")).toHaveCount(1);
    await page.getByRole("button", { name: "Site menu" }).click();
    await siteRow(page, "Chart").click();
    await expect(page.locator(".map-under-page")).toHaveCount(0);
    await expect(page.locator("[data-chart-tools]")).toBeVisible();
    await expect(page).toHaveURL(/\/\?map$/);
    // No page load: the map was kept under the page.
    expect(
      await page.evaluate(() => (window as { stayed?: boolean }).stayed),
    ).toBe(true);
  });

  test("the root is always the home page; the old addresses are put right", async ({
    page,
  }) => {
    // The full chart last open makes no difference to the root.
    await page.goto("/?map");
    await expect(page.locator("[data-chart-tools]")).toBeVisible({
      timeout: 30000,
    });
    await page.goto("/");
    await expect(finder(page)).toBeVisible({ timeout: 30000 });
    await expect(page.locator("[data-chart-tools]")).toHaveCount(0);
    // The spot finder's old address is the home page.
    await page.goto("/spots");
    await expect(page).toHaveURL(/\/$/);
    await expect(finder(page)).toBeVisible({ timeout: 30000 });
    // The chart's old word is the full chart's new one.
    await page.goto("/?chart");
    await expect(page).toHaveURL(/\/\?map$/);
    await expect(page.locator("[data-chart-tools]")).toBeVisible({
      timeout: 30000,
    });
    // An old link to a spot on the chart is the spot's own page.
    await page.goto("/?spot=brandon");
    await expect(page).toHaveURL(/\/spot\/brandon$/);
  });
});

test.describe("on a window with no chart beside the list", () => {
  test.use({ viewport: { width: 1000, height: 900 } });

  test("two cards a row, so a card's hours never stretch across it", async ({
    page,
  }) => {
    await star(page, ["brandon", "dollymount"]);
    await openFinder(page);
    await expect(cards(page)).toHaveCount(2);
    const [a, b] = [
      (await cards(page).nth(0).boundingBox())!,
      (await cards(page).nth(1).boundingBox())!,
    ];
    expect(b.y).toBe(a.y);
    expect(b.x).toBeGreaterThan(a.x + a.width);
  });
});

test.describe("on a narrower window", () => {
  test.use({ viewport: { width: 800, height: 900 } });

  test("one card a row, under the room two need", async ({ page }) => {
    await star(page, ["brandon", "dollymount"]);
    await openFinder(page);
    await expect(cards(page)).toHaveCount(2);
    const [a, b] = [
      (await cards(page).nth(0).boundingBox())!,
      (await cards(page).nth(1).boundingBox())!,
    ];
    expect(b.x).toBe(a.x);
    expect(b.y).toBeGreaterThan(a.y + a.height);
  });
});

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("the list's top bar keeps the wordmark, Map, the search and the menu in one row", async ({
    page,
  }) => {
    await star(page, ["brandon"]);
    await openFinder(page);
    const bar = page.locator("[data-top-bar]");
    const mark = bar.getByRole("img", { name: "wingfoil.ie" });
    await expect(mark).toBeVisible();
    const [name, find, views, menu] = [
      (await mark.boundingBox())!,
      (await bar.getByRole("button", { name: "Search spots" }).boundingBox())!,
      (await bar.locator("[data-view-switch]").boundingBox())!,
      (await bar.getByRole("button", { name: "Site menu" }).boundingBox())!,
    ];
    // In one row, in that order, all on the screen; light or dark is in the
    // menu on a phone.
    expect(views.x).toBeGreaterThanOrEqual(name.x + name.width);
    expect(find.x).toBeGreaterThanOrEqual(views.x + views.width);
    expect(menu.x).toBeGreaterThanOrEqual(find.x + find.width);
    expect(menu.x + menu.width).toBeLessThanOrEqual(390);
    await expect(bar.locator("[data-theme-button]")).toBeHidden();
    // The search opens over the bar, the width of the screen.
    await bar.getByRole("button", { name: "Search spots" }).tap();
    await expect(search(page)).toBeFocused();
    const field = (await search(page).boundingBox())!;
    expect(field.width).toBeGreaterThan(250);
    await search(page).fill("keel");
    await expect(
      page.getByRole("listbox", { name: "Spots" }).getByRole("option").first(),
    ).toContainText("Keel Beach");
    await page.getByRole("button", { name: "Cancel" }).tap();
    await expect(page.getByRole("listbox", { name: "Spots" })).toHaveCount(0);
    await toList(page);
    // ‹ Day ›, the heart and the filter share a row, in that order, on the
    // screen.
    const day = (await days(page).boundingBox())!;
    const love = (await heart(page).boundingBox())!;
    const filter = (await page.locator("[data-finder-filter]").boundingBox())!;
    expect(day.x).toBeGreaterThanOrEqual(0);
    expect(love.x).toBeGreaterThanOrEqual(day.x + day.width);
    expect(filter.x).toBeGreaterThanOrEqual(love.x + love.width);
    expect(filter.x + filter.width).toBeLessThanOrEqual(390);
    const middle = (box: { y: number; height: number }) =>
      box.y + box.height / 2;
    expect(Math.abs(middle(filter) - middle(day))).toBeLessThan(4);
    expect(Math.abs(middle(love) - middle(day))).toBeLessThan(4);
  });

  test("one column, no wider than the screen, an hour tapped on the bars", async ({
    page,
  }) => {
    await star(page, ["brandon", "keel"]);
    await openFinder(page);
    await toList(page);
    await rated(page);
    const a = (await cards(page).first().boundingBox())!;
    expect(a.x).toBeGreaterThanOrEqual(0);
    expect(a.x + a.width).toBeLessThanOrEqual(390);
    const bar = cards(page).first().locator('[data-bar="wind"]');
    const box = (await bar.boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.3, box.y + box.height / 2);
    await expect(page.locator("[data-picked-hour]")).toHaveCount(2);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("a first visit on a phone opens with the heart off; on, it is empty", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation(DUBLIN);
    await openFinder(page);
    await useMyLocation(page);
    await expect(cards(page).filter({ hasText: "Dollymount" })).toHaveCount(1, {
      timeout: 30000,
    });
    await heart(page).tap();
    await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-finder-offer]")).toContainText(
      "You have no favourites yet.",
    );
    await heart(page).tap();
    await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
    await expect(cards(page).filter({ hasText: "Dollymount" })).toHaveCount(1);
  });

  test("a first visit on a phone with the location refused still lists spots: the map's", async ({
    page,
  }) => {
    await openFinder(page);
    await toList(page);
    await expect(finder(page)).toHaveAttribute("data-scope", "near");
    await expect
      .poll(() => cards(page).count(), { timeout: 30000 })
      .toBeGreaterThan(0);
    expect(await cards(page).count()).toBeLessThanOrEqual(30);
    // No "Use my location" in the filter sheet: the map has the button.
    await openFilters(page);
    await expect(
      page.getByRole("dialog").getByRole("button", { name: "Use my location" }),
    ).toHaveCount(0);
  });
});
