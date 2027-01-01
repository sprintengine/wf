import type { Browser, Page } from "@playwright/test";
import { BUYER, SELLER, expect, test } from "./fixtures";
import { STAFF } from "../community/people";

/**
 * The marketplace in the site's style, as a reader meets it: the classifieds
 * on a phone and a laptop, an ad, a seller and the sell form. What is asked is
 * what the brand promises (docs/BRAND.md) and what a thumb needs: ads with no
 * box or rule round them, prices as figures, the chart's stars, one "new" at
 * most, 44px targets and nothing wider than the screen.
 *
 * It stands on the baseline's fixtures (fixtures.ts) but reads them at the
 * real time, so the newest ad is minutes old and is marked new.
 */

const DEV_USER_KEY = "wingfoil:dev-user";

/** A page in a window of its own, signed in as `who`, at a phone's or a laptop's width. */
async function open(
  browser: Browser,
  baseURL: string | undefined,
  who: string,
  phone: boolean,
): Promise<Page> {
  const context = await browser.newContext({
    baseURL,
    viewport: phone
      ? { width: 390, height: 844 }
      : { width: 1440, height: 900 },
    isMobile: phone,
    hasTouch: phone,
  });
  await context.addInitScript(
    ([key, name]) => localStorage.setItem(key, name),
    [DEV_USER_KEY, who],
  );
  return context.newPage();
}

/** Nothing on the page is wider than the window. */
async function fits(page: Page) {
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(over, "horizontal overflow").toBeLessThanOrEqual(0);
}

const ads = (page: Page) => page.locator("main a[href^='/market/listing/']");

for (const phone of [true, false]) {
  const width = phone ? "a phone" : "a laptop";

  test(`browse is the classifieds on ${width}`, async ({
    browser,
    baseURL,
    baseline,
  }) => {
    const page = await open(browser, baseURL, BUYER, phone);
    await page.goto("/market");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Marketplace",
    );
    await expect(
      page.getByRole("heading", { level: 2, name: "7 listings" }),
    ).toBeVisible();
    await expect(ads(page)).toHaveCount(7);

    // No ad is ruled or boxed: space keeps them apart.
    const rule = await ads(page)
      .first()
      .evaluate((a) => {
        const style = getComputedStyle(a);
        return [style.borderTopWidth, style.borderLeftWidth];
      });
    expect(rule).toEqual(["0px", "0px"]);
    // Two up on a phone, more where there is room.
    const tops = await ads(page).evaluateAll((all) =>
      all.slice(0, 2).map((a) => Math.round(a.getBoundingClientRect().top)),
    );
    expect(tops[0]).toBe(tops[1]);

    // The price is a figure, in the mono face.
    const price = ads(page).first().getByText(/^€\d/);
    await expect(price).toHaveCSS("font-family", /Inter/);

    // One ad on the view, the newest, is marked new, in words.
    const fresh = page.locator("main [data-fresh]");
    await expect(fresh).toHaveCount(1);
    await expect(fresh).toHaveText("new");
    await expect(
      ads(page)
        .filter({ hasText: baseline.noPhoto.title })
        .locator("[data-fresh]"),
    ).toHaveCount(1);

    // The seller's stars are the chart's, named for a screen reader.
    await expect(
      ads(page)
        .first()
        .getByRole("img", { name: /out of 5/ }),
    ).toBeVisible();

    // A category is a chip, filled when it is chosen, and narrows the ads.
    const wings = page
      .getByRole("group", { name: "Category" })
      .getByRole("button", { name: "Wings" });
    if (phone) {
      // Drawn 32px tall, with a band across it that reaches a thumb's 44.
      const reach = await wings.evaluate(
        (el) => parseFloat(getComputedStyle(el, "::before").height) || 0,
      );
      expect(reach).toBeGreaterThanOrEqual(44);
    }
    await wings.click();
    await expect(wings).toHaveAttribute("aria-pressed", "true");
    await expect(wings).toHaveCSS("font-style", "normal");
    await expect(wings).toHaveCSS("font-family", /Inter/);
    await expect(
      page.getByRole("heading", { name: "1 listing" }),
    ).toBeVisible();
    await fits(page);
    await page.context().close();
  });

  test(`an ad, its seller and the sold stamp on ${width}`, async ({
    browser,
    baseURL,
    baseline,
  }) => {
    const page = await open(browser, baseURL, BUYER, phone);
    await page.goto(`/market/listing/${baseline.reviewed.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      baseline.reviewed.title,
    );
    // The ad is the one soft card, and the price its big figure.
    await expect(page.getByText("€900", { exact: true }).first()).toHaveCSS(
      "font-family",
      /Inter/,
    );
    // Rated five by the buyer: the seller's stars, and the buyer's own.
    await expect(
      page.getByRole("img", { name: "5 out of 5" }).first(),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Details" })).toBeVisible();
    // How to buy safely, in a quiet notice: its one sign, and no puffin.
    const advice = page.getByRole("complementary", { name: "Buying safely" });
    await expect(advice).toContainText("never send a deposit");
    await expect(advice.locator("svg")).toHaveCount(1);
    await fits(page);

    // The seller, with their figures and their history in tabs.
    await page.getByRole("link", { name: /Maeve Doyle/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Maeve Doyle",
    );
    const reviews = page.getByRole("tab", { name: "Reviews (1)" });
    await reviews.click();
    await expect(reviews).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText(/Met me at the slip/)).toBeVisible();
    await fits(page);

    // Sold: the price struck through, and said in words.
    await page.goto(`/market/listing/${baseline.sold.id}`);
    await expect(page.getByText("Sold", { exact: true })).toBeVisible();
    await expect(page.getByText("This item has been sold")).toBeVisible();
    await expect(page.locator("main .line-through")).toHaveCount(1);
    await page.context().close();
  });

  test(`the sell form and the account on ${width}`, async ({
    browser,
    baseURL,
    // The seller has a profile and seven ads, whichever test runs first.
    baseline: _baseline,
  }) => {
    const page = await open(browser, baseURL, SELLER, phone);
    await page.goto("/market/sell");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "What are you selling?",
    );
    for (const name of ["Photos", "Details", "Price and place", "Description"])
      await expect(
        page.getByRole("heading", { name, exact: true }),
      ).toBeVisible();
    await page.getByRole("button", { name: "Publish listing" }).click();
    await expect(
      page.getByText(/title of at least 4 characters/),
    ).toBeVisible();
    await fits(page);

    await page.goto("/market/me");
    await expect(page.getByRole("heading", { name: "Live (7)" })).toBeVisible();
    const saved = page.getByRole("tab", { name: "Saved" });
    await saved.click();
    await expect(saved).toHaveAttribute("aria-selected", "true");
    await fits(page);
    await page.context().close();
  });
}

test("a first ad asks about the gear, not the seller", async ({
  browser,
  baseURL,
  request,
}) => {
  const headers = { Authorization: "Bearer dev:niamh" };
  const page = await open(browser, baseURL, "niamh", true);
  await page.goto("/market/sell");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "What are you selling?",
  );
  await expect(page.getByText("niamh@example.com")).toBeVisible();
  for (const name of ["Handle", "Nickname", "About you"])
    await expect(page.getByLabel(name)).toHaveCount(0);

  await page.getByLabel("Title").fill("Harness, hardly used");
  await page.getByLabel("Category").selectOption("safety");
  await page.getByLabel("Condition").selectOption("good");
  await page.getByRole("textbox", { name: "Price" }).fill("60");
  await page.getByLabel("County").selectOption("Dublin");
  await page
    .getByRole("textbox", { name: "Description" })
    .fill("Worn for a handful of sessions, size medium.");
  await page.getByRole("button", { name: "Change contact email" }).click();
  const email = page.getByLabel("Contact email");
  await email.fill("nope");
  await page.getByRole("button", { name: "Publish listing" }).click();
  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await email.fill("gear@example.com");
  await fits(page);
  await page.getByRole("button", { name: "Publish listing" }).click();
  await expect(page).toHaveURL(/\/market\/listing\/[^/]+$/);

  const me = await (await request.get("/api/market/me", { headers })).json();
  expect(me.profile.contactEmail).toBe("gear@example.com");
  // Gone again, so no other spec counts it.
  for (const { id } of me.listings)
    await request.post(`/api/market/listings/${id}/status`, {
      headers,
      data: { status: "removed" },
    });
  await page.context().close();
});

for (const phone of [true, false])
  test(`a reported listing is taken down on ${phone ? "a phone" : "a laptop"}`, async ({
    browser,
    baseURL,
    request,
  }) => {
    // Another seller's, and gone again by the end, so no other spec counts it.
    const crook = { Authorization: "Bearer dev:rory" };
    await request.put("/api/market/me", {
      headers: crook,
      data: { displayName: "Rory", contactEmail: "rory@example.com" },
    });
    const title = "Brand new wing, half price";
    const made = await request.post("/api/market/listings", {
      headers: crook,
      data: {
        title,
        description: "Pay by bank transfer first and I will post it to you.",
        category: "wing",
        condition: "new",
        priceCents: 20000,
        currency: "EUR",
        county: "Dublin",
        photos: [],
      },
    });
    const { id } = await made.json();

    const buyer = await open(browser, baseURL, BUYER, phone);
    await buyer.goto(`/market/listing/${id}`);
    await buyer.getByRole("button", { name: "Report this listing" }).click();
    await fits(buyer);
    await buyer.getByLabel("Anything to add?").fill("Wants a transfer first");
    await buyer.getByRole("button", { name: "Send report" }).click();
    await expect(
      buyer.getByRole("heading", { name: "Thanks, that has been sent" }),
    ).toBeVisible();
    await buyer.goto("/market/me/reports");
    await expect(buyer.getByRole("tab", { name: "Profile" })).toBeVisible();
    await expect(buyer.getByRole("tab", { name: "Reports" })).toHaveCount(0);

    const staff = await open(browser, baseURL, STAFF, phone);
    await staff.goto("/market/me/reports");
    const row = staff
      .getByRole("list", { name: "Reported listings" })
      .getByRole("listitem")
      .filter({ hasText: title });
    await expect(row.first()).toContainText("Wants a transfer first");
    await fits(staff);
    await row.first().getByRole("button", { name: "Take down" }).click();
    const dialog = staff.getByRole("dialog");
    await dialog.getByLabel("Why?").fill("It asks for money up front");
    await dialog.getByRole("button", { name: "Take down" }).click();
    await expect(row).toHaveCount(0);

    await buyer.goto(`/market/listing/${id}`);
    await expect(
      buyer.getByRole("heading", { name: "This listing has gone" }),
    ).toBeVisible();
    const seller = await open(browser, baseURL, "rory", phone);
    await seller.goto("/market/me");
    await expect(
      seller.getByText("It asks for money up front").first(),
    ).toBeVisible();
    await fits(seller);
    for (const page of [buyer, staff, seller]) await page.context().close();
  });

test("a URL that is not a page says so, and the way back", async ({ page }) => {
  await page.goto("/market/no-such-page");
  await expect(
    page.getByRole("heading", { name: "That page does not exist" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Browse listings" }),
  ).toBeVisible();
});
