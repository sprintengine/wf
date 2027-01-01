import { expect, test } from "@playwright/test";
import {
  INFO_PAGES,
  siteNavGroups,
  spotLostFoundHref,
} from "../../force5/src/siteNav";
import { sessionRead, visitor } from "./clerk";

/**
 * Every page of the site, opened by someone signed in and by someone who is
 * not, on a computer and on a phone: something is drawn and nothing throws.
 *
 * The rest of the end-to-end suite signs in with a dev identity. The build here
 * has the identity provider's own package in it, as the live site has
 * (playwright.pages.config.ts), and a release runs the same file against
 * staging.
 *
 * The menu's rows and the information pages are read from the site, so a new
 * one is opened here without being asked for. A page that is in neither goes
 * in the list below.
 */
const everything = {
  market: true,
  community: true,
  comments: true,
  lostFound: true,
  events: true,
  sessions: true,
  points: true,
};
const PAGES = [
  ...new Set([
    ...siteNavGroups(everything).flatMap((group) =>
      group.rows.map((row) => row.href),
    ),
    ...INFO_PAGES.map((page) => page.href),
    "/?welcome",
    "/account",
    "/account#events",
    "/contributions",
    "/points",
    "/add-webcam",
    "/spot/brandon",
    "/stars",
    "/ai",
    "/track",
    "/dashboard",
    "/notifications",
    "/settings#notifications",
    "/settings#wind",
    "/help#stars",
    "/leaderboards",
    "/riders/nobody",
    "/friends?add=nobody",
    "/event/nothing",
    "/activity/nothing",
    "/award/nothing",
    spotLostFoundHref("brandon"),
    "/no-such-page",
  ]),
];

for (const signedIn of [true, false])
  for (const path of PAGES)
    test(`${path} opens, ${signedIn ? "signed in" : "signed out"}`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      // What the page's own boundary caught, and drew its message for
      // (ui/Failed.tsx), React says on the console alone.
      page.on("console", (message) => {
        if (message.type() === "error" && /\n\s+at /.test(message.text()))
          errors.push(message.text());
      });
      await visitor(page, signedIn);
      const drawn = async () => {
        // The landing page has no sign-in in it.
        if (signedIn && path !== "/?welcome") await sessionRead(page);
        // Long enough for what loads late to arrive, and to take the page down.
        await page.waitForTimeout(500);
        expect(errors).toEqual([]);
        await expect(page.locator("#root")).toContainText(/\w{3}/);
        await expect(page.getByText("This page didn’t load")).toHaveCount(0);
      };
      await page.goto(path);
      await drawn();
      // Again, with every bundle in the browser's cache: they arrive together
      // then, and two parts of a page that mounted in turn mount at once.
      await page.reload();
      await drawn();
    });
