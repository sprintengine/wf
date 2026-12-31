import {
  backToIreland,
  barWhen,
  chartModelStored,
  chooseSpot,
  closeSettings,
  expect,
  menuRow,
  modelChoice,
  openFromMenu,
  saveSettings,
  scrubBar,
  settingsDialog,
  chosenName,
  stripWind,
  stripWindStops,
  chosenPlace,
  stripRow,
  stripTable,
  chooseUnits,
  settingChoice,
  steadyFrames,
  test,
  timeSlider,
  zoomOutOnce,
  type Page,
  openSetting,
  settingsPart,
} from "./fixtures";
import { readSample } from "./sample";
import { SAMPLE_CLOCK, sampleStrip, stripAt } from "./columns";
import { clock, dayShort } from "../src/strip";
import { buildPyramid } from "../scripts/f5tile.mjs";
import { readFileSync } from "node:fs";
import { spotSquare } from "../force5/src/squares";
import { dayNights } from "../force5/src/sun";

const harmonie = readSample("harmonie");

// The chart's scrub bar (src/ScrubBar.tsx): the slim bar along the map's
// foot that moves the chart's time, and nothing else (the owner's ruling of
// 2026-11-28). A spot chosen is its ring and its card on the chart; its week
// is on its own page (spot-page.spec.ts).

/** The chart, up, its lights rated, in a window of that size. */
async function openBar(page: Page, width = 1440, height = 900) {
  await page.setViewportSize({ width, height });
  await page.goto("/?map");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  await expect(page.locator(".spot-marker.pending")).toHaveCount(0, {
    timeout: 30000,
  });
  await expect(scrubBar(page)).toBeVisible({ timeout: 30000 });
  await steadyFrames(page);
}

/** The share of the stops along the strip's wind band that are the night's dark. */
async function nightShare(page: Page) {
  const stops = await stripWindStops(page);
  return stops.filter((stop) => stop.night).length / Math.max(1, stops.length);
}

/** The chart with a spot chosen from it, as a tap on its light chooses it. */
async function openSpot(page: Page, id = "brandon") {
  await openBar(page);
  await chooseSpot(page, id);
  await expect(chosenPlace(page)).toBeVisible({ timeout: 30000 });
  // The tap flies the chart to the spot: let it land.
  await steadyFrames(page);
}

/** The strip's column at a valid time; it must be one of them. */
const columnAt = (validTime: string) => {
  const at = sampleStrip.findIndex((c) => c.validTime === validTime);
  expect(at, `${validTime} is a column of the strip`).toBeGreaterThanOrEqual(0);
  return at;
};

/** The column the sample clock stands on: 22:00 on the Sunday, in the dark. */
const opening = () =>
  sampleStrip.findIndex((c) => c.time === SAMPLE_CLOCK.getTime());

/**
 * The moment the bar's words are for, as a time: "Today, 22:00"
 * is Irish summer time, to the nearest ten minutes, and the sample's today
 * is that Sunday. Every day of its strip is in September, so the day's number
 * names it.
 */
async function pillTime(page: Page) {
  const words = ((await barWhen(page).textContent()) ?? "").trim();
  const [, named, hh, mm] =
    /^(Today|Tomorrow|\w{3} \d{1,2}), (\d\d):(\d\d)$/.exec(words) ?? [];
  const day =
    named === "Today" ? 13 : named === "Tomorrow" ? 14 : named?.slice(4);
  const date = sampleStrip.find(
    (c) => Number(c.date.slice(8)) === Number(day),
  )?.date;
  expect(date, `"${words}" is a day of the strip`).toBeTruthy();
  return Date.parse(`${date}T${hh}:${mm}:00+01:00`);
}

/**
 * A press on the chart with no light and no box over it: with a spot or a
 * point chosen, it lets go of it, and its card or mark with it.
 */
async function tapOff(page: Page) {
  const at = await page.evaluate(() => {
    for (let y = 200; y < innerHeight - 260; y += 20)
      for (let x = 60; x < innerWidth - 120; x += 20)
        if (
          document
            .elementFromPoint(x, y)
            ?.classList.contains("maplibregl-canvas")
        )
          return { x, y };
    return null;
  });
  expect(at).not.toBeNull();
  await page.mouse.click(at!.x, at!.y);
}

/** One hour's width on the strip, in pixels. */
const hourWidth = (page: Page) =>
  scrubBar(page)
    .locator("[data-time-strip]")
    .evaluate((el) =>
      parseFloat(getComputedStyle(el).getPropertyValue("--ts-hour")),
    );

/** The figures under the strip that are in its view. */
const inView = (page: Page) =>
  scrubBar(page)
    .locator(".ts-scroll")
    .evaluate((el) => {
      const box = el.getBoundingClientRect();
      const seen = (r: DOMRect) =>
        r.left + r.width / 2 >= box.left && r.left + r.width / 2 <= box.right;
      return {
        figures: [...el.querySelectorAll<HTMLElement>("[data-strip-figure]")]
          .filter((f) => seen(f.getBoundingClientRect()))
          .map((f) => f.textContent ?? ""),
      };
    });

/** The block the ring stands round, by its place in the strip, or -1. */
const ringed = (page: Page) =>
  scrubBar(page)
    .locator("[data-strip-wind]")
    .evaluate((blocks) => {
      const ring = blocks.querySelector(".ts-ring")!.getBoundingClientRect();
      return [...blocks.querySelectorAll("[data-block]")].findIndex((block) => {
        const b = block.getBoundingClientRect();
        return (
          ring.left <= b.left &&
          ring.right >= b.right &&
          ring.left > b.left - 6 &&
          ring.right < b.right + 6 &&
          ring.left >= 0 &&
          ring.right <= innerWidth
        );
      });
    });

/** The middle of the chosen hour's block on the screen. */
const chosenX = async (page: Page) => {
  const ring = (await scrubBar(page).locator(".ts-ring").boundingBox())!;
  return ring.x + ring.width / 2;
};

/**
 * How far the strip scrolls for an hour: less than the hour is wide, as the
 * chosen one moves across the bar too (src/stripHours.ts `spread`).
 */
const hourScroll = (page: Page) =>
  scrubBar(page)
    .locator(".ts-scroll")
    .evaluate((el, at) => {
      const [a, b] = [...el.querySelectorAll<HTMLElement>(".ts-stop")]
        .slice(at, at + 2)
        .map((stop) => parseFloat(stop.style.left));
      return b - a;
    }, opening());

/** The slider's value, as a number. */
const sliderAt = async (page: Page) =>
  Number(await timeSlider(page).inputValue());

test("the scrub bar is the chart's time alone, from edge to edge: the hour in words, a block for each in its wind's colour, and now a red line", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openBar(page);
  const bar = scrubBar(page);
  await expect(
    page.getByRole("region", { name: "Forecast time for the map" }),
  ).toBeVisible();
  // The time alone: no spot's name, no readings, no lanes, no stars, no
  // count of the spots with stars, no buttons, no table.
  await expect(bar.locator("[data-curve], [data-lane], .sb-stars")).toHaveCount(
    0,
  );
  await expect(bar.locator("[data-readout], [data-spot-bars]")).toHaveCount(0);
  await expect(bar).not.toContainText("have stars");
  await expect(bar.getByRole("button")).toHaveCount(0);
  await expect(bar.locator("table, tr")).toHaveCount(0);
  // The strip: the day coloured with the wind and the night dark behind the
  // hours, the hours gone faded behind the line at now, red and the strip's
  // height, and the playhead.
  const strip = bar.locator(".sb-strip");
  await expect(stripWind(page)).toHaveCount(1);
  await expect
    .poll(async () => {
      const stops = await stripWindStops(page);
      return [
        stops.some((stop) => stop.night),
        stops.some((stop) => !stop.night),
      ];
    })
    .toEqual([true, true]);
  await expect(strip.locator("[data-strip-night]")).toHaveCount(0);
  expect(await strip.locator(".ts-block.is-past").count()).toBeGreaterThan(0);
  const now = strip.locator(".ts-now[data-now]");
  await expect(now).toHaveCount(1);
  // The pen's red, in either theme.
  const [r, g, b] = (
    await now.evaluate((line) => getComputedStyle(line).backgroundColor)
  )
    .match(/\d+/g)!
    .map(Number);
  expect(r).toBeGreaterThan(180);
  expect(Math.max(g, b)).toBeLessThan(120);
  // The hour in words heads it.
  await expect(barWhen(page)).toHaveText("Today, 22:00");
  // Zoomed in to the hours: a day and a half or so across a desk's screen,
  // never the week, every third hour's figure, and the next day's name where
  // it begins.
  const across = Number(
    await strip.locator("[data-time-strip]").getAttribute("data-hours-across"),
  );
  expect(across).toBeGreaterThan(24);
  expect(across).toBeLessThan(48);
  const shown = await inView(page);
  expect(shown.figures).toContain("Mon 14");
  expect(shown.figures.filter((f) => /^\d\d$/.test(f)).length).toBeGreaterThan(
    4,
  );
  // The bar runs from one edge of the screen to the other and to its foot,
  // and its hours fill it: no bare room at either end.
  expect(await bar.boundingBox()).toMatchObject({ x: 0, width: 1440 });
  const filled = async () =>
    strip.locator("[data-block]").evaluateAll((blocks) => {
      const boxes = blocks.map((block) => block.getBoundingClientRect());
      return [
        Math.min(...boxes.map((b) => b.left)) <= 14,
        Math.max(...boxes.map((b) => b.right)) >= innerWidth - 14,
      ];
    });
  expect(await filled()).toEqual([true, true]);
  // The chosen hour's block is ringed.
  await expect.poll(() => ringed(page)).toBe(opening());
  // The time is a slider still, out of sight, for the keys and a screen
  // reader: a step a column of the strip, named by its day and hour.
  const slider = timeSlider(page);
  await expect(slider).toHaveAttribute("min", "0");
  await expect(slider).toHaveAttribute("max", String(sampleStrip.length - 1));
  await expect(slider).toHaveValue(String(opening()));
  await expect(slider).toHaveAttribute(
    "aria-valuetext",
    /^Sun \d{1,2} [A-Z][a-z]{2,3}, 22:00$/,
  );
  // The map's small print stands over the bar, not under it.
  const print = await page.locator(".map-print").boundingBox();
  if (print)
    expect(print.y + print.height).toBeLessThanOrEqual(
      (await bar.boundingBox())!.y + 1,
    );
  // Nothing on the page scrolls sideways.
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("a drag across the strip moves the hours under the playhead with the pointer, and it rests on the hour nearest", async ({
  page,
}) => {
  await openBar(page);
  const scroller = scrubBar(page).locator(".ts-scroll");
  const box = (await scroller.boundingBox())!;
  const hour = await hourScroll(page);
  const y = box.y + 12;
  const x = await chosenX(page);
  const start = await pillTime(page);
  // A drag of an hour and a third to the left: the hours go with the
  // pointer, and the words read a time between the hours.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - hour * 0.66, y, { steps: 4 });
  await expect.poll(() => pillTime(page)).toBeGreaterThan(start);
  const half = (await pillTime(page)) - start;
  expect(half).toBeGreaterThan(0.4 * 3600000);
  expect(half).toBeLessThan(0.9 * 3600000);
  await page.mouse.move(x - hour * 1.33, y, { steps: 4 });
  await page.mouse.up();
  // Let go, it comes to rest on the hour nearest, the map's.
  await expect.poll(() => pillTime(page)).toBe(start + 3600000);
  await expect(timeSlider(page)).toHaveValue(String(opening() + 1));
  // And a click further along glides there.
  await steadyFrames(page);
  await page.mouse.click(
    (await chosenX(page)) + (await hourWidth(page)) * 3,
    y,
  );
  await expect.poll(() => pillTime(page)).toBe(start + 4 * 3600000);
  await expect(timeSlider(page)).toHaveValue(String(opening() + 4));
});

test("a wheel or a trackpad across the strip turns the hours, on through the forecast", async ({
  page,
}) => {
  await openBar(page);
  const scroller = scrubBar(page).locator(".ts-scroll");
  const box = (await scroller.boundingBox())!;
  const hour = await hourScroll(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const start = await pillTime(page);
  // A trackpad's sideways scroll of a few hours: the strip goes with it,
  // and comes to rest on an hour.
  await page.mouse.wheel(hour * 3.2, 0);
  await expect.poll(() => sliderAt(page)).toBe(opening() + 3);
  await expect.poll(() => pillTime(page)).toBe(start + 3 * 3600000);
  // Back the other way: earlier.
  await page.mouse.wheel(-hour * 2, 0);
  await expect.poll(() => sliderAt(page)).toBe(opening() + 1);
  // A mouse's wheel, up and down, turns it as well.
  await page.mouse.wheel(0, hour * 2);
  await expect.poll(() => sliderAt(page)).toBe(opening() + 3);
  // Turned on and on, it carries on through the days.
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, box.width);
  await expect
    .poll(async () => (await pillTime(page)) - start)
    .toBeGreaterThan(48 * 3600000);
});

test("a tap on an hour glides the strip there", async ({ page }) => {
  await openBar(page);
  const scroller = scrubBar(page).locator(".ts-scroll");
  const box = (await scroller.boundingBox())!;
  const hour = await hourWidth(page);
  const start = await pillTime(page);
  await page.mouse.click((await chosenX(page)) - hour * 2, box.y + 12);
  await expect.poll(() => pillTime(page)).toBe(start - 2 * 3600000);
  await expect(timeSlider(page)).toHaveValue(String(opening() - 2));
});

test("a spot chosen is named in the scrub bar, with no week under the chart; a tap off lets it go, the time kept, and Back chooses it again", async ({
  page,
}) => {
  await openSpot(page);
  // No week under the chart for the spot: the bar is the time and the
  // spot's forecast under its hours.
  await expect(scrubBar(page).locator("[data-curve], [data-lane]")).toHaveCount(
    0,
  );
  await expect(chosenPlace(page)).toContainText("Brandon Bay");
  await timeSlider(page).fill(String(opening() + 12));
  await tapOff(page);
  await expect(chosenPlace(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/spot=/);
  // The time is the one it had, and it still moves.
  await expect(timeSlider(page)).toHaveValue(String(opening() + 12));
  await timeSlider(page).fill(String(opening() + 13));
  await expect(timeSlider(page)).toHaveValue(String(opening() + 13));
  // A step in the history like the choice: Back chooses it again.
  await page.goBack();
  await expect(chosenPlace(page)).toContainText("Brandon Bay", {
    timeout: 15000,
  });
});
test("a chosen spot's forecast stands under the scrub bar's hours, and Close lets the spot go", async ({
  page,
}) => {
  await openSpot(page);
  // The spot's name and where it is, beside the hour over the strip.
  const place = chosenPlace(page);
  await expect(place).toContainText("Brandon Bay");
  await expect(place).toContainText("Co. Kerry");
  await expect(
    scrubBar(page).locator(".ts-title [data-scrub-place]"),
  ).toHaveCount(1);
  // Under the hours, a row each for the stars, the wind's bearing, the wind
  // and the gust, each named by a glyph at the strip's left end.
  await expect(stripTable(page)).toBeVisible();
  for (const row of ["stars", "from", "wind", "gust"])
    await expect(stripRow(page, row)).toHaveCount(1);
  const rows = await stripTable(page)
    .locator("[data-row]")
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-row")));
  const named = await scrubBar(page)
    .locator(".st-key [data-row]")
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-row")));
  expect(named).toEqual(rows);
  // The wind is a figure for every third hour, along the whole strip.
  const wind = stripRow(page, "wind").locator(".st-cell");
  expect(await wind.count()).toBeGreaterThan(8);
  for (const figure of await wind.allTextContents())
    expect(figure).toMatch(/^\d+$/);
  // Over the table the hours' line is slim and plain: the day is not
  // coloured with the wind, and there are no night bands.
  await expect(
    scrubBar(page).locator("[data-strip-wind], [data-strip-night]"),
  ).toHaveCount(0);
  const line = (await scrubBar(page).locator(".ts-line").boundingBox())!;
  expect(line.height).toBe(30);
  const head = (await scrubBar(page).locator(".ts-head").boundingBox())!;
  expect(head.height).toBeLessThanOrEqual(line.height);
  // Close lets the spot go: the tag and the table go, and the strip is the
  // area's wind again.
  await place.getByRole("button", { name: "Close" }).click();
  await expect(place).toHaveCount(0);
  await expect(stripTable(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/spot=/);
  await expect(page.locator(".spot-marker.sel")).toHaveCount(0);
  await expect(stripWind(page)).toHaveCount(1);
});

test("the chosen spot's name in the scrub bar opens its page at the hour in hand", async ({
  page,
}) => {
  await openSpot(page);
  const at = (i: number) =>
    `/spot/brandon?at=${encodeURIComponent(sampleStrip[i].validTime)}`;
  const later = columnAt("2026-09-15T12:00:00Z");
  await timeSlider(page).fill(String(later));
  // The chosen spot is a ring, not a pill, and the chart has no card for
  // it: its name stands in the scrub bar's line over the hours.
  const light = page.locator('.spot-marker.sel[data-spot-id="brandon"]');
  await expect(light.locator(".lt-pill")).toBeHidden();
  await expect(page.locator("[data-spot-peek]")).toHaveCount(0);
  const open = chosenName(page);
  await expect(open).toHaveText("Brandon Bay");
  await expect(open).toHaveAttribute("href", at(later));
  await open.click();
  await expect(page).toHaveURL(
    new RegExp(
      `/spot/brandon\\?at=${encodeURIComponent(sampleStrip[later].validTime)}$`,
    ),
  );
});
test("a night hour is a column of its own: chosen and keyed", async ({
  page,
}) => {
  await openBar(page);
  // The sample clock stands at 22:00 on the Sunday, in the dark: the strip
  // opens on that hour, not on Monday's first light.
  expect(sampleStrip[opening()].hour).toBe(22);
  await expect(timeSlider(page)).toHaveValue(String(opening()));
  // The small hours of Monday: chosen, the slider says so, and so do the
  // words over the playhead.
  const small = sampleStrip.findIndex(
    (c) => c.date !== sampleStrip[0].date && c.hour === 3,
  );
  await timeSlider(page).fill(String(small));
  await expect(timeSlider(page)).toHaveAttribute(
    "aria-valuetext",
    /^Mon \d{1,2} [A-Z][a-z]{2,3}, 03:00$/,
  );
  await expect(barWhen(page)).toHaveText("Tomorrow, 03:00");
  // The keys step through the night an hour at a time.
  await timeSlider(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(timeSlider(page)).toHaveAttribute(
    "aria-valuetext",
    /^Mon \d{1,2} [A-Z][a-z]{2,3}, 04:00$/,
  );
  await expect(barWhen(page)).toHaveText("Tomorrow, 04:00");
});

test("the keys step the slider by the hour, to either end, and a day at a time", async ({
  page,
}) => {
  await openBar(page);
  const slider = timeSlider(page);
  await slider.focus();
  await page.keyboard.press("End");
  await expect(slider).toHaveValue(String(sampleStrip.length - 1));
  await page.keyboard.press("ArrowLeft");
  await expect(slider).toHaveValue(String(sampleStrip.length - 2));
  await slider.press("Home");
  await expect(slider).toHaveValue("0");
  // The same hour the next day, not as many columns into it: the first day
  // starts with the morning's three-hourly steps and the next is hourly.
  await slider.press("PageUp");
  const day = sampleStrip.findIndex(
    (c) => c.date !== sampleStrip[0].date && c.hour === sampleStrip[0].hour,
  );
  await expect(slider).toHaveValue(String(day));
  await slider.press("PageDown");
  await expect(slider).toHaveValue("0");
  // Shift with an arrow is a day too, wherever the focus is.
  await page.getByRole("button", { name: "Site menu" }).focus();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(slider).toHaveValue(String(day));
  await page.keyboard.press("Shift+ArrowLeft");
  await expect(slider).toHaveValue("0");
});

test("the strip runs fifteen days, and the keys carry it to the last of them", async ({
  page,
}) => {
  await openBar(page);
  const dates = [...new Set(sampleStrip.map((c) => c.date))];
  expect(dates).toHaveLength(15);
  const name = (date: string) =>
    `${dayShort(Date.parse(`${date}T12:00:00Z`))} ${Number(date.slice(8))}`;
  // Every day after the first is named where it begins.
  const figures = scrubBar(page).locator('[data-strip-figure="day"]');
  await expect(figures).toHaveText(dates.slice(1).map(name));
  // The first day's hours in view, the last day's not.
  expect((await inView(page)).figures).not.toContain(name(dates.at(-1)!));
  const lastColumn = sampleStrip.at(-1)!;
  await timeSlider(page).press("End");
  await expect(timeSlider(page)).toHaveAttribute(
    "aria-valuetext",
    new RegExp(`^\\w+ \\d{1,2} \\w+, ${clock(lastColumn.time)}$`),
  );
  // The strip glides on to the last hour, at the bar's right end, ringed.
  await expect.poll(() => pillTime(page)).toBe(lastColumn.time);
  await expect
    .poll(() =>
      scrubBar(page)
        .locator(".ts-scroll")
        .evaluate((el) => el.scrollWidth - el.clientWidth - el.scrollLeft),
    )
    .toBeLessThan(2);
  await expect.poll(() => ringed(page)).toBe(sampleStrip.length - 1);
});

test("the hours after dark can be left out, from last light to first, and stay so", async ({
  page,
}) => {
  await openBar(page);
  const slider = timeSlider(page);
  // Round the clock unless the reader says otherwise, the night dark.
  await expect(slider).toHaveAttribute("max", String(sampleStrip.length - 1));
  await expect.poll(() => nightShare(page)).toBeGreaterThan(0.25);
  const roundTheClockNight = await nightShare(page);
  // Where each day begins along the strip: its name's place.
  const days = scrubBar(page).locator('.sb-strip [data-strip-figure="day"]');
  const dayLines = async () =>
    (await days.evaluateAll((names) =>
      names.map((name) => parseFloat((name as HTMLElement).style.left)),
    )) as number[];
  const roundTheClock = await dayLines();
  await openSetting(page, "Forecast");
  const hours = settingChoice(page, "Hours");
  await expect(hours).toHaveValue("show");
  await hours.selectOption({ label: "Daylight only" });
  await expect(hours).toHaveValue("hide");
  await saveSettings(page);
  // Far less of the strip is the night's dark, and the days stand closer,
  // side by side.
  await expect
    .poll(() => nightShare(page))
    .toBeLessThan(roundTheClockNight / 2);
  await expect
    .poll(async () => {
      const lines = await dayLines();
      return lines.length > 1 && roundTheClock.length > 1
        ? lines[1] - lines[0] < roundTheClock[1] - roundTheClock[0]
        : false;
    })
    .toBe(true);
  // The lit hours alone over the middle of Ireland (the chart's, with no
  // spot of its own): from civil dawn to civil dusk, each day.
  const nights = dayNights(
    53.4,
    -7.9,
    new Date(sampleStrip[0].time),
    new Date(sampleStrip.at(-1)!.time + 86400000),
    { boundary: "civil" },
  );
  const lit = sampleStrip.filter(
    (c) =>
      !nights.some(
        (night) =>
          c.time >= night.from.getTime() && c.time < night.to.getTime(),
      ),
  );
  expect(lit.length).toBeLessThan(sampleStrip.length);
  // None of the small hours; the twilight after sunset stays.
  expect(lit.some((c) => c.hour < 5)).toBe(false);
  // The slider counts the lit hours alone.
  await expect(slider).toHaveAttribute("max", String(lit.length - 1));
  // The clock stands at 22:00 on the Sunday, after last light: the time
  // moves on to Monday's first light, and the map goes with it.
  const morning = lit.findIndex((c) => c.date !== sampleStrip[0].date);
  await expect(slider).toHaveValue(String(morning));
  await expect(slider).toHaveAttribute(
    "aria-valuetext",
    new RegExp(`^Mon \\d{1,2} [A-Z][a-z]{2,3}, ${clock(lit[morning].time)}$`),
  );
  // A key back is Sunday's last light, not its night; and on again skips the
  // night to Monday's first.
  await slider.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(slider).toHaveAttribute(
    "aria-valuetext",
    new RegExp(
      `^Sun \\d{1,2} [A-Z][a-z]{2,3}, ${clock(lit[morning - 1].time)}$`,
    ),
  );
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveAttribute(
    "aria-valuetext",
    new RegExp(`^Mon \\d{1,2} [A-Z][a-z]{2,3}, ${clock(lit[morning].time)}$`),
  );
  // Kept on reload.
  await page.reload();
  await expect(slider).toHaveAttribute("max", String(lit.length - 1), {
    timeout: 30000,
  });
  // And back round the clock.
  await openSetting(page, "Forecast");
  await settingChoice(page, "Hours").selectOption({ label: "Day and night" });
  await saveSettings(page);
  await expect.poll(() => nightShare(page)).toBeGreaterThan(0.25);
  await expect(slider).toHaveAttribute("max", String(sampleStrip.length - 1));
});

test("the arrow keys step the hour as the page opens, with nothing clicked, and only as pressed", async ({
  page,
}) => {
  await page.goto("/?spot=brandon");
  await expect(chosenPlace(page)).toBeVisible({ timeout: 30000 });
  const start = await sliderAt(page);
  // Nothing has the focus: no hour has been chosen, nor the strip touched.
  expect(
    await page.evaluate(() => document.activeElement === document.body),
  ).toBe(true);
  await page.keyboard.press("ArrowRight");
  await expect(timeSlider(page)).toHaveValue(String(start + 1));
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await expect(timeSlider(page)).toHaveValue(String(start + 2));
  // Nothing comes later: no glide left running is read back as hours.
  await page.waitForTimeout(1500);
  await expect(timeSlider(page)).toHaveValue(String(start + 2));
  // In the search field, opened from its round button, the keys move the
  // caret, not the hour.
  await page
    .locator("[data-chart-tools]")
    .getByRole("button", { name: "Search spots" })
    .click();
  const search = page.getByRole("combobox", { name: "Search spots" });
  await search.fill("keel");
  await search.press("ArrowLeft");
  await expect(timeSlider(page)).toHaveValue(String(start + 2));
});

test("the arrow keys run through the hours as fast as they come, with no page error", async ({
  page,
}) => {
  // A runner draws each hour in up to a second.
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openBar(page);
  const start = await sliderAt(page);
  // Faster than the hours can be drawn, as a key held down sends them: each
  // hour's render used to leave the map's hour queued behind it, and past
  // fifty React stopped the page with "Maximum update depth exceeded".
  const steps = 60;
  for (let i = 0; i < steps; i++) await page.keyboard.press("ArrowRight");
  await expect(timeSlider(page)).toHaveValue(String(start + steps));
  // The playhead and the words over it are on the hour the keys came to.
  await expect(barWhen(page)).toHaveText(
    new RegExp(
      `^${dayShort(sampleStrip[start + steps].time)} \\d{1,2}, ${clock(sampleStrip[start + steps].time)}$`,
    ),
  );
  expect(errors).toEqual([]);
});

test("units, the hours, the model and the spot page's blend are Settings', kept on reload", async ({
  page,
}) => {
  await openSpot(page);
  // The wind under the hours, in knots at first: the figure where the strip
  // begins, which is the same hour whatever the units.
  const figure = stripRow(page, "wind").locator(".st-cell").first();
  await expect(figure).toHaveText(/^\d+$/, { timeout: 30000 });
  const knots = Number(await figure.textContent());
  // One place for all of it: Settings, from the site menu.
  await openFromMenu(page, "Settings");
  const settings = settingsDialog(page);
  await chooseUnits(page, "m/s");
  await settingsPart(page, "Forecast");
  const gfs = settings.locator('input[data-model-toggle="gfs"]');
  await expect(gfs).toBeEnabled({ timeout: 30000 });
  await gfs.uncheck();
  await saveSettings(page);
  // The spot's forecast gives the wind in them: about half the knots.
  const inMetres = async () => Number(await figure.textContent());
  await expect
    .poll(async () => Math.abs((await inMetres()) - knots / 1.94384))
    .toBeLessThanOrEqual(1);
  // Kept on reload.
  await page.reload();
  await expect(figure).toHaveText(/^\d+$/, { timeout: 30000 });
  expect(Math.abs((await inMetres()) - knots / 1.94384)).toBeLessThanOrEqual(1);
  await openSetting(page, "Units");
  await expect(settingChoice(page, "Wind speed")).toHaveValue("m/s");
  await settingsPart(page, "Forecast");
  await expect(
    page.locator('input[data-model-toggle="gfs"]'),
  ).not.toBeChecked();
});

/** Every light's rating for the hour in hand. */
const lightRatings = (page: Page) =>
  page
    .locator(".spot-marker")
    .evaluateAll((all) =>
      all.map(
        (light) =>
          `${light.getAttribute("data-spot-id")}:${[...light.classList].find((c) => /^s\d$/.test(c)) ?? "-"}:${light.querySelector(".lt-sub")?.textContent ?? ""}`,
      ),
    );

/** Brandon's light's stars at the hour in hand, its empty figure a nought. */
const brandonLight = (page: Page) =>
  page.evaluate(
    () =>
      document
        .querySelector('.spot-marker[data-spot-id="brandon"] .lt-n')
        ?.textContent?.trim() || "0",
  );

/** Pick the rider's one model in Settings, and save. */
async function pickModel(page: Page, model: string) {
  await openSetting(page, "Forecast");
  await settingChoice(page, "Model").selectOption({ label: model });
  await saveSettings(page);
}

test("the stars come from one model, the rider's: the lights follow it, and the chart keeps its own", async ({
  page,
}) => {
  // Out to the whole of Ireland twice, a step at a time, each step read once
  // the camera rests (backToIreland).
  test.slow();
  await openSpot(page);
  await backToIreland(page);
  // No model chip in the bar: the rider's one model is set in Settings.
  await expect(scrubBar(page).locator("[data-stars-from-chip]")).toHaveCount(0);
  // A daylight hour of HARMONIE's, Monday's noon, where the lights have stars
  // to show.
  const hour = columnAt("2026-09-14T11:00:00Z");
  expect(sampleStrip[hour].model).toBe("harmonie");
  await timeSlider(page).fill(String(hour));
  await expect(page.locator(".spot-marker.pending")).toHaveCount(0, {
    timeout: 30000,
  });
  const lightsBefore = await lightRatings(page);
  const label = page.locator("[data-map-model]");
  await expect(label).toHaveText(/^ECMWF\b/);

  // GFS, the rider's model now. The sample's GFS run starts days later, so
  // that hour is ECMWF's now, the model that takes over: never HARMONIE's.
  await pickModel(page, "GFS");
  // Every light rated again at the same hour, from the models' own spot
  // squares.
  await expect(timeSlider(page)).toHaveValue(String(hour));
  await expect(page.locator(".spot-marker.pending")).toHaveCount(0, {
    timeout: 30000,
  });
  await expect
    .poll(() => lightRatings(page), { timeout: 30000 })
    .not.toEqual(lightsBefore);
  // The chart draws its own model still: the rider's moves the stars alone.
  await expect(label).toHaveText(/^ECMWF\b/);

  // And back to the default puts the published blend's lights back as they
  // were.
  await pickModel(page, "Force 5");
  await backToIreland(page);
  await timeSlider(page).fill(String(hour));
  await expect
    .poll(() => lightRatings(page), { timeout: 30000 })
    .toEqual(lightsBefore);
});
test("a rider on the blend has the lights rated from it, and the chart draws its own model", async ({
  page,
}) => {
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openSpot(page);
  await backToIreland(page);
  const hour = columnAt("2026-09-14T11:00:00Z");
  await timeSlider(page).fill(String(hour));
  await expect(page.locator(".spot-marker.pending")).toHaveCount(0, {
    timeout: 30000,
  });
  const lightsBefore = await lightRatings(page);
  await pickModel(page, "Blend");
  // Every light rated again, from the blend of the models' own squares.
  await expect(page.locator(".spot-marker.pending")).toHaveCount(0, {
    timeout: 30000,
  });
  await expect
    .poll(() => lightRatings(page), { timeout: 30000 })
    .not.toEqual(lightsBefore);
  // The blend has no frames of its own, and the chart has its own model:
  // ECMWF; the rider stays on the blend.
  await expect(page.locator("[data-map-model]")).toHaveText(/^ECMWF\b/, {
    timeout: 30000,
  });
  await openSetting(page, "Forecast");
  await expect(settingChoice(page, "Model")).toHaveValue("blend");
  expect(errors).toEqual([]);
});
test("one model to pick and no fallback to set, and a blend of the rider's own that moves no star", async ({
  page,
}) => {
  await openSpot(page);
  await backToIreland(page);
  await timeSlider(page).fill(String(columnAt("2026-09-14T11:00:00Z")));
  await expect(page.locator(".spot-marker.pending")).toHaveCount(0, {
    timeout: 30000,
  });
  const lightsBefore = await lightRatings(page);
  const starsBefore = await brandonLight(page);
  await openSetting(page, "Forecast");
  const panel = settingsDialog(page);
  // One choice: no "Stars from", nothing for when the run ends, no spot's own.
  await expect(panel).not.toContainText(/stars from/i);
  await expect(panel.getByRole("group", { name: /ends$/ })).toHaveCount(0);
  await expect(panel.getByRole("group", { name: /^Stars at/ })).toHaveCount(0);
  await expect(
    panel
      .getByRole("combobox", { name: "Model", exact: true })
      .locator("option"),
  ).toHaveText(["Force 5", "HARMONIE", "ICON-EU", "ECMWF", "GFS", "Blend"]);
  // A blend of the rider's own (the spot page draws it): GFS and ICON-EU
  // left out.
  for (const id of ["gfs", "icon-eu"]) {
    const box = panel.locator(`[data-model-toggle="${id}"]`);
    await expect(box).toBeEnabled({ timeout: 30000 });
    await box.uncheck();
  }
  await saveSettings(page);
  // The lights are the stars, and the stars are HARMONIE's whatever the
  // blend: the lights are as they were.
  await expect(page.locator(".spot-marker.pending")).toHaveCount(0);
  expect(await lightRatings(page)).toEqual(lightsBefore);
  expect(await brandonLight(page)).toBe(starsBefore);
});

test("Settings is the one place for how the forecast is shown: no display options on the chart or in the menu", async ({
  page,
}) => {
  await openBar(page);
  const trigger = page.getByRole("button", { name: "Site menu" });
  const settings = settingsDialog(page);
  // Over the chart: the search, the Layers and the menu, and nothing to set.
  const names = await page
    .locator("[data-chart-tools] button:visible")
    .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
  expect(names).toEqual(["On the map", "Search spots", "Site menu"]);
  await expect(scrubBar(page).getByLabel("Display options")).toHaveCount(0);
  // From the keyboard: open, into it, and Escape hands focus back.
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(menuRow(page, "Settings")).toBeVisible();
  await expect(
    page
      .getByRole("dialog", { name: "Site menu" })
      .getByText("Display options"),
  ).toHaveCount(0);
  // The menu's last row, past every page above it.
  const row = menuRow(page, "Settings");
  for (let i = 0; i < 20; i++) {
    if (await row.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(row).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(settings).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  // A modal: the focus is in it from the start, on the box itself and not
  // ringing its close button.
  await expect(settings).toBeFocused();
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(
      () => !!document.activeElement?.closest("dialog[open]"),
    ),
  ).toBe(true);
  // Inside it the arrow keys are its own, not the chart's hour.
  const hour = await timeSlider(page).inputValue();
  await page.keyboard.press("ArrowRight");
  await expect(timeSlider(page)).toHaveValue(hour);
  await page.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);
  await expect(trigger).toBeFocused();
  // A press on the dimmed map round it shuts it, as its X does, and the
  // focus goes back to the menu's trigger.
  await openFromMenu(page, "Settings");
  await page.mouse.click(4, 400);
  await expect(settings).toHaveCount(0);
  await openFromMenu(page, "Settings");
  await closeSettings(page);
  await expect(trigger).toBeFocused();
});

/** The strip's first HARMONIE column, after today's ECMWF morning. */
const firstHarmonie = () =>
  sampleStrip.findIndex((column) => column.model === "harmonie");

/** The particle canvas's pixels with anything drawn in them. */
const inked = (page: Page) =>
  page.locator(".particle-canvas").evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas
      .getContext("2d")!
      .getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++;
    return count;
  });

test("an hour past the map's model hands the map to the run that reaches it", async ({
  page,
}) => {
  // The chart on HARMONIE, as a rider who picked it in Layers left it.
  await chartModelStored(page, "harmonie");
  await openBar(page);
  const canvas = page.locator(".particle-canvas");
  const label = page.locator(".map-model");
  await expect(label).toHaveText("HARMONIE");
  await expect.poll(() => inked(page), { timeout: 20000 }).toBeGreaterThan(0);
  // The strip's last day: far past HARMONIE, inside ECMWF's run.
  const far = sampleStrip.length - 4;
  // An hour inside HARMONIE's run: today's morning before it is ECMWF's.
  const near = String(firstHarmonie() + 2);
  await timeSlider(page).fill(String(far));
  // The map draws ECMWF there, the run the strip's columns come from, and
  // says so where it names its model: from ECMWF's first hour past
  // HARMONIE's last. Today's morning before HARMONIE's run is ECMWF's too
  // (the ruling of 25 October 2026).
  const seam =
    sampleStrip[
      sampleStrip.findLastIndex((column) => column.model === "harmonie") + 1
    ];
  const from = `${dayShort(seam.time)} ${clock(seam.time)}`;
  // The sample's ECMWF run is more than eighteen hours old at the sample
  // clock, and the label says so of whichever run it is drawing.
  const handedOver = new RegExp(
    `^ECMWF on the map from ${from}( · not the latest)?$`,
  );
  await expect(label).toHaveText(handedOver, { timeout: 20000 });
  await expect(label).toHaveAttribute("data-reach", "handover");
  await expect(canvas).not.toHaveClass(/is-blank/);
  await expect.poll(() => inked(page), { timeout: 20000 }).toBeGreaterThan(0);
  // Nothing to ask for: the bar's chip that offers ECMWF is not needed.
  await expect(
    page.getByRole("button", { name: /Show ECMWF on the map/ }),
  ).toHaveCount(0);
  await expect(scrubBar(page).locator(".map-reach")).toHaveCount(0);
  // The chart's choice is still HARMONIE, and so is the rider's.
  await openFromMenu(page, "Layers");
  await expect(
    page
      .getByRole("dialog", { name: "On the map" })
      .getByRole("combobox", { name: "Wind model" }),
  ).toHaveValue("harmonie");
  await page.keyboard.press("Escape");
  await openSetting(page, "Forecast");
  await expect(modelChoice(page)).toHaveValue("harmonie");
  await closeSettings(page);
  // Back and forth across the seam: both runs are in hand, so no manifest is
  // read again, and the map is HARMONIE's within its hours.
  const manifests: string[] = [];
  page.on("request", (request) => {
    if (/\/weather\/(harmonie|ecmwf)\.json/.test(request.url()))
      manifests.push(request.url());
  });
  await timeSlider(page).fill(near);
  await expect(label).toHaveText("HARMONIE");
  await expect(canvas).not.toHaveClass(/is-blank/);
  await expect.poll(() => inked(page), { timeout: 20000 }).toBeGreaterThan(0);
  await timeSlider(page).fill(String(far));
  await expect(label).toHaveText(handedOver);
  await expect.poll(() => inked(page), { timeout: 20000 }).toBeGreaterThan(0);
  await timeSlider(page).fill(near);
  await expect(label).toHaveText("HARMONIE");
  await timeSlider(page).fill(String(far));
  await expect(label).toHaveText(handedOver);
  expect(manifests).toEqual([]);
});

test("an hour no run the map can draw reaches draws no wind, and says why", async ({
  page,
}) => {
  // ECMWF cannot be read: the strip's long range still names it (from the
  // published blend), but there is nothing to hand the map over to.
  await page.route("**/weather/ecmwf.json", (route) =>
    route.fulfill({ status: 503, body: "Unavailable" }),
  );
  await chartModelStored(page, "harmonie");
  await openBar(page);
  const canvas = page.locator(".particle-canvas");
  const label = page.locator(".map-model");
  await expect.poll(() => inked(page), { timeout: 20000 }).toBeGreaterThan(0);
  await timeSlider(page).fill(String(sampleStrip.length - 4));
  // Never HARMONIE's last frame standing in for the hour.
  await expect(canvas).toHaveClass(/is-blank/, { timeout: 20000 });
  await expect(label).toHaveText(
    /^HARMONIE ends \w{3} \d\d:\d\d · no wind forecast$/,
  );
  await expect(label).toHaveAttribute("data-reach", "beyond");
  await expect.poll(() => inked(page), { timeout: 5000 }).toBe(0);
});

/**
 * A newer HARMONIE run, 16 UTC to the bundled 13 UTC, in a run directory of its
 * own with tiles and spot squares of its own: a tile carries its run, hour and
 * place and is checked against the manifest that named it, and a square names
 * its run, which is what makes an atomic swap safe.
 */
const NEWER_RUN = "2026091316";
const NEWER_RUN_TIME = "2026-09-13T16:00:00Z";
const NEWER_BASE = `harmonie-${NEWER_RUN}-24h-v1-0a1b2c3d/`;
const NEWER_RUN_DIR = `weather/${NEWER_BASE}`.slice(0, -1);
const newerValidTime = (hour: number) =>
  new Date(Date.parse(NEWER_RUN_TIME) + hour * 3600000).toISOString();
const newerFrames = Array.from({ length: 25 }, (_, hour) => ({
  hour,
  validTime: newerValidTime(hour),
  gustIntervalHours: null,
}));
const newerHarmonie = {
  ...harmonie,
  run: NEWER_RUN,
  runTime: NEWER_RUN_TIME,
  generatedAt: NEWER_RUN_TIME,
  base: NEWER_BASE,
  frames: newerFrames,
};
/** One square of the newer run: every riding location in it, a steady wind. */
const places: { id: string; lat: number; lon: number }[] = JSON.parse(
  readFileSync("public/riding-locations.json", "utf8"),
);
const newerSquare = (square: string) => ({
  schemaVersion: 2,
  model: "harmonie",
  run: NEWER_RUN,
  square,
  spotForecasts: Object.fromEntries(
    places
      .filter((place) => spotSquare(place.lat, place.lon) === square)
      .map((place) => [
        place.id,
        newerFrames.map((frame, column) => ({
          hour: frame.hour,
          validTime: frame.validTime,
          u: 6 + column * 0.2,
          v: -4,
          gust: null,
        })),
      ]),
  ),
});
const CELLS = harmonie.grid.width * harmonie.grid.height;
/** Every tile of one hour of the newer run: a steady wind, written as the site's are. */
const newerTiles = new Map<number, Map<string, Buffer>>();
function newerTile(level: number, x: number, y: number, hour: number) {
  if (!newerTiles.has(hour)) {
    const { tiles } = buildPyramid(
      harmonie.grid,
      {
        u: Array.from({ length: CELLS }, () => 6),
        v: Array.from({ length: CELLS }, () => -4),
      },
      hour,
      NEWER_RUN,
      { size: harmonie.tiles.size },
    );
    newerTiles.set(
      hour,
      new Map(
        tiles.map((tile) => [`${tile.level}/${tile.x}/${tile.y}`, tile.bytes]),
      ),
    );
  }
  return newerTiles.get(hour)!.get(`${level}/${x}/${y}`);
}
async function withNewerRunFrames(page: Page) {
  await page.route(`**/${NEWER_RUN_DIR}/t/**`, (route) => {
    const [level, x, y, hour] = (
      /\/t\/(\d+)\/(\d+)\/(\d+)\/(\d+)\.bin$/.exec(
        new URL(route.request().url()).pathname,
      ) ?? []
    )
      .slice(1)
      .map(Number);
    const body = newerTile(level, x, y, hour);
    return body
      ? route.fulfill({ body, contentType: "application/octet-stream" })
      : route.fulfill({ status: 404, body: "Not found" });
  });
  await page.route(`**/${NEWER_RUN_DIR}/spots/*`, (route) => {
    const square = /([ns]\d{2}[ew]\d{3})\.json$/.exec(
      new URL(route.request().url()).pathname,
    )?.[1];
    return route.fulfill({ json: newerSquare(square ?? "") });
  });
}

test("an open tab moves to a newer run and keeps the time it was showing", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let published = harmonie;
  await chartModelStored(page, "harmonie");
  await withNewerRunFrames(page);
  await page.route("**/weather/harmonie.json", (route) =>
    route.fulfill({ json: published }),
  );
  await page.clock.install({ time: SAMPLE_CLOCK });
  await page.goto("/?spot=brandon");
  await expect(chosenPlace(page)).toBeVisible({ timeout: 30000 });
  // An hour ahead: one the clock has already overtaken would go back to now.
  const ahead =
    sampleStrip.findIndex((c) => c.time > SAMPLE_CLOCK.getTime()) + 3;
  await timeSlider(page).fill(String(ahead));
  await expect(timeSlider(page)).toHaveValue(String(ahead));
  const showing = (await timeSlider(page).getAttribute("aria-valuetext"))!;
  published = newerHarmonie;
  // A check that comes due with the slider under the reader's hand is put off.
  await timeSlider(page).focus();
  await page.clock.fastForward("05:01");
  await expect(page.locator(".frame-status")).toHaveCount(0);
  // Hands off, and a minute later the deferred check goes through.
  await page.getByRole("button", { name: "Site menu" }).focus();
  await page.clock.fastForward("01:00");
  await expect(page.locator(".frame-status")).toContainText(
    "The forecast has been updated",
    { timeout: 20000 },
  );
  // The reader keeps the hour they were reading, and the spot.
  await expect(timeSlider(page)).toHaveAttribute("aria-valuetext", showing);
  await expect(chosenPlace(page)).toContainText("Brandon Bay");
  expect(errors).toEqual([]);
});

test("a tab whose run's tiles have gone moves to the run its pointer names now", async ({
  page,
}) => {
  // The run on screen is superseded and, past its grace period, deleted while
  // the tab still shows it: the next tiles it needs answer 404. The tab finds
  // the newer run then, not at its next five-minute check.
  let published = harmonie;
  let deleted = false;
  await chartModelStored(page, "harmonie");
  await withNewerRunFrames(page);
  await page.route("**/weather/harmonie.json", (route) =>
    route.fulfill({ json: published }),
  );
  await page.route(`**/weather/${harmonie.base}t/**`, (route) =>
    deleted
      ? route.fulfill({ status: 404, body: "Not found" })
      : route.fallback(),
  );
  await page.setViewportSize({ width: 800, height: 844 });
  await page.clock.install({ time: SAMPLE_CLOCK });
  await page.goto("/?spot=brandon");
  await expect(chosenPlace(page)).toBeVisible({ timeout: 30000 });
  // The flight in to the spot over first: chosen on the way, the hour's tiles
  // were read for the wider view the camera passed through, the next bay's
  // among them.
  await expect(page.locator(".map-lights")).toHaveCount(1, { timeout: 30000 });
  await expect
    .poll(
      async () => {
        await page.waitForTimeout(300);
        return page.locator(".map-lights.is-moving").count();
      },
      { timeout: 15000 },
    )
    .toBe(0);
  // An hour of the reader's own, so nothing but the map's view asks for tiles.
  const ahead =
    sampleStrip.findIndex((c) => c.time > SAMPLE_CLOCK.getTime()) + 3;
  await timeSlider(page).fill(String(ahead));
  await expect(timeSlider(page)).toHaveValue(String(ahead));
  await expect(page.locator(".frame-status")).toHaveCount(0, {
    timeout: 20000,
  });
  await page.waitForTimeout(1500);
  // All of Ireland on a phone is drawn from overview tiles; a bay needs native
  // ones, which nothing has read yet.
  published = newerHarmonie;
  deleted = true;
  await page.locator('[data-spot-id="dollymount"]').dispatchEvent("click");
  await expect(page.locator(".frame-status")).toContainText(
    "The forecast has been updated",
    { timeout: 20000 },
  );
});

test("a tab coming back lands on now, unless the reader chose a later hour", async ({
  page,
}) => {
  await chartModelStored(page, "harmonie");
  // An afternoon, so the hour the reader leaves can be overtaken by the clock.
  const afternoon = Date.parse("2026-09-14T09:00:00Z");
  await page.clock.install({ time: new Date(afternoon) });
  await page.goto("/?spot=brandon");
  await expect(chosenPlace(page)).toBeVisible({ timeout: 30000 });
  const strip = stripAt(afternoon);
  const start = await sliderAt(page);
  expect(strip[start].time).toBeGreaterThanOrEqual(afternoon - 3600000);
  await expect(timeSlider(page)).toHaveAttribute(
    "aria-valuetext",
    /^Mon \d{1,2} [A-Z][a-z]{2,3}, 10:00$/,
  );
  // The tab is left for six hours with the reader on the opening hour: the
  // hour has gone by, and coming back lands on now (15 UTC, 16:00 Irish).
  await page.clock.setSystemTime(new Date(afternoon + 6 * 3600000));
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(timeSlider(page)).toHaveAttribute(
    "aria-valuetext",
    /^Mon \d{1,2} [A-Z][a-z]{2,3}, 1[5-7]:00$/,
  );
  // The bar goes with it: its words read the hour landed on.
  await expect(barWhen(page)).toHaveText(/^Today, 1[5-7]:00$/);
  // A time chosen ahead is the reader's own, and is kept.
  const later = Number(await timeSlider(page).getAttribute("max")) - 3;
  await timeSlider(page).fill(String(later));
  await page.clock.setSystemTime(new Date(afternoon + 8 * 3600000));
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(timeSlider(page)).toHaveValue(String(later));
});

test("a failed background check leaves the forecast alone and says nothing", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let broken = false;
  await chartModelStored(page, "harmonie");
  await page.route("**/weather/harmonie.json", (route) =>
    broken
      ? route.fulfill({ status: 503, body: "Gone" })
      : route.fulfill({ json: harmonie }),
  );
  await page.clock.install({ time: SAMPLE_CLOCK });
  await page.goto("/?spot=brandon");
  await expect(chosenPlace(page)).toBeVisible({ timeout: 30000 });
  const showing = (await timeSlider(page).getAttribute("aria-valuetext"))!;
  broken = true;
  await page.clock.fastForward("05:01");
  await page.clock.fastForward("05:01");
  await expect(page.locator(".frame-status")).toHaveCount(0);
  await expect(timeSlider(page)).toHaveAttribute("aria-valuetext", showing);
  await expect(chosenPlace(page)).toBeVisible();
  expect(errors).toEqual([]);
});

/**
 * Choose no mark round a chosen spot, before the page opens. The loupe
 * flies a spot in to fit its half-mile rose, three or four zooms closer than
 * `tapAt`'s two lights stand apart; with none the camera stays where these
 * taps were framed.
 */
const ringNotLoupe = (page: Page) =>
  page.addInitScript(() =>
    localStorage.setItem("wingfoil.map.focus.v1", "off"),
  );

/**
 * Tap the chart at a place, from two riding places' lights round it: the
 * chart zoomed out until both are on it, and the place put on the screen
 * by Web Mercator from where their lights stand.
 */
async function tapAt(
  page: Page,
  [a, b]: [string, string],
  [lat, lon]: [number, number],
) {
  const canvas = page.locator(".maplibregl-canvas");
  const light = (id: string) =>
    page.locator(`.spot-marker[data-spot-id="${id}"]`);
  const onChart = () =>
    page.evaluate(
      ([a, b]) => {
        const chart = document
          .querySelector(".maplibregl-canvas")!
          .getBoundingClientRect();
        const foot = document.querySelector(".map-footer");
        const bottom = foot
          ? Math.min(chart.bottom, foot.getBoundingClientRect().top)
          : chart.bottom;
        return [a, b].every((id) => {
          const r = document
            .querySelector(`.spot-marker[data-spot-id="${id}"]`)!
            .getBoundingClientRect();
          return (
            r.left >= chart.left + 40 &&
            r.right <= chart.right - 40 &&
            r.top >= chart.top + 40 &&
            r.bottom <= bottom - 40
          );
        });
      },
      [a, b],
    );
  // The camera at rest: the light where it was, three looks running.
  const still = async () => {
    let last = "";
    let same = 0;
    await expect
      .poll(
        async () => {
          const now = JSON.stringify(await light(a).boundingBox());
          same = now === last ? same + 1 : 0;
          last = now;
          return same;
        },
        { intervals: [400], timeout: 20000 },
      )
      .toBeGreaterThanOrEqual(3);
  };
  for (let i = 0; i < 6; i++) {
    await still();
    if (await onChart()) break;
    await zoomOutOnce(page);
  }
  expect(await onChart()).toBe(true);
  // The water under the tap drawn.
  await steadyFrames(page);
  await page.waitForTimeout(1000);
  const merc = (lat: number) =>
    Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  const centre = async (id: string) => {
    const r = (await light(id).boundingBox())!;
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  };
  const [pa, pb] = [await centre(a), await centre(b)];
  const at = { a: SPOT_AT[a], b: SPOT_AT[b] };
  // Pixels per radian of longitude, which Mercator's y shares.
  const dx = ((at.b[1] - at.a[1]) * Math.PI) / 180;
  const dy = merc(at.b[0]) - merc(at.a[0]);
  const k = Math.hypot(pb.x - pa.x, pb.y - pa.y) / Math.hypot(dx, dy);
  const x = pa.x + k * (((lon - at.a[1]) * Math.PI) / 180);
  const y = pa.y - k * (merc(lat) - merc(at.a[0]));
  const box = (await canvas.boundingBox())!;
  // Nothing but the chart under the finger.
  expect(
    await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.tagName,
      [x, y],
    ),
  ).toBe("CANVAS");
  await canvas.click({ position: { x: x - box.x, y: y - box.y } });
}

/** Where those riding places are (public/riding-locations.json). */
const SPOT_AT: Record<string, [number, number]> = {
  dollymount: [53.367583, -6.144748],
  seapoint: [53.2973278, -6.1588509],
};

/** A point's coordinates as its mark names it, where no place does. */
const COORDS = /\d+\.\d\d° [NS], \d+\.\d\d° [EW]/;

test("a point tapped off a spot has the wind's rows under the hours, and no sea or sky", async ({
  page,
}) => {
  await ringNotLoupe(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?spot=dollymount");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  // The spot the link chose has a sky row, which the point will not.
  await expect(stripRow(page, "sky")).toHaveCount(1, { timeout: 30000 });
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(chosenPlace(page)).toHaveCount(0);
  // Out on the bay, off Poolbeg: not a riding place.
  await tapAt(page, ["dollymount", "seapoint"], [53.33, -6.1]);
  await expect(page.locator(".pick-mark .pick-lab")).toBeVisible();
  // The scrub bar names the point, with no link to a spot's page.
  await expect(chosenPlace(page)).toHaveText(/.+/, { timeout: 30000 });
  await expect(chosenName(page)).toHaveCount(0);
  // The wind's bearing, the wind and the gust, and none of a spot's rows.
  for (const row of ["from", "wind", "gust"])
    await expect(stripRow(page, row)).toHaveCount(1);
  await expect(stripRow(page, "wind").locator(".st-cell").first()).toHaveText(
    /^\d+$/,
  );
  for (const row of ["sea", "sky", "air", "tide"])
    await expect(stripRow(page, row)).toHaveCount(0);
  // Close lets the point go.
  await chosenPlace(page).getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".pick-mark")).toHaveCount(0);
  await expect(stripTable(page)).toHaveCount(0);
});

test("a point tapped off Dublin Bay is marked with its name, which opens its own page at the hour in hand", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await ringNotLoupe(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?spot=dollymount");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  await expect(chosenPlace(page)).toContainText("Dollymount", {
    timeout: 30000,
  });
  await page.keyboard.press("Escape");
  await expect(page.locator(".map-canvas")).not.toHaveClass(/is-focus/);
  // And let go of: a tap with a spot chosen would only let go of it.
  await page.keyboard.press("Escape");
  await expect(chosenPlace(page)).toHaveCount(0);
  // Out on the bay, off Poolbeg: not a riding place.
  await tapAt(page, ["dollymount", "seapoint"], [53.33, -6.1]);
  const name = page.locator(".pick-mark .pick-lab");
  await expect(name).toBeVisible();
  await expect(name).toHaveText(/.+/);
  // No week for it under the chart. The scrub bar names the point, with no
  // link, since its own name on the chart is the way to its page.
  const bar = scrubBar(page);
  await expect(
    bar.locator("[data-curve], [data-lane], [data-readout]"),
  ).toHaveCount(0);
  await expect(chosenPlace(page)).toHaveText(/.+/, { timeout: 30000 });
  await expect(chosenName(page)).toHaveCount(0);
  // A tap off it lets it go, leaving the chart alone.
  await tapOff(page);
  await expect(name).toHaveCount(0);
  await expect(page).toHaveURL(/\/\?map$/);
  // A step in the history like a choice: Back marks it again.
  await page.goBack();
  await expect(name).toBeVisible({ timeout: 15000 });
  // Its name is the way to its own page, at the hour in hand.
  const hour = opening() + 3;
  await timeSlider(page).fill(String(hour));
  await name.click();
  await expect(page).toHaveURL(
    new RegExp(
      `/spot/@53\\.3\\d{3},-6\\.[01]\\d{3}\\?at=${encodeURIComponent(sampleStrip[hour].validTime)}$`,
    ),
  );
  expect(errors.filter((e) => !COORDS.test(e))).toEqual([]);
});
