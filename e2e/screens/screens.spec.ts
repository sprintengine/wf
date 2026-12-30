import { test } from "@playwright/test";
import { SCREENS } from "./catalogue";
import { TAKEN, withRig, type Theme } from "./rig";
import { readWorld } from "./world";

/**
 * Every screen in catalogue.ts, at a laptop's size and a phone's, dark and
 * light. Nothing here asserts how a screen looks: a screen fails when it
 * cannot be reached, and scripts/screens.mjs fails the run when a part of the
 * site was on none of them. docs/SCREENS.md says how to add one.
 */
const only = process.env.SCREENS_THEME;
const themes = (["dark", "light"] as Theme[]).filter(
  (theme) => !only || theme === only,
);

for (const screen of SCREENS)
  for (const size of TAKEN.filter(
    (size) =>
      !screen.sizes || screen.sizes.includes(size === "small" ? "phone" : size),
  ))
    for (const theme of themes)
      test(`${screen.section}/${screen.id} ${size} ${theme}`, async ({
        browser,
        baseURL,
      }) => {
        await withRig(
          {
            browser,
            baseURL: baseURL!,
            world: readWorld(),
            size,
            theme,
            as: screen.as,
            clock: screen.clock ?? "forecast",
            screen,
          },
          screen.visit,
        );
      });
