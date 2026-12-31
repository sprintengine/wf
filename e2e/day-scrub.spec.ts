import { expect, mapDock, test, type Page } from "./fixtures";
import { SAMPLE_CLOCK } from "./columns";

/**
 * The finder's time picker (src/DayScrub.tsx): the hours of the one day the
 * finder shows, first light to last, and a thumb that says the hour. It
 * follows the pointer between the hours and comes to rest on one the
 * forecast has. It has no forecast in it: the cards say the wind.
 */

/** The finder in the afternoon, so today has hours behind it and ahead. */
const AFTERNOON = new Date(SAMPLE_CLOCK.getTime() - 7.5 * 3600000);

const picker = (page: Page) => mapDock(page).locator("[data-day-scrub]");
const thumb = (page: Page) => picker(page).locator("[data-hour-when]");
const track = (page: Page) => picker(page).locator("[data-hour-track]");

async function open(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.clock.setFixedTime(AFTERNOON);
  await page.goto("/");
  await expect(picker(page)).toBeVisible({ timeout: 30000 });
}

/** The middle of the thumb, in the page. */
async function thumbAt(page: Page) {
  const box = (await thumb(page).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test("beside the list a drag of the thumb moves the hour as it passes, and it comes to rest on an hour", async ({
  page,
}) => {
  await open(page, 1440, 900);
  await expect(thumb(page)).toHaveText(/^\d\d:00$/);
  await expect(picker(page).locator("[data-now]")).toHaveCount(1);
  const start = await thumbAt(page);
  const box = (await track(page).boundingBox())!;
  const said = new Set<string>();
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  // Back towards first light, under the pointer all the way.
  const to = box.x + 60;
  for (let i = 1; i <= 24; i++) {
    const x = start.x + ((to - start.x) * i) / 24;
    await page.mouse.move(x, start.y);
    await expect
      .poll(async () => Math.abs((await thumbAt(page)).x - x))
      .toBeLessThan(8);
    said.add((await thumb(page).textContent())!);
  }
  expect(said.size).toBeGreaterThanOrEqual(4);
  await page.mouse.up();
  const hour = (await thumb(page).textContent())!;
  await expect(track(page)).toHaveAttribute("aria-valuetext", `Today ${hour}`);
  await expect(page.locator("[data-picked-hour]").first()).toHaveAttribute(
    "data-picked-hour",
    hour,
  );
  // At rest it stands over that hour's own figure.
  const mark = (await picker(page).locator(".ds-mark.is-on").boundingBox())!;
  await expect
    .poll(async () =>
      Math.abs((await thumbAt(page)).x - (mark.x + mark.width / 2)),
    )
    .toBeLessThan(2);
});

test("the browser's own thumb has nothing drawn on it", async ({ page }) => {
  // An iPhone's style sheet gives it a shadow, a square round ours. Chromium
  // has none, so the rule that takes it off is read from the sheets.
  await open(page, 1440, 900);
  const shadow = await page.evaluate(() => {
    const found: string[] = [];
    const read = (rules: CSSRuleList) => {
      for (const rule of rules)
        if (rule instanceof CSSStyleRule) {
          if (/\.ds-input::-webkit-slider-thumb(,|$)/.test(rule.selectorText))
            found.push(rule.style.boxShadow);
        } else if ("cssRules" in rule) read(rule.cssRules as CSSRuleList);
    };
    for (const sheet of document.styleSheets) {
      try {
        read(sheet.cssRules);
      } catch {
        // Another origin's.
      }
    }
    return found;
  });
  expect(shadow).toContain("none");
});

test.describe("on a phone", () => {
  test.use({ isMobile: true, hasTouch: true });

  test("the picker is one slim line that opens under a finger and folds away after", async ({
    page,
  }) => {
    await open(page, 390, 844);
    // At rest the hour alone: no day's name and no figures.
    const day = picker(page).locator("[data-finder-day]");
    const figure = picker(page).locator(".ds-mark").first();
    await expect(picker(page)).toHaveAttribute("data-day-scrub", "folded");
    await expect(day).toHaveCSS("opacity", "0");
    await expect(figure).toHaveCSS("opacity", "0");
    // The first hour and the last are named at the two ends, and no figure
    // stands on another.
    const ends = await track(page).evaluate((el: HTMLInputElement) =>
      [el.min, el.max].map((t) =>
        new Date(Number(t)).toLocaleTimeString("en-GB", {
          timeZone: "Europe/Dublin",
          hour: "2-digit",
          minute: "2-digit",
        }),
      ),
    );
    const marks = await picker(page)
      .locator(".ds-mark:visible")
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { text: el.textContent, left: r.left, right: r.right };
        }),
      );
    expect(`${marks[0].text}:00`).toBe(ends[0]);
    expect(`${marks.at(-1)!.text}:00`).toBe(ends[1]);
    for (let i = 1; i < marks.length; i++)
      expect(marks[i].left - marks[i - 1].right).toBeGreaterThan(8);
    const before = (await thumb(page).textContent())!;
    const box = (await track(page).boundingBox())!;
    const from = await thumbAt(page);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: string, x?: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type: type as "touchStart",
        touchPoints: x === undefined ? [] : [{ x, y: from.y }],
      });
    await touch("touchStart", from.x);
    const to = box.x + 40;
    for (let i = 1; i <= 12; i++) {
      await touch("touchMove", from.x + ((to - from.x) * i) / 12);
      await page.waitForTimeout(16);
    }
    // Held, it says the day and the hours; let go, it folds away.
    await expect(picker(page)).toHaveAttribute("data-day-scrub", "open");
    await expect(day).toHaveText("Today");
    await expect(day).toHaveCSS("opacity", "1");
    await expect(figure).toHaveCSS("opacity", "1");
    await touch("touchEnd");
    await expect(picker(page)).toHaveAttribute("data-day-scrub", "folded");
    await expect(day).toHaveCSS("opacity", "0");
    await expect(thumb(page)).not.toHaveText(before);
    await expect(track(page)).toHaveAttribute(
      "aria-valuetext",
      /^Today \d\d:00$/,
    );
    // The next day: its own hours, with no now on them.
    await expect(
      picker(page).getByRole("button", { name: "Previous day" }),
    ).toBeDisabled();
    await picker(page).getByRole("button", { name: "Next day" }).tap();
    await expect(picker(page)).toHaveAttribute("data-day-scrub", "open");
    await expect(day).toHaveText("Tomorrow");
    // Folded, the thumb still says that it is not today.
    await expect(picker(page)).toHaveAttribute("data-day-scrub", "folded");
    await expect(thumb(page)).toHaveText(/^[A-Z][a-z]{2} \d\d:00$/);
    await expect(track(page)).toHaveAttribute("aria-valuetext", /^Tomorrow /);
    await expect(picker(page).locator("[data-now]")).toHaveCount(0);
  });
});
