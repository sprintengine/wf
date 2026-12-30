import { expect, scrubBar, test, timeSlider, type Page } from "./fixtures";

/**
 * The strip of hours a finger scrubs (src/TimeStrip.tsx), on a phone: the
 * chart's scrub bar, its foot. The playhead stands still in the middle, and
 * the browser's own scroll carries the hours under it, following the finger
 * frame by frame, to rest on an hour.
 */
test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});

/**
 * A finger dragged across the strip from `from` to `to` (shares of its
 * width), through the browser's own touch input.
 */
async function swipe(
  page: Page,
  scroller: ReturnType<Page["locator"]>,
  from: number,
  to: number,
) {
  const box = (await scroller.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const y = box.y + box.height / 2;
  const x = (share: number) => box.x + box.width * share;
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: x(from), y }],
  });
  const steps = 16;
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x(from + ((to - from) * i) / steps), y }],
    });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await cdp.detach();
}

test("the chart's strip on a phone is zoomed in to the hours, and a swipe moves the forecast's time", async ({
  page,
}) => {
  await page.goto("/?map");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  // The chart's foot is its time alone, with no spot chosen as with one.
  const strip = scrubBar(page).locator("[data-time-strip]");
  await expect(strip).toBeVisible({ timeout: 30000 });
  const across = Number(await strip.getAttribute("data-hours-across"));
  expect(across).toBeGreaterThanOrEqual(12);
  expect(across).toBeLessThanOrEqual(22);
  const start = Number(await timeSlider(page).inputValue());
  await swipe(page, strip.locator(".ts-scroll"), 0.85, 0.25);
  await expect
    .poll(async () => Number(await timeSlider(page).inputValue()))
    .toBeGreaterThan(start + 2);
});
