import {
  chooseChartModel,
  expect,
  scrubBar,
  test,
  type Page,
} from "./fixtures";

/** Where the scrub bar and the buttons over the chart stand, to a tenth of a pixel. */
const geometry = (page: Page) =>
  page.evaluate(() => {
    const rect = (selector: string) => {
      const r = document.querySelector(selector)!.getBoundingClientRect();
      return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10);
    };
    return {
      footer: rect(".map-footer"),
      bar: rect(".scrub"),
      strip: rect(".scrub .sb-strip"),
      search: rect("[data-chart-tools] [data-spot-search-open]"),
      layers: rect("[data-chart-tools] [data-layers-button]"),
      print: rect(".map-print .info-i"),
    };
  });

const MODEL_NAMES: Record<string, string> = {
  "icon-eu": "ICON-EU",
  ecmwf: "ECMWF",
  harmonie: "HARMONIE",
};

for (const width of [820, 1440]) {
  test(`every model the chart draws keeps the same scrub bar geometry at ${width}px`, async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date("2026-09-13T21:00:00Z"));
    await page.setViewportSize({ width, height: 900 });
    // A spot chosen: Brandon Bay, its card beside its ring.
    await page.goto("/?spot=brandon");
    await expect(scrubBar(page)).toBeVisible({ timeout: 30000 });
    await expect(page.locator(".map-model")).toContainText("ECMWF", {
      timeout: 30000,
    });
    await page.evaluate(() => document.fonts.ready);
    const baseline = await geometry(page);
    for (const model of ["icon-eu", "harmonie", "ecmwf"]) {
      await chooseChartModel(page, model);
      await expect(page.locator(".map-model")).toContainText(
        MODEL_NAMES[model],
        { timeout: 30000 },
      );
      await expect.poll(() => geometry(page)).toEqual(baseline);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    }
    // To the strip's end, where the hours are coarser: the bar stands still.
    await page.getByRole("slider", { name: "Forecast time" }).press("End");
    await expect.poll(() => geometry(page)).toEqual(baseline);
  });
}
