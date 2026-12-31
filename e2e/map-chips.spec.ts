import {
  CHART_FIELD_KEY,
  FIELD_KEY,
  OLD_FIELD_KEY,
  SPOTS_KEY,
  closeLayers,
  expect,
  fieldChip,
  fieldChips,
  fieldChoice,
  fieldsButton,
  layersSheet,
  mapDock,
  openFromMenu,
  openChips,
  openLayers,
  setField,
  test,
  type Page,
} from "./fixtures";
import { SAMPLE_CLOCK } from "./columns";
import { readSample } from "./sample";
import { irishDate } from "../src/strip";
import { nearestFrame } from "../force5/src/weather";

/**
 * The map's field (src/MapDock.tsx, force5/src/mapField.ts). At every width
 * the dock has one round button for it over the right end of the hours, the
 * glyph of the field that is on. Pressed, it opens the lit chips in its
 * place, one above the other: Wind, Waves (only while the wave model's
 * pointer lists frames for the map), Weather and Tide, at most one on, the
 * one on pressed again for none, which is the plain map. Wind is a first
 * visit's. The same choice on the finder's map and on the full chart, which
 * has no dock and chooses it in its Layers sheet, kept on the device, none
 * too. Beside the list its legend stands over that button for as long as a
 * field is on; on a phone's map it is there for a moment and goes
 * (e2e/finder-phone.spec.ts). The dock itself is the hours of the finder's
 * day (src/DayScrub.tsx), which share the cards' hour.
 */

const ecmwf = readSample("ecmwf");
/** The finder in the afternoon, so today has hours to scrub. */
const AFTERNOON = new Date(SAMPLE_CLOCK.getTime() - 7.5 * 3600000);

const legend = (page: Page) => mapDock(page).locator("[data-map-legend]");
/** The chips that are pressed, while the chips are open. */
const pressed = (page: Page) =>
  fieldChips(page)
    .getByRole("button")
    .evaluateAll((chips) =>
      chips
        .filter((chip) => chip.getAttribute("aria-pressed") === "true")
        .map((chip) => chip.textContent),
    );
/** The field that is on, as the round button says it: "wind", or "none". */
const fieldOn = (page: Page, field: string, timeout = 5000) =>
  expect(fieldsButton(page)).toHaveAttribute("data-map-fold", field, {
    timeout,
  });
/** Open the chips and press one: they close again. */
async function press(page: Page, name: "Wind" | "Waves" | "Weather" | "Tide") {
  await openChips(page);
  await fieldChip(page, name).click();
  await expect(fieldChips(page)).toHaveCount(0);
}
const hourTrack = (page: Page) =>
  mapDock(page).getByRole("slider", { name: "Hour" });
/** The hour the cards' roses stand at, where an hour is picked. */
const cardHour = (page: Page) => page.locator("[data-picked-hour]").first();
/** The hour the spots' marks on the map beside the list are at. */
const mapHour = (page: Page) =>
  page.locator(".spot-marker:not(.lt-dot)").evaluateAll((els) => {
    for (const el of els) {
      const hour = /: (\d\d:\d\d) /.exec(el.getAttribute("aria-label") ?? "");
      if (hour) return hour[1];
    }
    return null;
  });

/** The finder beside its map, the map up. */
async function openFinder(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.setFixedTime(AFTERNOON);
  await page.goto("/");
  await expect(page.locator("[data-spot-finder]")).toBeVisible({
    timeout: 30000,
  });
  await expect(mapDock(page)).toBeVisible({ timeout: 30000 });
}

/** The wind tiles' lead hours the page asks for (force5/src/tiledField.ts). */
function windHoursAsked(page: Page) {
  const asked = new Set<number>();
  page.on("request", (request) => {
    const found = /\/weather\/ecmwf-[^/]+\/t\/\d+\/\d+\/\d+\/(\d+)\.bin$/.exec(
      new URL(request.url()).pathname,
    );
    if (found) asked.add(Number(found[1]));
  });
  return asked;
}

test("beside the list the fields are one round button, Wind on at first; it opens Wind, Waves, Weather and Tide, one at a time, and the one on pressed again for none", async ({
  page,
}) => {
  await openFinder(page);
  // A first visit: Wind on, the coloured wind. The chips are not in the
  // row: the button stands over its right end.
  await fieldOn(page, "wind", 20000);
  await expect(fieldChips(page)).toHaveCount(0);
  const canvas = page.locator(".particle-canvas");
  await expect(canvas).toHaveAttribute("data-wind", "wash");
  // Its legend stands over the row's left end, and stays.
  await expect(legend(page)).toHaveAttribute("data-map-legend", "wind");
  await expect(legend(page)).toContainText("Knots");
  // It says whose wind it is: the pills over it are the rider's own model's.
  await expect(legend(page).locator("[data-legend-source]")).toHaveText(
    "ECMWF",
  );
  await page.waitForTimeout(6000);
  const key = mapDock(page).locator('[data-map-key="stays"]');
  await expect(key).toBeVisible();
  const dock = (await mapDock(page).boundingBox())!;
  const button = (await fieldsButton(page).boundingBox())!;
  expect(button.y + button.height).toBeLessThanOrEqual(dock.y);
  const right = dock.x + dock.width - 12;
  expect(Math.abs(button.x + button.width - right)).toBeLessThanOrEqual(2);
  const keyBox = (await key.boundingBox())!;
  expect(keyBox.y + keyBox.height).toBeLessThanOrEqual(dock.y);
  expect(Math.abs(keyBox.x - dock.x - 8)).toBeLessThanOrEqual(2);
  // The map is seen through the dock and the buttons over it.
  await expect(mapDock(page)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  // The dock is the width of the map, on its bottom edge.
  const map = (await page.locator(".maplibregl-canvas").boundingBox())!;
  expect(Math.abs(dock.width - map.width)).toBeLessThanOrEqual(2);
  expect(
    Math.abs(dock.y + dock.height - (map.y + map.height)),
  ).toBeLessThanOrEqual(2);

  // Pressed, it opens the chips in its place, one above the other. The e2e
  // site's wave run lists frames: a Waves chip, once the page is idle.
  await openChips(page);
  await expect(fieldsButton(page)).toHaveCount(0);
  await expect(fieldChips(page).getByRole("button")).toHaveText(
    ["Wind", "Waves", "Weather", "Tide"],
    { timeout: 20000 },
  );
  expect(await pressed(page)).toEqual(["Wind"]);
  let above = 0;
  for (const chip of await fieldChips(page).getByRole("button").all()) {
    const box = (await chip.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(above);
    expect(box.y + box.height).toBeLessThanOrEqual(dock.y);
    above = box.y + box.height;
  }
  // Lit: the chip that is on glows, a fill and an edge.
  const lit = await fieldChip(page, "Wind").evaluate((el) => {
    const style = getComputedStyle(el);
    return [style.backgroundColor, style.borderTopColor];
  });
  for (const colour of lit) expect(colour).not.toMatch(/^rgba\(0, 0, 0, 0\)$/);

  // Weather in its place: one at a time, and the chips close.
  await fieldChip(page, "Weather").click();
  await expect(fieldChips(page)).toHaveCount(0);
  await fieldOn(page, "weather");
  await expect(legend(page)).toHaveAttribute("data-map-legend", "weather");
  await expect(canvas).toHaveAttribute("data-wind", "");
  await openChips(page);
  expect(await pressed(page)).toEqual(["Weather"]);

  // Pressed again: none, the plain map, with no legend.
  await fieldChip(page, "Weather").click();
  await fieldOn(page, "none");
  await expect(legend(page)).toHaveCount(0);

  // Tide on, and pressed again for the plain map.
  await press(page, "Tide");
  await fieldOn(page, "tide");
  await expect(legend(page)).toHaveAttribute("data-map-legend", "tide");
  await press(page, "Tide");
  await fieldOn(page, "none");
  await expect(legend(page)).toHaveCount(0);

  // Wind again, and its ramp with it.
  await press(page, "Wind");
  await expect(legend(page)).toHaveAttribute("data-map-legend", "wind");
});

test("Tide's legend: the depth at this tide where the depths are drawn, and a note to zoom in out past them", async ({
  page,
}) => {
  await page.addInitScript(
    (key) => localStorage.setItem(key, "tide"),
    FIELD_KEY,
  );
  await openFinder(page);
  await fieldOn(page, "tide", 20000);
  // Out past the depths' zoom: the shallows' faint glow, and the note.
  const map = (await page.locator(".maplibregl-canvas").boundingBox())!;
  await page.mouse.move(map.x + map.width / 2, map.y + map.height / 2);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 400);
  await expect(legend(page)).toHaveAttribute("data-map-legend-note");
  await expect(legend(page)).toHaveText("Zoom in to see the water depth");
  await expect(legend(page).locator(".ml-swatch")).toHaveCount(1);
  // In close: the ramp, dry to deep, the metre a mast needs among its marks.
  await page.mouse.move(map.x + map.width / 2, map.y + map.height / 2);
  for (let i = 0; i < 16; i++) await page.mouse.wheel(0, -400);
  await page.waitForTimeout(1500);
  await expect(legend(page)).not.toHaveAttribute("data-map-legend-note");
  await expect(legend(page)).toContainText("Depth");
  await expect(legend(page).locator(".ml-marks span")).toHaveText([
    "Dry",
    "0",
    "1 m",
    "3 m",
    "6 m+",
  ]);
  await expect(legend(page)).toHaveAttribute(
    "aria-label",
    /too shallow for your foil, and strong blue is 1 metre/,
  );
});

test("with no wave frames listed there is no Waves chip", async ({ page }) => {
  // Neither wave model with frames is served: ECMWF Wave, the map's, nor SWAN.
  for (const pointer of ["ecmwf-wave", "mi-swan"])
    await page.route(`**/weather/${pointer}.json`, (route) =>
      route.fulfill({ status: 404, body: "" }),
    );
  await openFinder(page);
  await openChips(page);
  await expect(fieldChips(page).getByRole("button")).toHaveText([
    "Wind",
    "Weather",
    "Tide",
  ]);
  await page.waitForTimeout(3000);
  await expect(fieldChip(page, "Waves")).toHaveCount(0);
});

test("Waves draws the wave height on the sea, its legend in feet", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // The sample's SWAN starts days after its clock; ECMWF's frames cover it,
  // and stand in where SWAN publishes none.
  await page.route("**/weather/mi-swan.json", (route) =>
    route.fulfill({ status: 404, body: "" }),
  );
  await openFinder(page);
  await openChips(page);
  await expect(fieldChip(page, "Waves")).toBeVisible({ timeout: 20000 });
  await fieldChip(page, "Waves").click();
  await fieldOn(page, "waves");
  await expect(legend(page)).toHaveAttribute("data-map-legend", "waves");
  await expect(legend(page)).toContainText("Feet");
  await expect(legend(page).locator(".ml-marks span")).toHaveText([
    "0",
    "3",
    "7",
    "10",
    "16+",
  ]);
  // The source is named in About the map, never in the dock.
  await expect(mapDock(page)).not.toContainText("SWAN");
  await page.goto("/?map");
  await expect(page.locator('.workspace[data-chart="full"]')).toBeVisible({
    timeout: 30000,
  });
  await openFromMenu(page, "About the map");
  await page.getByRole("tab", { name: "Waves" }).click();
  await expect(page.locator("#map-info-waves")).toContainText(
    "ECMWF, CC BY 4.0",
  );
  expect(errors).toEqual([]);
});

test("Waves with no frame for the hour says so in the legend, in place of a scale for an empty sea", async ({
  page,
}) => {
  // The sample's SWAN starts days after its clock.
  await openFinder(page);
  await openChips(page);
  await expect(fieldChip(page, "Waves")).toBeVisible({ timeout: 20000 });
  await fieldChip(page, "Waves").click();
  await fieldOn(page, "waves");
  await expect(legend(page)).toHaveText("No wave map for this time");
});

test("the open chips are one stop on Tab: the arrows walk them, Space and Enter press, and Escape closes them with the field left on", async ({
  page,
}) => {
  await openFinder(page);
  const button = fieldsButton(page);
  const wind = fieldChip(page, "Wind");
  const waves = fieldChip(page, "Waves");
  const weather = fieldChip(page, "Weather");
  const tide = fieldChip(page, "Tide");
  await fieldOn(page, "wind", 20000);
  // Enter on the button opens the chips, the focus on the one that is on:
  // Wind on a first visit, the group's one stop.
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(waves).toBeVisible({ timeout: 20000 });
  await expect(wind).toBeFocused();
  await expect(wind).toHaveAttribute("tabindex", "0");
  await expect(tide).toHaveAttribute("tabindex", "-1");
  // Down and right walk on, and round from the end to the start.
  await page.keyboard.press("ArrowDown");
  await expect(waves).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(weather).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(tide).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(wind).toBeFocused();
  // Home and End, and up and left round from the start to the end.
  await page.keyboard.press("End");
  await expect(tide).toBeFocused();
  await page.keyboard.press("Home");
  await expect(wind).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(tide).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(weather).toBeFocused();
  // Space presses the chip with the focus: the chips close, the button is
  // that field, and the focus is back on it.
  await page.keyboard.press("Space");
  await expect(fieldChips(page)).toHaveCount(0);
  await fieldOn(page, "weather");
  await expect(button).toBeFocused();
  // Enter presses another, in its place.
  await page.keyboard.press("Enter");
  await expect(weather).toBeFocused();
  await page.keyboard.press("Home");
  await expect(wind).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(fieldChips(page)).toHaveCount(0);
  await fieldOn(page, "wind");
  // Escape closes the open chips and turns nothing off.
  await page.keyboard.press("Enter");
  await expect(wind).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(fieldChips(page)).toHaveCount(0);
  await fieldOn(page, "wind");
  await expect(button).toBeFocused();
  // Tab leaves the button, and Shift+Tab comes back to it.
  await page.keyboard.press("Tab");
  await expect(button).not.toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(button).toBeFocused();
});

test("the choice is kept on the device, none too, and the full chart keeps its own", async ({
  page,
}) => {
  await openFinder(page);
  await setField(page, "Weather", true);
  expect(
    await page.evaluate((key) => localStorage.getItem(key), FIELD_KEY),
  ).toBe("weather");
  await page.reload();
  await fieldOn(page, "weather", 30000);
  // The full chart: a field of its own, Wind until it is changed, chosen in
  // its Layers sheet, with no dock and no chips, its key there too; and no Coloured wind, Tidal depth or Rain among the layers.
  await page.goto("/?map");
  await expect(page.locator('.workspace[data-chart="full"]')).toBeVisible({
    timeout: 30000,
  });
  await expect(mapDock(page)).toHaveCount(0);
  await expect(fieldChips(page)).toHaveCount(0);
  await openLayers(page);
  await expect(
    layersSheet(page).locator('[data-map-legend="wind"]'),
  ).toBeVisible();
  await expect(fieldChoice(page, "Wind")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  for (const name of ["Coloured wind", "Tidal depth", "Rain"])
    await expect(
      layersSheet(page).getByRole("button", { name, exact: true }),
    ).toHaveCount(0);
  // None, the plain map, kept as none on the chart, and the finder's own
  // field left as it was.
  await fieldChoice(page, "Off").click();
  await expect(layersSheet(page).locator("[data-map-legend]")).toHaveCount(0);
  await closeLayers(page);
  await page.reload();
  await openLayers(page);
  await expect(fieldChoice(page, "Off")).toHaveAttribute(
    "aria-pressed",
    "true",
    { timeout: 30000 },
  );
  await closeLayers(page);
  expect(
    await page.evaluate((key) => localStorage.getItem(key), CHART_FIELD_KEY),
  ).toBe("none");
  await page.goto("/");
  await fieldOn(page, "weather", 30000);
  // Pressed again, the finder's field is none too.
  await press(page, "Weather");
  await fieldOn(page, "none");
  expect(
    await page.evaluate((key) => localStorage.getItem(key), FIELD_KEY),
  ).toBe("none");
  // A rider who left the shallows glowing before Tide had a chip ("none" in
  // the old key) is on Tide.
  await page.evaluate(
    ([key, old]) => {
      localStorage.removeItem(key);
      localStorage.setItem(old, "none");
    },
    [FIELD_KEY, OLD_FIELD_KEY] as const,
  );
  await page.reload();
  await fieldOn(page, "tide", 30000);
  // A rider whose stored wind had the colour on, and no field yet, starts on
  // Wind.
  await page.evaluate(
    ([key, old]) => {
      localStorage.removeItem(key);
      localStorage.removeItem(old);
      localStorage.setItem(
        "wingfoil.map.wind.v2",
        JSON.stringify({ wash: true, particles: true }),
      );
    },
    [FIELD_KEY, OLD_FIELD_KEY] as const,
  );
  await page.reload();
  await fieldOn(page, "wind", 30000);
});

test("beside the list the time picker scrubs the list's hour, sharing it with the cards, and with Wind on the map reads that hour's wind", async ({
  page,
}) => {
  await page.addInitScript(
    (key) => localStorage.setItem(key, "wind"),
    FIELD_KEY,
  );
  const asked = windHoursAsked(page);
  await openFinder(page);
  const track = hourTrack(page);
  await expect(track).toHaveAttribute("aria-valuetext", /^Today \d\d:00$/);
  await expect
    .poll(() => mapHour(page), { timeout: 20000 })
    .toMatch(/^\d\d:00$/);
  const start = Number(
    /(\d\d):00$/.exec((await track.getAttribute("aria-valuetext"))!)![1],
  );
  // The keys step it an hour, and the cards and the lights go with it.
  await track.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  const hour = String(start + 2).padStart(2, "0");
  await expect(track).toHaveAttribute("aria-valuetext", `Today ${hour}:00`);
  await expect(mapDock(page).locator("[data-hour-when]")).toHaveText(
    `${hour}:00`,
  );
  await expect(cardHour(page)).toHaveAttribute(
    "data-picked-hour",
    `${hour}:00`,
  );
  await expect.poll(() => mapHour(page)).toBe(`${hour}:00`);
  // The wind tiles of ECMWF's step nearest that hour: they are three hours
  // apart (Irish summer time is an hour ahead).
  const day = irishDate(AFTERNOON.getTime());
  const at = Date.parse(
    `${day}T${String(start + 2 - 1).padStart(2, "0")}:00:00Z`,
  );
  const lead = ecmwf.frames[nearestFrame(ecmwf.frames, at)].hour;
  await expect.poll(() => asked.has(lead), { timeout: 20000 }).toBe(true);

  // A press on a card's bars moves the picker too: one hour, both ways.
  const bar = page
    .locator("[data-spot-card]")
    .nth(0)
    .locator('[data-bar="wind"]');
  const box = (await bar.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2);
  await expect(cardHour(page)).not.toHaveAttribute(
    "data-picked-hour",
    `${hour}:00`,
  );
  const picked = await cardHour(page).getAttribute("data-picked-hour");
  await expect(track).toHaveAttribute("aria-valuetext", `Today ${picked}`);

  // It ends with the day's light, and never runs on into the next day.
  await track.focus();
  await page.keyboard.press("End");
  const end = (await track.getAttribute("aria-valuetext"))!;
  expect(end).toMatch(/^Today \d\d:00$/);
  await page.keyboard.press("PageUp");
  await expect(track).toHaveAttribute("aria-valuetext", end);
  // The picker's own arrows step the day, and the list goes with it.
  await mapDock(page).getByRole("button", { name: "Next day" }).click();
  await expect(
    page.locator("[data-spot-finder] [data-finder-day]"),
  ).toContainText("Tomorrow");
  await expect(track).toHaveAttribute("aria-valuetext", /^Tomorrow \d\d:00$/);
});

test("with Tide on, a scrub of the hours reads no wind for the map", async ({
  page,
}) => {
  await page.addInitScript(
    (key) => localStorage.setItem(key, "tide"),
    FIELD_KEY,
  );
  const asked = windHoursAsked(page);
  await openFinder(page);
  await fieldOn(page, "tide", 20000);
  await page.waitForTimeout(1500);
  const before = new Set(asked);
  await hourTrack(page).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(1500);
  expect([...asked].filter((hour) => !before.has(hour))).toEqual([]);
});

test("a fit of the map beside the list keeps its spots clear of the dock", async ({
  page,
}) => {
  // Favourites from the south-west coast to Achill: the heart opens on, and
  // the map is fitted to them, the southernmost at its foot.
  await page.addInitScript(
    ([key, ids]) => {
      if (localStorage.getItem(key) === null)
        localStorage.setItem(key, JSON.stringify({ starred: ids, visits: {} }));
    },
    [SPOTS_KEY, ["keel", "schull", "garrettstown"]] as const,
  );
  // No easing: the fit lands at once.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openFinder(page);
  const marks = ["keel", "schull", "garrettstown"].map((id) =>
    page.locator(`.spot-marker[data-spot-id="${id}"]`),
  );
  for (const mark of marks) await expect(mark).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(1500);
  const dock = (await mapDock(page).boundingBox())!;
  const map = (await page.locator(".maplibregl-canvas").boundingBox())!;
  for (const mark of marks) {
    const box = (await mark.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(map.y);
    expect(box.y + box.height).toBeLessThanOrEqual(dock.y);
  }
});
