# Every screen, photographed

```sh
npm run screens                        # every screen, desktop and phone, dark and light
npm run screens -- -g "spot/"          # only the screens whose names match
SCREENS_THEME=dark npm run screens     # one theme
SCREENS_SIZES=small,tablet,wide npm run screens  # other widths: 320, 820, 1920
npm run screens -- --report            # the report again, from the last run
```

It builds the staged sample site, starts the real API in memory, and visits
every page, panel, dialog, menu, tour step, slider and error. The pictures and
the report land in `.screens/`, which git ignores: open `.screens/index.html`.
A theme takes about seven minutes.

## How it knows nothing was missed

Three checks, over the whole run. Each fails it, and names what to add:

- **Components.** The build is made whole and with source maps, and the
  browser reports every function a page ran. Each component written in a
  `.tsx` of the site must have been drawn on some screen. One that no run can
  draw is in `EXCUSED` in `scripts/screens.mjs`, with its reason, and the run
  fails again once the reason is gone.
- **Sliders.** Every slider in sight must have been moved to its start, its
  middle and its end.
- **Tabs.** Every tab in sight must have been opened.

A run narrowed with `-g` reports the gaps and does not fail on them. A state
of a component already drawn elsewhere (an empty list, a long name) is not
something these can know about, so think of those when a page is built.

## Adding a screen

Add an entry to `e2e/screens/catalogue.ts`: its section, a name, and a
`visit` that gets there as a rider would and calls `snap("a-state")` for each
picture, or `sweep(slider, "name")` for a slider.

## What each picture comes with

`.screens/report.json` holds, for each one, the accessibility faults found
(axe, WCAG 2.2 AA), the font sizes in use, the controls under 24 and 44
pixels, how far the page scrolls sideways, and anything still loading when
the picture was taken. `cut` lists words their own box cuts off, and `covered`
the words and controls with something else drawn over them. Faces in a stack
and whatever an open menu lies over are in `covered` too, and are meant.

## What is not real in them

The forecast is the end-to-end suite's sample, and so are the tide and the
listings. A place's picture from above is drawn, since the photographs are on
the data host. The coast and the roads come from the basemap's host: where
that cannot be reached the maps are drawn without them, and the run says so.
