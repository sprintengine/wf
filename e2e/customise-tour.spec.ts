import { SAMPLE_CLOCK } from "./columns";
import {
  expect,
  openFromMenu,
  scrubBar,
  siteRow,
  chosenPlace,
  test,
  type Page,
  settingsPart,
  chooseUnits,
} from "./fixtures";

/**
 * Settings (src/Settings.tsx) and the tour (src/Tour.tsx): Settings saves
 * to the preferences the stars are rated on, so the lights and the chosen
 * spot's card re-rate as it closes; the tour is offered once, on a first
 * visit, can be skipped, and is never offered again.
 *
 * A browser driven by Playwright is never offered the tour
 * (src/tourOffer.ts), so no other spec meets it; these ask for it by
 * `TOUR_TEST_KEY`.
 */
const TOUR_KEY = "wingfoil.tour.v1";
const TOUR_TEST_KEY = "wingfoil.tour.e2e";

/** An afternoon of the sample run, when the lights are rated. */
const AFTERNOON = new Date(SAMPLE_CLOCK.getTime() - 7 * 3600000);

/** How many lights show each number of stars. */
const lightStars = (page: Page) =>
  page.locator(".spot-marker").evaluateAll((lights) => {
    const count = [0, 0, 0, 0, 0, 0];
    for (const light of lights)
      for (let n = 0; n <= 5; n++)
        if (light.classList.contains(`s${n}`)) count[n]++;
    return count;
  });

test("Settings holds the rider's settings on one page and saves them, and the lights re-rate", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.setFixedTime(AFTERNOON);
  await page.goto("/?spot=brandon");
  await expect(chosenPlace(page)).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".spot-marker.s5").first()).toBeAttached({
    timeout: 30000,
  });
  const lightsBefore = await lightStars(page);

  await openFromMenu(page, "Settings");
  const settings = page.getByRole("dialog", { name: "Settings" });
  await expect(
    settings.getByRole("heading", { name: "Settings", exact: true }),
  ).toBeVisible();
  // Every setting in a list with what it stands at, and the wind's strength
  // beside it. No steps, no spots, no summary.
  await expect(
    settings
      .getByRole("navigation", { name: "All settings" })
      .getByRole("button"),
  ).toHaveText([
    "About you80 kg, dark",
    "UnitsKnots, feet",
    "ForecastHARMONIE",
    "Wind strength11 to 35 kn",
    "Wind directionNo offshore",
    "Riding upwindNot yet",
  ]);
  await expect(settings.locator(".st-h")).toHaveText(["Wind strength"]);
  for (const name of ["Next", "Back", "Skip"])
    await expect(
      settings.getByRole("button", { name, exact: true }),
    ).toHaveCount(0);
  await expect(settings.getByRole("progressbar")).toHaveCount(0);
  await expect(settings.getByText("Your spots")).toHaveCount(0);
  await expect(settings.getByLabel("Find a spot")).toHaveCount(0);
  await expect(settings.locator("[data-sample]")).toHaveCount(0);

  // The weight, over the wings we suggest for it; no levels, no quiver.
  await settingsPart(page, "About you");
  const wings = settings.getByRole("region", { name: "Your wing" });
  const forEighty = await wings.textContent();
  await expect(settings.getByLabel("Wings you own")).toHaveCount(0);
  const rows = () =>
    settings
      .locator("[data-setting]")
      .evaluateAll((rows) =>
        rows.map((row) => row.getAttribute("data-setting")),
      );
  expect(await rows()).toEqual(["appearance", "weight"]);
  await settingsPart(page, "Units");
  expect(await rows()).toEqual(["units", "wave-units"]);
  await expect(
    settings.getByRole("combobox", { name: "Wind speed", exact: true }),
  ).toHaveValue("kn");
  await settingsPart(page, "Forecast");
  expect(await rows()).toEqual(["hours", "model", "wave-model"]);
  // The waves' model beside the wind's: the finest at each hour to start.
  await expect(settings.getByLabel("Wave model")).toHaveValue("finest");
  // Everything is ours to start: nothing to reset.
  const reset = settings.getByRole("button", { name: "Reset to ours" });
  await expect(reset).toHaveCount(0);
  await settingsPart(page, "About you");
  await settings.getByRole("button", { name: "Heavier" }).click();
  await expect(wings).not.toHaveText(forEighty!);
  // Weight is the rider's own, never ours to reset.
  await expect(reset).toHaveCount(0);

  // The wind: two handles, ours 11 and 35, the sweet spot (15–22) worked
  // out between them, and the stars they make on the track; no gust setting.
  await settingsPart(page, "Wind strength");
  const floor = settings.getByRole("slider", { name: "Too light below" });
  const much = settings.getByRole("slider", {
    name: "Too strong in gusts above",
  });
  await expect(floor).toHaveAttribute("aria-valuetext", "11 kn");
  await expect(much).toHaveAttribute("aria-valuetext", "35 kn");
  await expect(settings.locator(".st-knob")).toHaveCount(2);
  // The rider's week at the open spot, a day a disc.
  const week = settings.getByRole("region", {
    name: "Your week at Brandon Bay",
  });
  const days = () =>
    week
      .locator("[data-stars]")
      .evaluateAll((all) => all.map((day) => day.getAttribute("data-stars")));
  await expect(week.locator("[data-stars]")).toHaveCount(7);
  const weekBefore = await days();
  // In metres per second the two read as whole figures, 6 and 18, not the
  // knots converted (5.7 and 18.0), and back in knots they are as they were.
  await chooseUnits(page, "m/s");
  await settingsPart(page, "Wind strength");
  await expect(floor).toHaveAttribute("aria-valuetext", "6 m/s");
  await expect(settings.locator(".st-knob")).toHaveText(["6", "18"]);
  await chooseUnits(page, "Knots");
  await settingsPart(page, "Wind strength");
  await expect(floor).toHaveAttribute("aria-valuetext", "11 kn");
  await expect(much).toHaveAttribute("aria-valuetext", "35 kn");
  await expect(settings.getByRole("group", { name: "Gusty wind" })).toHaveCount(
    0,
  );
  // A run says its count where it has room for the figure; every run says
  // it to a screen reader through the strip's own words.
  const strip = settings.locator("[data-star-strip] [data-stars]");
  expect(
    await strip.evaluateAll((runs) =>
      runs.map((run) => run.getAttribute("data-stars")),
    ),
  ).toEqual(["1", "2", "3", "4", "5", "4", "3", "2", "1"]);
  await floor.focus();
  // Too light up five is 16, and the sweet spot moves up with it.
  await page.keyboard.press("PageUp");
  await expect(floor).toHaveAttribute("aria-valuetext", "16 kn");
  await page.keyboard.press("ArrowLeft");
  await expect(floor).toHaveAttribute("aria-valuetext", "15 kn");
  // The strip follows: one star from 15, then a climb to four under 18.
  await expect(strip.first()).toHaveAttribute("data-stars", "1");
  await expect(
    settings.locator('[data-star-strip] [data-stars="4"]').first(),
  ).toBeVisible();
  await expect(reset).toBeVisible();
  // So do the steppers under it, which move the same two ends.
  const field = settings.getByRole("spinbutton", { name: "Lowest wind" });
  await expect(field).toHaveAttribute("aria-valuenow", "15");
  await settings.getByRole("button", { name: "Raise the lowest wind" }).click();
  await expect(floor).toHaveAttribute("aria-valuetext", "16 kn");
  await settings.getByRole("button", { name: "Lower the lowest wind" }).click();
  await expect(floor).toHaveAttribute("aria-valuetext", "15 kn");
  // And the week is rated again, for a rider who needs far more wind.
  for (let i = 0; i < 3; i++) await floor.press("PageUp");
  await expect.poll(days).not.toEqual(weekBefore);
  while ((await floor.getAttribute("aria-valuetext")) !== "15 kn")
    await floor.press("ArrowLeft");

  // Stars by wind direction: whole stars, a dot dragged to the middle is
  // no stars, each dot is a slider from the keyboard, and offshore is locked.
  await settingsPart(page, "Wind direction");
  const dot = (name: string) =>
    settings.getByRole("slider", {
      name: `${name}: stars taken off`,
      exact: true,
    });
  await expect(dot("Cross-shore")).toHaveAttribute(
    "aria-valuetext",
    "Full stars",
  );
  await expect(dot("Cross-offshore")).toHaveAttribute(
    "aria-valuetext",
    "1 star off",
  );
  await expect(dot("Offshore")).toHaveAttribute("aria-valuetext", "No stars");
  await expect(dot("Offshore")).toHaveAttribute("aria-readonly", "true");
  await expect(settings.locator('[data-direction="offshore"]')).toContainText(
    "We don't recommend going out in it.",
  );
  const webBox = settings.locator("[data-direction-web]");
  await webBox.scrollIntoViewIfNeeded();
  const web = await webBox.boundingBox();
  const offDot = await settings
    .locator('[data-dot="crossOff"] .st-dot-face')
    .first()
    .boundingBox();
  await page.mouse.move(
    offDot!.x + offDot!.width / 2,
    offDot!.y + offDot!.height / 2,
  );
  await page.mouse.down();
  // The beach, the web's middle, is 158 of its 316 units across and 140 of 284 down.
  await page.mouse.move(
    web!.x + (158 / 316) * web!.width,
    web!.y + (140 / 284) * web!.height,
    { steps: 6 },
  );
  await page.mouse.up();
  await expect(dot("Cross-offshore")).toHaveAttribute(
    "aria-valuetext",
    "No stars",
  );
  await expect(settings.locator('[data-direction="crossOff"]')).toContainText(
    "No stars",
  );
  // Offshore cannot be dragged or keyed off no stars.
  await dot("Offshore").focus();
  await page.keyboard.press("Home");
  await expect(dot("Offshore")).toHaveAttribute("aria-valuetext", "No stars");
  for (const name of ["Onshore", "Cross-shore"]) {
    await dot(name).focus();
    await page.keyboard.press("End");
    await expect(dot(name)).toHaveAttribute("aria-valuetext", "No stars");
  }
  await dot("Cross-onshore").focus();
  await page.keyboard.press("ArrowUp");
  await expect(dot("Cross-onshore")).toHaveAttribute(
    "aria-valuetext",
    "1 star off",
  );
  await page.keyboard.press("ArrowDown");
  await expect(dot("Cross-onshore")).toHaveAttribute(
    "aria-valuetext",
    "Full stars",
  );

  // Upwind: straight across and Not yet to start, the course to 10°
  // downwind; two angles, each set by its handles on the picture (the
  // right-hand one a slider from the keyboard), and no sliders beside it.
  await settingsPart(page, "Riding upwind");
  const answers = settings.getByRole("group", { name: "Can you ride upwind?" });
  const into = settings.locator("[data-upwind] output");
  const below = settings.locator("[data-downwind] output");
  await expect(into).toHaveText("0°");
  await expect(below).toHaveText("10°");
  await expect(
    answers.getByRole("button", { name: "Not yet" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(settings.locator("[data-answer]")).toHaveText(
    "I can ride across the wind without losing ground.",
  );
  await expect(settings.locator(".st-up-pic")).toContainText("Drift");
  await expect(settings.locator(".st-up-pic")).toContainText("You lose ground");
  await expect(settings.locator(".st-up-pic")).not.toContainText(/slow/i);
  await expect(settings.locator(".st-slide")).toHaveCount(0);
  await expect(settings.locator(".st-up-pic .st-up-edge-dot")).toHaveCount(4);
  // Straight across: no magenta angle, only the course's 10° downwind.
  await expect(settings.locator(".st-up-deg:not(.is-down)")).toHaveCount(0);
  await expect(settings.locator(".st-up-deg.is-down")).toHaveText([
    "10°",
    "10°",
  ]);
  await answers.getByRole("button", { name: "Yes" }).click();
  await expect(into).toHaveText("20°");
  await expect(settings.locator("[data-answer]")).toHaveText(
    "I can ride upwind with no trouble.",
  );
  await expect(settings.locator(".st-up-deg:not(.is-down)")).toHaveText([
    "20°",
    "20°",
  ]);
  await answers.getByRole("button", { name: "Not yet" }).click();
  const slide = settings.getByRole("slider", {
    name: "How far upwind you can ride",
  });
  await expect(slide).toHaveAttribute(
    "aria-valuetext",
    "straight across the wind",
  );
  // The course's upwind edge on the picture is a handle: dragged to 60° off
  // the wind, it is 30° into it.
  const picBox = settings.locator(".st-up-pic");
  await picBox.scrollIntoViewIfNeeded();
  const pic = await picBox.boundingBox();
  const edge = await settings
    .locator('[data-edge="into-right"] .st-up-edge-dot')
    .boundingBox();
  const k = pic!.width / 372;
  const [cx, cy] = [pic!.x + 186 * k, pic!.y + 168 * k];
  await page.mouse.move(edge!.x + edge!.width / 2, edge!.y + edge!.height / 2);
  await page.mouse.down();
  const off = (60 * Math.PI) / 180;
  await page.mouse.move(cx + Math.sin(off) * 100, cy - Math.cos(off) * 100, {
    steps: 5,
  });
  await page.mouse.up();
  await expect(into).toHaveText("30°");
  // And a degree at a time from the keyboard.
  await slide.focus();
  await slide.press("ArrowLeft");
  await slide.press("ArrowLeft");
  await expect(into).toHaveText("28°");
  await expect(slide).toHaveAttribute("aria-valuetext", "28° upwind");
  const down = settings.getByRole("slider", {
    name: "How far downwind you will ride",
  });
  await down.focus();
  await down.press("PageUp");
  await expect(below).toHaveText("15°");
  await expect(down).toHaveAttribute("aria-valuetext", "15° downwind");

  await settings.getByRole("button", { name: "Save", exact: true }).click();
  await expect(settings).toHaveCount(0);

  // Saved where the chart and every page read the rider.
  const rider = await page.evaluate(
    () => JSON.parse(localStorage.getItem("force5.prefs.v1")!).rider,
  );
  expect(rider.upwind).toBe(28);
  expect(rider.downwind).toBe(15);
  expect(rider.weightKg).toBe(85);
  expect(rider).not.toHaveProperty("skill");
  expect(rider).not.toHaveProperty("gusty");
  expect(rider.custom.version).toBe(3);
  expect(rider.custom.wind).toEqual({
    min: 15,
    sweetLow: 18,
    sweetHigh: 24,
    max: 35,
  });
  expect(rider.custom.direction).toEqual({
    onshore: 5,
    crossOn: 0,
    cross: 5,
    crossOff: 5,
    offshore: 5,
  });
  // The lights re-rate: most beaches now see a wind they will not ride. Read
  // as a share of the lights rated: with the chart on the spot, a third of
  // them are still pending their new rating long after the rest, and how
  // many have it by the time of a look is a matter of timing.
  const noStars = (count: number[]) =>
    count[0] / count.reduce((sum, n) => sum + n, 0);
  await expect
    .poll(async () => noStars(await lightStars(page)), { timeout: 30000 })
    .toBeGreaterThan(Math.max(0.5, noStars(lightsBefore)));

  const storedMin = () =>
    page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("force5.prefs.v1")!).rider.custom.wind
          .min,
    );
  // Opened again, it starts from what was saved; Escape keeps nothing new,
  // and nor does the close button. There is no Cancel beside Save.
  await openFromMenu(page, "Settings");
  await expect(floor).toHaveAttribute("aria-valuetext", "15 kn");
  await floor.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);
  expect(await storedMin()).toBe(15);
  await openFromMenu(page, "Settings");
  await expect(floor).toHaveAttribute("aria-valuetext", "15 kn");
  await floor.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(floor).toHaveAttribute("aria-valuetext", "14 kn");
  await expect(
    settings.getByRole("button", { name: "Cancel", exact: true }),
  ).toHaveCount(0);
  await settings.getByRole("button", { name: "Close", exact: true }).click();
  await expect(settings).toHaveCount(0);
  expect(await storedMin()).toBe(15);

  // Reset to ours, saved, leaves no rating of their own; weight stays.
  await openFromMenu(page, "Settings");
  await reset.click();
  await expect(reset).toHaveCount(0);
  await settings.getByRole("button", { name: "Save", exact: true }).click();
  await expect(settings).toHaveCount(0);
  const after = await page.evaluate(
    () => JSON.parse(localStorage.getItem("force5.prefs.v1")!).rider,
  );
  expect(after).not.toHaveProperty("custom");
  expect(after).not.toHaveProperty("upwind");
  expect(after).not.toHaveProperty("downwind");
  expect(after.weightKg).toBe(85);
  expect(errors).toEqual([]);
});

test("on a phone Settings is the list, then one setting with a way back", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?settings");
  const settings = page.getByRole("dialog", { name: "Settings" });
  const list = settings.getByRole("navigation", { name: "All settings" });
  await expect(list).toBeVisible({ timeout: 30000 });
  await expect(settings.locator(".st-pane")).toHaveCount(0);
  await list.getByRole("button", { name: /^Wind strength/ }).click();
  await expect(list).toHaveCount(0);
  await expect(
    settings.getByRole("heading", { name: "Wind strength" }),
  ).toBeFocused();
  await settings
    .getByRole("slider", { name: "Too light below" })
    .press("ArrowRight");
  // Back on the list, on the row it was opened from, with what it is now.
  await settings.getByRole("button", { name: "All settings" }).click();
  const row = list.getByRole("button", { name: /^Wind strength/ });
  await expect(row).toBeFocused();
  await expect(row).toContainText("12 to 35 kn");
  await expect(
    settings.getByRole("button", { name: "Reset to ours" }),
  ).toBeVisible();
  // Nothing in it is wider than the screen.
  expect(
    await settings.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(0);
});

test("Settings starts from ours over settings stored before 25 October 2026, without a fault", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() =>
    localStorage.setItem(
      "force5.prefs.v1",
      JSON.stringify({
        version: 2,
        rider: {
          weightKg: 90,
          skill: "advanced",
          gusty: "lots",
          upwind: 40,
          wings: [4],
          custom: {
            version: 2,
            base: "advanced",
            wind: { min: 8, sweetLow: 13, sweetHigh: 28, max: 35 },
            direction: {
              onshore: 0,
              crossOn: 0,
              cross: 0,
              crossOff: 1,
              offshore: 4,
            },
          },
          keptCustom: null,
        },
      }),
    ),
  );
  await page.goto("/?spot=brandon");
  await expect(chosenPlace(page)).toBeVisible({ timeout: 30000 });
  await openFromMenu(page, "Settings");
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settingsPart(page, "About you");
  await expect(
    settings.getByRole("spinbutton", { name: "Weight" }),
  ).toHaveAttribute("aria-valuenow", "90");
  await settingsPart(page, "Wind strength");
  await expect(
    settings.getByRole("button", { name: "Reset to ours" }),
  ).toHaveCount(0);
  await expect(
    settings.getByRole("slider", { name: "Too light below" }),
  ).toHaveAttribute("aria-valuetext", "11 kn");
  expect(errors).toEqual([]);
});

const card = (page: Page) => page.locator(".tour-card");
/** The chart's Layers sheet, open (src/LayersSheet.tsx). */
const layersSheetOpen = (page: Page) =>
  page.locator("dialog.layers-sheet[open]");
const prompt = (page: Page) => page.getByRole("dialog", { name: "New here?" });
const mapUp = (page: Page) =>
  expect(page.locator(".spot-marker").first()).toBeAttached({
    timeout: 30000,
  });

test("the tour is offered on a first visit, can be skipped, and is not offered again", async ({
  page,
}) => {
  // A spot chosen and let go on the way, and a reload.
  test.slow();
  await page.addInitScript(
    (key) => localStorage.setItem(key, "1"),
    TOUR_TEST_KEY,
  );
  await page.clock.setFixedTime(AFTERNOON);
  await page.goto("/?map");
  await expect(prompt(page)).toBeVisible({ timeout: 30000 });
  await expect(prompt(page)).toContainText(
    "Take a 30-second tour of how the site works.",
  );
  await prompt(page).getByRole("button", { name: "Take the tour" }).click();
  await expect(prompt(page)).toHaveCount(0);
  await expect(card(page)).toContainText("Step 1 of 5");
  await expect(card(page)).toContainText("Spots on the map");
  // A ring is round a light.
  await expect(page.locator(".tour-ring path")).toBeVisible();
  await card(page).getByRole("button", { name: "Next" }).click();
  // The time along the chart's foot.
  await expect(card(page)).toContainText("2 of 5");
  await card(page).getByRole("button", { name: "Next" }).click();
  // The loupe: the tour chooses the spot the first card rang, and the
  // scrub bar names it.
  await expect(card(page)).toContainText("3 of 5");
  await expect(chosenPlace(page)).toBeVisible({ timeout: 30000 });
  await card(page).getByRole("button", { name: "Back" }).click();
  await expect(card(page)).toContainText("2 of 5");
  await card(page).getByRole("button", { name: "Skip tour" }).click();
  await expect(card(page)).toHaveCount(0);
  // The chart as it was: no spot was open, so none is, and its foot is the
  // time alone.
  await expect(chosenPlace(page)).toHaveCount(0);
  await expect(scrubBar(page)).toBeVisible();
  expect(
    await page.evaluate((key) => localStorage.getItem(key), TOUR_KEY),
  ).toBe("seen");

  await page.reload();
  await mapUp(page);
  await page.waitForTimeout(500);
  await expect(prompt(page)).toHaveCount(0);
  await expect(card(page)).toHaveCount(0);
});

test("No thanks is never asked again; Escape leaves the tour; the menu replays it to the end, and on to Settings", async ({
  page,
}) => {
  // Every card, each waiting for its ring.
  test.slow();
  await page.addInitScript(
    (key) => localStorage.setItem(key, "1"),
    TOUR_TEST_KEY,
  );
  await page.clock.setFixedTime(AFTERNOON);
  await page.goto("/?map");
  await expect(prompt(page)).toBeVisible({ timeout: 30000 });
  await prompt(page).getByRole("button", { name: "No thanks" }).click();
  await expect(prompt(page)).toHaveCount(0);
  await page.reload();
  await mapUp(page);
  await page.waitForTimeout(500);
  await expect(prompt(page)).toHaveCount(0);

  // From the menu, at any time; Escape leaves it.
  await openFromMenuRow(page, "Take the tour");
  await expect(card(page)).toContainText("1 of 5");
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);

  // Through every card: the lights, the time, the loupe, the Layers button
  // and the menu.
  await openFromMenuRow(page, "Take the tour");
  const steps = ["lights", "time", "loupe", "layers", "menu"];
  for (const [i, id] of steps.entries()) {
    await expect(page.locator(".tour")).toHaveAttribute("data-step", id);
    await expect(card(page)).toContainText(`${i + 1} of 5`);
    await expect(page.locator(".tour-ring path")).toBeVisible({
      timeout: 15000,
    });
    // The Layers card rings its button and opens nothing (the card itself
    // is a dialog named "Layers" too).
    if (id === "layers") await expect(layersSheetOpen(page)).toHaveCount(0);
    await card(page)
      .getByRole("button", { name: i === steps.length - 1 ? "Finish" : "Next" })
      .click();
  }
  await expect(page.locator(".tour")).toHaveAttribute("data-step", "end");
  await expect(card(page)).toContainText("That’s the end of the tour");
  await expect(card(page)).not.toContainText("Almanac");
  // Nothing left open by the tour.
  await expect(layersSheetOpen(page)).toHaveCount(0);
  await card(page).getByRole("button", { name: "Open Settings" }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
});

test("a browser that says it is automated is never offered the tour", async ({
  page,
}) => {
  await page.goto("/?map");
  await mapUp(page);
  await page.waitForTimeout(500);
  await expect(prompt(page)).toHaveCount(0);
});

/** A row of the menu that opens no dialog of the menu's own naming. */
async function openFromMenuRow(page: Page, name: "Take the tour") {
  const menu = page.getByRole("button", { name: "Site menu" });
  if ((await menu.getAttribute("aria-expanded")) !== "true") await menu.click();
  await siteRow(page, name).click();
}
