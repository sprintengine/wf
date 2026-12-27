import {
  barWhen,
  expect,
  scrubBar,
  stripWindStops,
  test,
  timeSlider,
  type Page,
} from "./fixtures";
import { readSample } from "./sample";
import { stripAt } from "./columns";

const harmonie = readSample("harmonie");

/**
 * The hours already gone are drawn faint, the page opens on the hour now, and
 * a red line is ruled down the strip at the time now. Which hours are gone is
 * the clock's business, never the selection's.
 *
 * Read off the scrub bar's strip (src/ScrubBar.tsx), in its content's own
 * pixels: the faded past runs from the forecast's first hour to now, the line
 * stands at now, and the playhead stands on the hour selected.
 */
const strip = (page: Page) => page.locator(".scrub .sb-strip");

/** The chart up, its foot the time alone. */
async function barUp(page: Page) {
  await expect(scrubBar(page)).toBeVisible({ timeout: 30000 });
  await expect(strip(page).locator(".ts-now")).toHaveCount(1, {
    timeout: 30000,
  });
}

/** Where the faded past ends, along the strip's content; null with none. */
const pastEnd = (page: Page) =>
  strip(page)
    .locator(".ts-past")
    .evaluateAll((washes) => {
      const wash = washes[0] as HTMLElement | undefined;
      return wash
        ? parseFloat(wash.style.left) + parseFloat(wash.style.width)
        : null;
    });

/** Where the now line is ruled. */
const nowAt = (page: Page) =>
  strip(page)
    .locator(".ts-now[data-now]")
    .evaluate((line) => parseFloat((line as HTMLElement).style.left));

/** Where the playhead stands along the strip's drawing, as it scrolls under it. */
const headAt = (page: Page) =>
  strip(page)
    .locator(".ts-scroll")
    .evaluate(
      (el) =>
        el.scrollLeft +
        parseFloat(el.parentElement!.style.getPropertyValue("--ts-head")),
    );

/** The playhead on a column of the strip, and where it stands there. */
async function headOn(page: Page, at: number) {
  await timeSlider(page).fill(String(at));
  await expect(timeSlider(page)).toHaveValue(String(at));
  let x = NaN;
  await expect
    .poll(async () => {
      const was = x;
      x = await headAt(page);
      return x === was;
    })
    .toBe(true);
  return x;
}

test("the strip opens on now and fades the hours gone, whatever is selected", async ({
  page,
}) => {
  // An afternoon inside HARMONIE's run: 16:30 Irish time.
  const now = Date.parse(harmonie.runTime) + 2.5 * 3600000;
  await page.clock.setFixedTime(new Date(now));
  await page.goto("/?spot=brandon");
  await barUp(page);
  const columns = stripAt(now);
  const slider = timeSlider(page);
  await expect
    .poll(async () =>
      Math.abs(columns[Number(await slider.inputValue())].time - now),
    )
    .toBeLessThanOrEqual(90 * 60000);
  // Faded from the forecast's first hour to the line at now.
  const fadedToNow = async () => {
    const end = (await pastEnd(page))!;
    expect(end).toBeGreaterThan(0);
    expect(Math.abs(end - (await nowAt(page)))).toBeLessThan(0.5);
    return end;
  };
  await fadedToNow();
  // Scrubbing moves the selection, not the past: on through the week, and
  // back to the strip's first hour, the past still ends at now.
  const later = columns.findIndex((c) => c.time >= now + 3 * 86400000);
  await headOn(page, later);
  await fadedToNow();
  await headOn(page, 0);
  const atStart = await fadedToNow();
  // The clock moving on fades more of them.
  await page.clock.setFixedTime(new Date(now + 2 * 3600000));
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect
    .poll(async () => (await pastEnd(page))!)
    .toBeGreaterThan(atStart);
  await fadedToNow();
});

test("at night the strip opens on the hour now, a night column of its own", async ({
  page,
}) => {
  // 22:00 Irish time on the Sunday. The strip used to cut the night out and
  // open on Monday 07:00, with the selected line drawn there.
  const night = Date.parse(harmonie.runTime) + 8 * 3600000;
  // With no place chosen the strip's day is coloured with the wind, and the
  // night is the dark between.
  await page.clock.setFixedTime(new Date(night));
  await page.goto("/?map");
  const slider = timeSlider(page);
  await expect(slider).toHaveAttribute("aria-valuetext", "Sun 13 Sept, 22:00", {
    timeout: 30000,
  });
  await barUp(page);
  const at = await slider.inputValue();
  expect(stripAt(night)[Number(at)].time).toBe(night);
  // The hour is read out over the hours.
  await expect(barWhen(page)).toHaveText("Today, 22:00");
  // And the playhead stands in the night's dark.
  const x = await headAt(page);
  // Once the spots are rated, some of the strip is the day's wind, and the
  // stops either side of the playhead are both the night's.
  await expect
    .poll(
      async () => (await stripWindStops(page)).some((stop) => !stop.night),
      {
        timeout: 30000,
      },
    )
    .toBe(true);
  const stops = await stripWindStops(page);
  const before = stops.filter((stop) => stop.x <= x).at(-1);
  const after = stops.find((stop) => stop.x >= x);
  expect(before?.night).toBe(true);
  expect(after?.night).toBe(true);
});

test("a red line is ruled at the time now, between the hours, and writes nothing by it", async ({
  page,
}) => {
  // 16:30 Irish time: half way from 16's column to 17's.
  const now = Date.parse(harmonie.runTime) + 2.5 * 3600000;
  await page.clock.setFixedTime(new Date(now));
  await page.goto("/?spot=brandon");
  await barUp(page);
  const mark = strip(page).locator(".ts-now[data-now]");
  // Red, and one line alone.
  await expect(mark).toHaveCount(1);
  expect(
    await mark.evaluate((line) => getComputedStyle(line).backgroundColor),
  ).toMatch(/^rgb\((2\d\d), (\d{1,2}), (\d{1,2})\)$/);
  // A line, and no words: the days under the strip and the hour over the
  // playhead say the time.
  await expect(strip(page).locator("svg text")).toHaveCount(0);
  const columns = stripAt(now);
  const at = columns.findIndex((c) => c.time === now - 1800000);
  expect(columns[at].hour).toBe(16);
  expect(columns[at + 1].hour).toBe(17);
  // Half way from where the playhead stands at 16:00 to where it stands at
  // 17:00.
  const a = await headOn(page, at);
  const b = await headOn(page, at + 1);
  expect(b).toBeGreaterThan(a);
  expect(Math.abs((await nowAt(page)) - (a + b) / 2)).toBeLessThan(1);
  // It is the clock's, not the selection's: moving the hours leaves it be.
  await headOn(page, at + 6);
  expect(Math.abs((await nowAt(page)) - (a + b) / 2)).toBeLessThan(1);
  // And it goes on with the clock: to 18:30, past 17's hour.
  await page.clock.setFixedTime(new Date(now + 2 * 3600000));
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect.poll(() => nowAt(page)).toBeGreaterThan(b + (b - a));
  expect(Math.abs((await nowAt(page)) - (a + 2.5 * (b - a)))).toBeLessThan(1);
});
