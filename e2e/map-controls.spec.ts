import {
  SITE_ROW_TEXTS,
  SITE_ROWS,
  closeLayers,
  FIELD_KEY,
  expect,
  fieldChoice,
  layerTile,
  layersButton,
  layersSheet,
  openFromMenu,
  openLayers,
  openMenu,
  scrubBar,
  setLayer,
  siteNav,
  siteRow,
  test,
} from "./fixtures";

test("the chart's controls: the search at the top left, Layers and the menu at the top right, the menu by keyboard, with the credits behind the i", async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 844 });
  await page.goto("/?map");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  const tools = page.locator("[data-chart-tools]");
  // No zoom buttons and no "all of Ireland" over the chart: a finger
  // pinches, a wheel turns, the keys zoom the focused map.
  for (const name of ["Show all of Ireland", "Zoom in", "Zoom out"])
    await expect(page.getByRole("button", { name, exact: true })).toHaveCount(
      0,
    );
  // Four round buttons: the search, then Layers, Events and the menu.
  await expect(tools.getByRole("button")).toHaveCount(4);
  for (const name of ["Search spots", "On the map", "Events", "Site menu"])
    await expect(
      tools.getByRole("button", { name, exact: true }),
    ).toBeVisible();
  // Clear of the scrub bar, with no top bar over them.
  await expect(page.locator("[data-top-bar]")).toBeHidden();
  const box = (await layersButton(page).boundingBox())!;
  const bar = (await page.locator(".map-footer").boundingBox())!;
  expect(box.y + box.height).toBeLessThan(bar.y);
  expect(box.y).toBeLessThan(30);
  // The menu is the site's navigation, in its groups, by keyboard, and no
  // layers in it: they are the Layers sheet.
  const menu = tools.getByRole("button", { name: "Site menu" });
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(siteRow(page, "Chart")).toBeFocused();
  await expect(siteNav(page).getByRole("link")).toHaveText(SITE_ROW_TEXTS);
  await expect(
    page.getByRole("dialog", { name: "Site menu" }).getByText("On the map"),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  // Layers opens its sheet: the map's colours across its head, then a row
  // for each thing else, its control at its right.
  await expect(layersSheet(page)).toHaveCount(0);
  await layersButton(page).click();
  await expect(layersButton(page)).toHaveAttribute("aria-expanded", "true");
  const sheet = layersSheet(page);
  await expect(sheet).toBeVisible();
  await expect(
    sheet.getByRole("group", { name: "Colour the sea by", exact: true }),
  ).toBeVisible();
  await expect(sheet.locator("[data-layers-row]")).toHaveText([
    /^Measured wind/,
    /^Currents/,
    /^Depths/,
    "Moving wind lines",
    "Compass round your spot",
    /^Satellite photo/,
    /^Wind model/,
    "Zoom",
    /^Activities/,
    "Events",
    "Lost and found",
  ]);
  // What colours the map is the field, chosen above the layers, not a layer.
  for (const name of ["Coloured wind", "Tidal depth", "Rain"])
    await expect(layerTile(page, name)).toHaveCount(0);
  // The depths are one switch, off until a rider asks.
  await expect(layerTile(page, "Depths")).toHaveAttribute(
    "aria-checked",
    "false",
  );
  // The wind's particles, on at first, and the wind measured at the
  // stations, off on the full chart.
  await expect(layerTile(page, "Moving wind lines")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(layerTile(page, "Measured wind")).toHaveAttribute(
    "aria-checked",
    "false",
  );
  // Wind colours the map, the particles staying on over it.
  await fieldChoice(page, "Wind").click();
  await expect(fieldChoice(page, "Wind")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(layerTile(page, "Moving wind lines")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await closeLayers(page);
  // A layer switched on stays on.
  await setLayer(page, "Currents", true);
  await page.reload();
  await openLayers(page);
  await expect(layerTile(page, "Currents")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await closeLayers(page);
  await setLayer(page, "Currents", false);
  // The key is in the menu, in a dialog rather than on the chart.
  await openFromMenu(page, "About the map");
  await expect(
    page.getByRole("dialog", { name: "About the map" }),
  ).toContainText("how deep the water is when the tide is at its lowest");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The credits, linked, behind the i.
  await page.getByRole("button", { name: "Where our data comes from" }).click();
  const print = page.getByRole("dialog", { name: "Where our data comes from" });
  await expect(
    print.locator('a[href="https://www.openstreetmap.org/copyright"]'),
  ).toBeVisible();
  await expect(
    print.locator('a[href="https://openfreemap.org/"]'),
  ).toBeVisible();
  await expect(print).toContainText("EMODnet");
  await expect(print).toContainText("Do not use this map for navigation");
});

test("the map's information is one dialog over the dimmed chart, from the menu's About", async ({
  page,
}) => {
  // The tidal depth on: the Tide field, as a rider who left it so.
  await page.addInitScript(
    (key) => localStorage.setItem(key, "tide"),
    FIELD_KEY,
  );
  // And Brandon Bay chosen, from the link: the stars' link names it.
  await page.goto("/?spot=brandon");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  // Its key is not drawn on the chart, nor anything of the dialog's until asked.
  await expect(page.locator(".foil-key")).toHaveCount(0);
  await expect(page.locator(".map-info")).toHaveCount(0);
  const menu = page.getByRole("button", { name: "Site menu" });
  await openFromMenu(page, "About the map");
  const info = page.getByRole("dialog", { name: "About the map" });
  await expect(info).toBeVisible();
  // A rail of parts, the key chosen; each part in its own panel beside it.
  expect(
    await info
      .getByRole("tab")
      .evaluateAll((tabs) => tabs.map((tab) => tab.getAttribute("aria-label"))),
  ).toEqual([
    "The map’s key",
    "Stars",
    "Wind & gusts",
    "Forecast models",
    "Water depth",
    "Currents",
    "Waves",
    "Weather",
    "Satellite",
    "Sources & credits",
    "About",
  ]);
  await expect(
    info.getByRole("tab", { name: "The map’s key" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(info.getByRole("heading", { name: /^The spots/ })).toBeVisible();
  await info.getByRole("tab", { name: "Water depth" }).click();
  await expect(info.getByRole("tabpanel")).toContainText(
    "Deep enough, 1 m or more",
  );
  // The arrows walk the rail.
  await page.keyboard.press("ArrowDown");
  await expect(info.getByRole("tab", { name: "Currents" })).toBeFocused();
  await info.getByRole("tab", { name: "Sources & credits" }).click();
  await expect(info.getByRole("tabpanel")).toContainText(
    "Do not use this map for navigation",
  );
  // Every wave model's licence credit, Copernicus Marine's in its own words.
  await expect(info.getByRole("tabpanel")).toContainText(
    "Generated using E.U. Copernicus Marine Service Information; https://doi.org/10.48670/moi-00025",
  );
  // Modal, over a scrim: the page behind is dimmed and cannot be reached.
  expect(await info.evaluate((el) => el.matches(":modal"))).toBe(true);
  expect(
    await info.evaluate(
      (el) => getComputedStyle(el, "::backdrop").backgroundColor,
    ),
  ).not.toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/);
  await page.keyboard.press("Escape");
  await expect(info).toHaveCount(0);
  await expect(menu).toBeFocused();
  // The stars are explained in it, with the way on to the page that works
  // them through for the spot in view; the scrub bar has no "?" of its own.
  await expect(
    scrubBar(page).getByRole("button", { name: "How the stars work" }),
  ).toHaveCount(0);
  await openFromMenu(page, "About the map");
  await info.getByRole("tab", { name: "Stars" }).click();
  await expect(info.locator("#map-info-stars")).toBeAttached();
  await expect(
    info.getByRole("link", { name: "Read more about how the stars work →" }),
  ).toHaveAttribute("href", "/stars?spot=brandon");
});

for (const width of [800, 1440]) {
  test(`the menu is the forecast, your settings, help and more, in named groups, at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/?map");
    await expect(page.locator(".spot-marker")).toHaveCount(149, {
      timeout: 30000,
    });
    const menu = page.getByRole("button", { name: "Site menu" });
    await openMenu(page);
    const finder = siteRow(page, "Spot finder");
    const at = async (name: string) =>
      (await siteRow(page, name).boundingBox())!;
    const rows = await Promise.all(SITE_ROWS.map(at));
    // In one column, down the menu in order, with a wider gap between the
    // groups than between the rows of one.
    for (const [i, box] of rows.entries()) {
      expect(box.x).toBe(rows[0].x);
      if (i) expect(box.y).toBeGreaterThan(rows[i - 1].y);
    }
    const step = (i: number) => rows[i].y - rows[i - 1].y;
    // Settings stands alone in its group: the gap before About is a group's.
    expect(step(2)).toBeGreaterThan(step(1) + 10);
    expect(step(3)).toBeGreaterThan(step(1) + 10);
    expect(step(6)).toBeGreaterThan(step(5) + 10);
    await finder.click();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(page).toHaveURL(/\/$/);
    // Under 1100 px the finder opens on its map, the list a switch away.
    await expect(
      width < 1100
        ? page.locator('[data-narrow-foot="map"]')
        : page.locator("[data-spot-finder]"),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });
}
