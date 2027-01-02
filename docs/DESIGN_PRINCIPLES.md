# Design principles

What the theme cannot decide. `ui/theme.css` holds every design value the site
draws with, and `ui/` holds the components built from it; this file holds the
rules that say how to use them, and the dated rulings behind those rules. What
the site looks like, and the kit's parts, are in [BRAND.md](BRAND.md).

wingfoil.ie is a map with tools over it, a Spot finder and a page for each
spot, and content sections (Use with AI, the marketplace, the community) that
are pages rather than chrome. On the map, the map is the product, and
everything else has to earn the pixels it covers the sea with.

Since November 2026 the site is premium, modern and flat: dark by default and
white as the other theme, Inter for everything, sentence case, structure by
space and soft cards (ruling of 2026-11-01).

---

## The accent rule

**One filled button per view.** `bg-accent` is the filled action, and a view
gets one at most: Sell in the marketplace's bar, Retry in an error state,
never two at once. A second filled button does not add emphasis,
it removes it. In the kit it is `<Button variant="primary">`, filled in ink
(white in the dark theme), and the kit writes the accent fill nowhere else.

Everything else that can be pressed is outlined (the default), soft (a grey
fill, a second action in a card) or quiet (no edge until the pointer is over
it). Over moving water this is not timidity: a screen of filled buttons over
the map is unreadable. A pressed toggle is filled in ink as well as
marked `aria-pressed`, and that is not a second filled action. A pressed chip
is quieter: it is filled in a soft grey with its words in ink and semibold,
where an off chip is outlined (2026-12-07). The map's layer chips alone glow
in their layer's colour instead (`Chip variant="lit"`, 2026-11-07).

A destructive confirmation is a dialog, a view of its own, and its answer is
`variant="danger"`, red words in an outlined button, because what it confirms
cannot be taken back.

## The warm rule

**Warm is not an accent.** `now`, `warn` and `warn-ground` mean one of two
things and nothing else: _this instant_ (the now-marker) or _this is degraded_
(a stale snapshot, a failed fetch, an error, a field that is wrong, a
destructive answer). Warm is never used to make something stand out.

Met Éireann's yellow, orange and red (`met-*`) mean their warning levels and
nothing else: the square of a `Notice` or a `NoticeMark`, always with the
level in words beside it.

## The mark rule

**The thing shown is marked flat, and nothing else.** The chosen hour is
outlined inside its column, the open spot's light stands a size up, a red line
marks the time now, and a spot that is offshore is struck through or tagged in
red. Nothing is lifted on a card, circled, or drawn or written by hand (see
2026-11-01). A mark does not write a verdict beside it (the information rule).
The red accent is never a fill, never a control, never a status: a warning is
`warn`, a different red that means degraded. Its strokes are `pen`; its words
are `pen-ink`.

## The information rule

**Present information, don't comment on it.** The chart, the dock, the Spot
finder and the spot page show the wind, the stars, the hours, the figures and
plain labels, and leave the reading of them to the rider. No verdict or advice
in the house voice: not "Go after lunch: four stars on a 5 m", not "Go 13–16,
shallow after 3". Highlighting the key hours is fine (the stars, the outline
round the chosen hour, the line at now, a tint), and so is a label that says
what a figure is ("14.4 °C, M3 weather buoy, 50 km from here").

## The wind rule

**Wind colours mean wind speed and nothing else.** The fourteen
`--color-wind-k*` stops are the `PALETTE` in `force5/src/weather.ts`. They are
speed bands, not safety ratings and not ability ratings, and they are the only
way colour may describe wind. No other element, state or category borrows them.
They are the same for every rider: the stars are the rider's, the colours are
not (2026-10-19). The Wind chip's glow in the map's dock is the ramp's mid
green: a swatch of the field the chip turns on, so it still means wind speed
(2026-11-07).

They do not re-theme. A colour that means 35 knots means 35 knots in white and
in dark, as the now-marker, the gust cap, the weather's colours and Met
Éireann's levels do not.

A legend is generated from those stops, never restated: a legend that copies
the ramp by hand is how the legend and the map drifted apart before.

On the map, **shape carries kind and colour carries the reading.** A spot
marker says riding spot, operator, club or area by its shape (round, squared,
dashed); colour on a marker only ever means wind. The full chart has no
spots (2026-12-31). On the finder's map a spot with a pill (beside
the list, its card in view; on the phone's map, one of the best five in view)
is a round-ended pill, filled in its stars' colour
(neutral, dark with light words, with no stars or saying the waves), saying
what the map shows with its unit, its arrow alone red offshore (2026-11-15);
every other spot is a bead, a small off-white dot (2026-11-08). A
weather station or buoy is a squarer, smaller tag in the buoy's gold, its wind
as it was measured. A forecast is never gold.

## What structure is made of

Structure is **space and soft cards** (ruling of 2026-11-01). A page is the
ground; sections are kept apart by space, under a `Heading` with no rule;
things that belong together sit in a soft card (`Card`, `bg-sunken
rounded-surface`), and cards are kept apart by space too. Inside a card,
division is `border-line`, the hairline, and nothing heavier. A list of named
things with a value is `Rows`.

**Over the map, a box floats and is opaque**: the ground, a card's corner and
`shadow-float` (`Card kind="float"`), with a faint edge in dark. A translucent
panel over a moving map is a second, blurred map, and the blur costs a phone
every frame. Glass survives only as a badge over a photograph
(`Tag tone="glass"`), and goes solid for a reader who asks for less
transparency.

**Four kinds of box, told apart by their place, not by a frame**: the soft
card on a page, the floating box over the map, the sheet (a dialog, the dock,
the menu: a sheet's corner and a deeper shadow) and the capsule, for what is
pressed. If a new thing fits none of them, the answer is usually that it
should be a section under a heading instead.

None of them has a frame, a double, heavy or ink rule, a paper grain, a sheen
or a gradient.

## Ceilings

**Type.** Two faces under three names: `font-body` Inter for everything,
headings included; `font-mono`, Inter too, for figures and small labels at
even width; `font-display` Fraunces for the wordmark, the Force 5 lettering and
a spot's name as the title of its own page, and nothing else. Every word is in sentence case;
nothing is set in capitals with its letters spaced. Named steps from 11px to
48px: `caption` 11, `eyebrow` and `label` 12, `body` 13, `prose` 15, `input`
16, `lead` 19, `figure` 19, `big` 40 (32 on a phone), `reading` 48.

- 11px (`text-caption`) is the floor, for small figures and the small print.
- One page heading per page (`Heading level="page"`). One `reading` per view:
  the wind speed is the number the product exists to show, and a second thing
  that size competes with it.
- `prose` is the few sentences there are, a card's heading and a row's name;
  `lead` is a section's heading or a dialog's title; `figure` is the number a
  row is about.
- A field on a coarse pointer is set at `input` (`pointer-coarse:text-input`,
  as `ui/control.ts`, `SearchField` and `SpotSearch` do): a phone zooms into a
  focused field whose text is under 16px.
- Five weights: 400, 500, 600, 700, and 800 (`font-extrabold`) for the
  wordmark's weight alone.

**Radius.** Three corners by size, and the capsule (ruling of 2026-10-24,
kept): `control` is 10 (a field, a tooltip, a key), `surface` is 14 (a card, a
box on the chart), `dialog` is 18 (a sheet: a dialog, the dock, the menu; a
sheet on the foot of the screen rounds its top corners only, the menu its
facing edge), and `pill` and `full` are a capsule, for what is pressed:
buttons, chips, tags, segmented controls and search fields. `mark` (5) is the
small square of a `NoticeMark`.

**Elevation.** Only what floats casts a shadow: `shadow-float` (anything on the
map, a popover, a tooltip), `shadow-sheet` (a dialog, the menu, a level
deeper) and `shadow-dock` (the sheet's stack cast upward, for the dock on the
foot of the screen). `shadow-marker` lifts a light or a small floating button;
`shadow-control` is the chosen segment's lift and a switch's thumb. A card on a
page casts none. Everything at the same height casts the same shadow.

**Colour.** Ink on the ground and the soft grey of a card are the structure;
the chart's magenta marks the best of something (and the focus ring); the red
accent marks the time now and what is off. The sea tints, the land and the
depth ink draw the map itself. The only other families are warm (now or
degraded), green (`ok`, one liveness mark), Met Éireann's warning levels, the
weather's state, the stars, the wind, the wave height's ramp (`--color-waves-*`),
the sky's (`--color-sky-*`) and the map's layer chips' glows (`glow-*`, 2026-11-07). A further family is
a design change, not an implementation detail.

**Text contrast.** At least 4.5:1 for every word, in both themes. `ink-muted`
is the floor for text, on the ground and on `sunken`. `line-strong` and
`ink-disabled` (the same step) are for strokes, icons and disabled controls,
where 3:1 is the bar, and are never used for text that is merely low priority:
disabled means unavailable. The red accent's marks are `pen` (a stroke); its
words are `pen-ink`. Rain's blue and the stars' colours are marks, never
words.

**Tap targets.** Nothing that is pressed is shorter than 44px on a coarse
pointer (`min-h-touch`). A control drawn smaller keeps its drawn size and grows
its hit area instead, down the block axis only when its neighbours are close
along the inline one.

**Focus.** One ring, for the keyboard only (a control pressed with a mouse
lets the focus go, so a key pressed later does not ring it,
ui/useClickLeavesNoRing.ts; the spot page's graphs carry it on the cursor's
tag, never round the graph): 2px of `focus`, the chart's
magenta, 2px clear of the control (`RING` in `ui/tv.ts`), on every control. A
field whose box holds the focus takes an ink edge and a soft ring of the
accent instead; a search field only lifts a step (`raised`), with no edge or
ring. Nothing wears the ring by default: a dialog, the menu's drawer opened
with a mouse or a finger, and the tour's card take the focus themselves as
they open, so nothing in them is ringed before a key is pressed.

**Motion.** Short and functional: a dialog arriving, a sheet rising, the menu
sliding in, a placeholder breathing. Every one is skipped for a reader who asks
for less motion (`motion-reduce:`, or `prefers-reduced-motion` in the theme's
utilities), and the scrim's blur goes solid for one who asks for less
transparency.

**Words that do not fit.** Words are never cut off with three dots. A name, a
place or a sentence wraps, and its box grows. Where a line cannot grow (a row
of a side list, a podium's step, a chip), it is a `FadeText`: it fades out at
its end, and runs across to show the rest while the pointer is over it or over
the link or button it is in, and while the keyboard is on that. A finger cannot
hover, and some readers ask for less motion: for both, a `FadeText` wraps and
hides nothing. The start of something longer, whose whole is a press away (a
message under its thread's title), is an `Excerpt`: it wraps, and only its last
words fade. `npm run ui:lint` refuses `truncate`, `line-clamp-*` and
`text-overflow: ellipsis`.

**No status dots.** A state is said in words, with weight or a filled tag
behind them ("New", "2 new", "Reported"), or by the control itself being
filled. Never a small coloured dot: not for unread, not for a filter in use,
not for live, not for a step reached. A place's bead on the map and the unlit
places of the stars are not states, and stay.

**Nothing is explained that shows for itself.** A heading, a label and a button
say what a thing is, and nothing under them says it again: no line about what a
page is for, how a control works, where a thing will turn up, or how a picture
was made. An empty list is its title and its button. What stays is what a
person cannot see and would want to know first, in one short line: who will see
something, what cannot be undone, why something failed, and what the law, a
licence or safety asks for, in the quietest place that works.

**Every width.** A screen is looked at on a small phone (320px), a phone (390),
a tablet (820), a laptop (1440) and a wide monitor (1920). At each, nothing
lies over anything else, nothing is cut off, and the page does not scroll
sideways.

**Hover** is for a mouse. `hover:` only applies under
`(hover: hover) and (pointer: fine)`, so a finger's tap never leaves a control
inked; a hover in plain CSS goes inside the same `@media` (the map's
stylesheets do, and `tests/ui-theme.test.ts` checks them).

## Don't

- Don't write a colour, a px, a radius or a duration into product markup or
  CSS. A missing value is a missing step in a scale: add it to `ui/theme.css`
  with a name that says what it is, pin it in `ui/tv.test.ts`, and use it by
  name. `npm run ui:lint` refuses arbitrary values and colour literals; the one
  escape is `ui-lint-allow: <reason>`, and it needs a real reason.
- Don't put a second filled button on a view.
- Don't use the wind ramp for anything that is not wind speed.
- Don't use warm to make something stand out.
- Don't lay a translucent panel over the map.
- Don't draw a frame, a double, heavy or ink rule, a paper grain, a sheen or a
  gradient, or a hairline between cards or under a heading.
- Don't set a heading or a list's names in Fraunces, anything but the
  wordmark's ".ie" in an italic serif, or a label in spaced capitals.
- Don't use the red accent as a fill or a status, and don't lift, circle or
  hand-draw a mark.
- Don't write a verdict or advice on the chart, the dock, the finder or the
  spot page. Highlight the hours that matter and say what the figures are; the
  rider reads them.
- Don't cut words off with three dots. Let them wrap, or use `FadeText` or
  `Excerpt`.
- Don't mark a state with a dot. Say it in words.
- Don't explain. If a label needs a line under it, change the label.
- Don't outline a thing to say that it is chosen. Fill it a step lighter.
- Don't clip a small chart to a card's edge. Show the figure.
- Don't restyle a focus ring.
- Don't let colour be the only carrier of a state. Status says the status in
  words (a notice says its level); markers carry kind as shape; a pressed
  control is filled as well as coloured; the current page is on a pill as well
  as marked `aria-current`.
- Don't restyle a control locally. A component that nearly fits is the right
  component: add a variant to it in `ui/`, rather than a class beside it.
- Don't go below 44px for a tap target on a touch device.
- Don't design a view in one theme only.

---

## Rulings

Dated, because an undated rule cannot be told from an opinion and gets
relitigated. A new design question settled in review is written here, with its
date. A ruling a later design overturned is removed rather than kept beside
the new one.

**2026-09-14 — The ramp is derived from the product, not invented.** Every
colour literal in the map's sources was harvested and clustered; the ramp was
that cluster, regularised. Its values have since been redrawn (2026-10-19), so
the record of how it was made stands and the first figures do not.

**2026-09-14 — The legend is generated from `PALETTE`, never restated.** The
legend had carried eight stops while the map painted fourteen different ones,
telling the reader a scale the map does not use.

**2026-09-14 — Shape carries kind on the map; colour carries the reading.** Two
colour meanings on one marker is one too many.

**2026-09-16 — Per-model identity hues are permitted only inside the forecast
chart and the display filter's swatches; they never colour wind speed.** A
model hue may stroke a faint line on the forecast chart and fill a swatch beside
that model's name, and nothing else: not an area, a number, the map or a chip.
The hues live in `MODEL_CATALOG` (`force5/src/manifests.ts`), not in the theme.

**2026-09-17 — On a content page the bar's Sell is the filled button, unless
the page brings its own.** Browse and a seller's page have no primary of their
own, so Sell is filled there; on a listing, the sell form and the account pages
it drops back to an outlined button.

**2026-09-20 — Tailwind is the system** (plan 14, D1, D2, D4, D6). Tailwind 4,
configured in CSS through `@tailwindcss/vite`; `ui/theme.css`'s `@theme` is the
only source of design values, with Tailwind's stock palette, type scale, radii,
shadows and fonts cleared, so a class that names a value the theme does not hold
produces nothing; components are React and `tailwind-variants` in `ui/`;
arbitrary values and colour literals are refused by `npm run ui:lint`. The
marketplace was converted whole (D7) and the old design bundle retired last
(D8), which is why this file exists. The bundle's "tokens only, never a
literal" became "the theme only, never an arbitrary value".

**2026-10-11 — The map has no default place.** It used to open every first
visit on Brandon Bay, which told a rider in Donegal where to go before they had
asked. Now the dock opens on the spot in the link (`?spot=`, focused, as a
shared link always was), else none (`src/openingSpot.ts`; narrowed by the
ruling of 2026-10-19 below). With none, the chart is the whole of Ireland with
every light. A point tapped on the open map is read in the dock but not
remembered: it is not a riding place.

**2026-10-19 — No dock until a spot is chosen, and the dock is its hours.**
A remembered spot or a star no longer opens the dock as the page loads: on a
phone it took the foot of the screen before the reader had asked for anything.
Only a link that names a spot (`?spot=`) opens on it; otherwise the chart has
the whole screen until a spot, light or point is tapped (`src/openingSpot.ts`;
the store still keeps the visits and stars for your spots). A phone's rows are
drawn tight, and a week with no hour worth rating leaves out the stars and the
wing. The phone's dock went from 232 px to 128, the desktop's from 205 to 172.
(The dock's top row and the marks for the chosen hour and the time now are as
the rulings of 2026-10-26 and 2026-11-01 below have them.)

**2026-10-19 — One wind scale for every rider.** The map's wash and coloured
arrows had a scale of their own (`--ride-*`), its stops at the rider's
minimum, sweet spot and maximum, so each level coloured the same forecast
differently. That was a second way for colour to describe wind, which the wind
rule forbids, and it confused: the same 20 knots was green for one rider and
orange for another. They are drawn on `PALETTE` now, as the dock and the spot
page already were, and the palette was redrawn as the common wind forecast
sites draw theirs: pale blue in a calm, deepening to 10 kn; greens from 10 to
20; yellow by the high 20s; orange to red from 30 to 40; red to purple by 50;
dark purple to nearly black past 60. The rider's settings move the stars, the
wedge and the lights, never the colour. The map's key (`src/KnotScale.tsx`) is
generated from the same stops.

**2026-10-19 — The map never draws one hour under another's reading.** Past
the map model's run (HARMONIE ends about 60 hours out) the map used to keep the
last frame it had painted, while the lights, the dock and a light's label read
the selected hour from the blend: a rider saw streaks from the south-west under
arrows saying "S 10" days later, and took it for a wrong direction. Now the
map never draws an hour no run it can draw reaches; it says so where it names
its model. (The hand-over of 2026-10-21 below took over the rest of this
ruling.)

**2026-10-19 — The loupe is a ride rose, at a true distance.** The glass
round the chosen spot framed it and said nothing. Now it shows the headings
this rider can hold at the dock's hour: the no-go hatched, the tack out washed
in the ground's colour with ink edges (so it reads over satellite), the tack
home dashed, the drift downwind. The rim carries the offshore winds in red,
the wind's needle and a box at its foot. The wind's colour is on the needle
alone, and the red only marks danger: the offshore winds, and the drift when
it heads out to sea. Its rim is a distance, half a nautical mile or a
kilometre in the rider's units, so the fans measure the water before the
rocks. Bearings are rounded to 5° and the key says "about": it is not a polar.
The angles and their sources are in [RIDE_ROSE.md](RIDE_ROSE.md).

**2026-10-19 — The stars come from one model, the rider's choice.** "Why are
ECMWF and GFS contributing towards the stars? It's supposed to only take
whatever the user has configured. We don't use more than one model." Every
hour's stars, on every surface (the lights, the dock, the spot page, the app,
the alerts, the MCP tools and Gust), are one model's own wind, gust and
direction: the rider's model (HARMONIE unless they choose another) while it
reaches the hour, then ECMWF past the end of its run. Never a median or a
blend. (Since 23 October 2026 that is one choice, the model the rider sees on
the map, with no setting for the fallback and no model of a spot's own;
docs/STAR_RATINGS.md.) The other models are context: their agreement is shown
beside the stars and takes nothing off, and the wind bar is the one model's
mean to its gust, the others at most faint ticks in its card. Where the stars
are shown, the model is named. The rule, the surfaces and the published
blend's part in it are in [STAR_RATINGS.md](STAR_RATINGS.md).

**2026-10-20 — A tap away shuts what is open, then lets go of what is
chosen** (#109). A tap on the chart picked a point wherever it fell: with the
layers open it shut them and moved the spot as well, and with a spot chosen it
moved the spot to the tap. Now a tap on the chart, like Escape, does one thing
at a time. With a panel or a menu open over the chart (the layers, your spots,
the options, the site menu, the search's list) it shuts that, and picks and
chooses nothing, a light included. With nothing open and a spot or point
chosen, it lets go of it: the chart's focus goes, the dock keeps the forecast
until another is chosen or it is closed. Only with nothing chosen does a tap
pick the point under it. A light still chooses its spot at one tap, and a
double tap still zooms and does neither.

**2026-10-21 — Past the reader's model, the map hands over.** With the map
blank past HARMONIE's 60 hours, most of a fifteen-day slider showed no wind,
and readers took it for the wind lines not working beyond HARMONIE (issue
#122). Now, at an hour the chosen model does not reach, the map draws the model
the dock's column comes from (ECMWF, or GFS), says so where it names its model
("ECMWF on the map from Sat 09:00"; on a phone "ECMWF from Sat 09:00"), and
goes back to the chosen model when the hour is inside its run again. The
choice itself is never changed, which is what made switching on a far click a
trap: the reader is not left on a coarse grid after scrolling back. The jump in
detail at the seam (2.5 km to 0.25°) is the honest one; the label is there so
it does not read as a fault. The stars and the lights stay on their own model.

**2026-10-22 — The site menu is the one way in to the chart's options.** The
top right held zoom, the layers, your spots, the display options and the "i",
beside a site menu: two places to look, and five instruments on the chart for
a reader who came for the wind. Now the chart's own corner is zoom and the
layers alone (it moves the chart and says what it draws), and the chart's
options are rows of the site menu (2026-10-29). The rows carry drawn glyphs,
single line at a stroke of 1.5, in one module (src/chartGlyphs.tsx) that the
tidal streams and a survey's lines draw from too, so a row reads at a glance.
"Foilable depth" is "Tidal depth" now, and the wash is "Coloured wind": the
names say what a reader sees, not what the layer is for.

**2026-10-23 — The glyphs take a little colour, and only where it means
something.** One 24-unit grid, one 1.5 stroke (1.6 at 18 pixels and under),
round ends, each drawn as a line in ink with a colour inside only where the
colour says something. The weather's state takes four tokens: the sun
(`weather-sun`), rain a sea-blue (`weather-rain`), a cloud's grey
(`weather-cloud`) and the moon's pale fill (`weather-night`). With the wind
ramp, the chart's magenta for the best and the warm red for a warning, that is
all the colour there is. Rain is a mark and never words, so the rain row's
figures stay in ink over a rain-blue tint. None re-themes, but the pale fills
are redrawn for the dark ground. The set is data (`shared/web/glyphSet.ts`)
that the site (`ChartGlyph`) and the app (`SetGlyph`) both draw, so the dock's
row labels, its sky (the moon in the dark hours) and the blend's switch are
the same on both, and the spot page's sky draws from the same set. The set and
`ChartGlyph` sit in shared/web, which the map and the spot page may both
import, since neither may import the other.

**2026-10-23 — Present information, don't comment on it; a phone's dock is a
sheet.** "It's okay if we highlight the key times, but I don't want this
commentary because I just think it looks crap." The dock writes nothing beside
its marks: the time now is the red line alone, and where the stars hand over
to the next model is a dashed line alone, the head naming the model that rates
the hour in hand. The rule is the information rule above. The water's
temperature left the dock's head, where on a phone "14.4 °C · 50 km" was the
most central thing on the screen: it is one measurement, often from a buoy far
offshore, and it is said on the spot's page with its station, its kind, its
distance and its age. On a phone the dock is a bottom sheet: its head (the
name and the tools) is inside it, not floating on the chart, and it is swiped
between three heights, peek (the head alone), half (the hours and the wind)
and full (with the waves, sky, air and rain), and closed from peek. A sideways
swipe is still the hours'. The handle is a button for a keyboard and a screen
reader, and the glide is skipped for a reader who asks for less motion.

**2026-10-24 — The current is a row of the dock.** "I'm on the currents layer
but it's not showing me the current speed anywhere." The rows below the fold
gain one, under the waves: the surface current's speed in the rider's wind
unit, to a tenth, with an arrow where the water runs to (a current is named
for where it goes, the wind and the waves for where they come from); water
has no forces, so a rider in Force reads it in knots. Its unit stands under
its glyph, as the wind's does. A riding place's is the series
the currents ingest publishes for it in the run's spot squares; a tapped
point's is its own, from the nearest water in the map's frames, not a nearby
place's. Where the model has nothing, the row says so once, as the waves'
does; past the run's three days, a dash. It is read only once the rows are
open, as the waves and the weather are.

**2026-10-24 — The LiDAR layer is off.** Its surveys reach Dublin's coast,
Tralee and Brandon Bays, Lough Foyle and Northern Ireland's coast, so on the
rest of the map it drew nothing and looked broken. The site has no LiDAR
layer and serves none of it; the pipeline and what it would take to bring
the layer back (wider coverage) are in scripts/lidar/README.md.

**2026-10-25 — The wind in two layers, the colour and the particles.** "Let's
get rid of ink. So we should have colored wind and particles... two separate
layers." The wind was one style of three (Ink, Coloured wind, Coloured
arrows); it is two layers now, either, both or neither. The coloured wind is
the speed as a wash on the sea and nothing more; on the site it is the Wind
field of the map's dock (2026-11-07). Particles are the moving lines, drawn in
the ink colour so they read over the colour, a switch on the chart's rail; the
arrows tinted by speed are gone. A first visit has the particles alone. A
rider's older choice is read into the layers once
(force5/src/windLayers.ts `parseWindLayers`): Ink is the particles, Coloured
wind the colour alone, Coloured arrows both. The app has the same two switches
in its Layers sheet and reads its own older choice the same way; with Reduce
Motion on, its particles are still arrows.

**2026-10-25 — Stars have colours of their own.** `stars-1` … `stars-5`
(ui/theme.css), pale pink to deep magenta on white, the chart's magenta paled
and deepened, one step plainer than the next with each star and the one-star
end 2:1 on the ground; on dark they run the other way, deep to bright. Never
the wind's colours, and no stars has none. `StarGlyphs coloured` draws them,
the earned in their colour and the rest of the five outlined. The Spot finder
and the spot page take them.

**2026-10-25 — The spot finder's cards keep one time between them.** The
owner: "effectively one time setting across all of the cards that keeps them
all in sync and shows a little dotted line where I'm hovering". One day and
one hour for the whole list. A mouse (or a pen) over a card's hours draws a
thin dotted line at that time on the same day on every card, and the time
beside it on the card it is over; it goes when the pointer leaves. A finger
has no hover: a tap picks. The line moves straight in the page once a frame
(src/finder/hover.ts), never drawing a card again.

**2026-10-25 — One site menu, the same on every page.** "The menu for
SpotFinder and for the main chart page is different. This menu should be the
same across all pages." The menu opens on the site's navigation wherever it
is opened, in one order and one wording (the groups are as 2026-10-29 has
them). The page you are on is marked `aria-current="page"`, on a soft pill
(2026-11-01); a spot's page is none of the menu's rows, so nothing is. Settings
from a page that is not the map's is the home page with Settings open
(`/?settings`); from a page over the map, the map as it was with Settings over
it (`force5/src/siteNav.ts` `SITE_NAV`, `force5/src/SiteMenu.tsx`). The menu's
rows say where they go: Chart is always the chart and Spot finder always the
finder.

**2026-10-25 — Today is kept whole, and yesterday is not.** The owner: "Keep
the forecast for the full day so we don't just immediately discard it, but we
do discard yesterday's forecast; we don't want to keep that. Somebody may want
to go back and look at what the conditions were when they were wing foiling
earlier." The dock and the spot finder's today run from Irish midnight, not from
the newest HARMONIE run's first hour: each hourly blend keeps today's earlier
hours from the blend before it, so each hour is the most recent run that
covered it (`carryToday`, src/spotBlend.ts), and where no run is kept — the
first run of a day, a rider who rates from another model — the long-range run's
steps fill the morning rather than leaving it empty (`dockColumns`,
force5/src/timeline.ts). Past hours stay drawn as past (the dock's faded
`past` columns, the finder's faded gone hours). Nothing before today's
midnight is kept (docs/LIVE_FORECAST_PIPELINE.md, "Today, kept whole").

**2026-10-25 — One star rating, ours, made your own in four numbers.** There
are no levels (Learning, Riding, Advanced) anywhere: everyone starts from
ours, and a rider makes it their own in Settings. They set four numbers under
"Wind strength" — too light, the sweet spot's two ends, too much in gusts
(ours 11 · 15–22 · 35 kn) — and our model does the rest: a star a knot from
too light, five through the sweet spot, one star 5 kn under too much and none
3 kn under it; a gust past too much is no stars, and otherwise is read 5 kn
lighter, the hour taking the lower. There is no gust setting and no
gust-factor penalty. Offshore is never, locked, with "We don't recommend going
out in an offshore wind."; cross-offshore costs a star by default, and the web
moves in whole stars. "Can you ride upwind?" starts at "Not yet", straight
across, with the course's downwind edge a second angle (10° below across);
past it the picture says the rider drifts and loses ground; it moves no star.
Wings and weight never cost a star. Outline stars mean only stars lost to the
gusts or the shore; an orange or red warning still replaces the stars. "Reset
to ours" shows only once something differs from ours (weight and units
aside). Old stored settings are read without fault and start from ours
(docs/STAR_RATINGS.md).

**2026-10-26 — Plain, clear English everywhere, and no Almanac in the words.**
The owner, on the tour: "very, very bad copy. It doesn't make sense … we don't
need cryptic language or puns, just state things plain and simple." "Take a
30-second tour of how the site works" is the model: "exactly the type of
language we want." BRAND.md's rule 8 says so: every sentence is everyday
English a newcomer reads once, and nothing is signed by or credited to "the
Almanac". This is the second time the owner has asked ("It reads like cryptic
riddles", of the first Customise), so it is a rule for every page, not a fix
for one.

**2026-10-26 — Settings, one dialog on one page.** "What we should have is a
settings page and then settings brings up a modal with all the configuration
that you can do... one modal, so people don't have to keep clicking through
this thing. And we don't need to have the favourites in there." The menu's
Customise is Settings now, and it opens one dialog (src/SettingsParts.tsx) in four
parts, each a heading and one plain line of help: About you (weight and
units), Wind strength (the four handles and the stars under them), Wind
direction (the web and its list) and Riding upwind (the three answers, the
picture and the two angles). On a desktop the four sit two by two; under
1000px wide they are one column, and on a phone the dialog is the whole screen
and scrolls. It edits a draft: Save keeps it, and Cancel, the close button,
Escape and the backdrop keep nothing; "Reset to ours" stays in the foot.
`/?settings` opens it from another page, and the old `/?customise` still does.
Every word is everyday English a newcomer reads once: "1 star off" and "No
stars" rather than "−1★" and "never", "Too strong in gusts", and "Onshore",
"Cross-on" on the web rather than "ON", "X-ON".

**2026-10-26 — The dock's top row: the star, the name, Blend and one
arrow** (#238). Everywhere the dock appears (src/ForecastDock.tsx), its top
row is the star, the spot's name in full, the Blend glyph and a downward
arrow that closes the dock. The name is not cut short: a long one goes over
two lines, and it is the way to the spot's page. Blend is its glyph alone,
named "Blend" for a screen reader and in its tooltip. There is no separate
button for more rows: on a wide screen the dock's top edge is dragged up for
more rows, down for fewer and down again to close the dock, and a small faint
grip in the middle of that edge is a button for a click and the keys (Up for
more, Down for fewer). On a phone the sheet is swiped as before, and swiped
down from its head alone it closes.

**2026-10-26 — The spot finder is the home page, with the chart beside it**
(#238). The site's root (`/`) is the spot finder, and from 1100 pixels wide
the real chart stands beside the list in a box on the right, the full height
of the page under the top bar. The chart there shows only the listed spots,
at the hour the cards show, with the rider's place as a blue dot; it is
fitted to the list as the page opens and when the list changes, and at no
other time. A card under the pointer marks its spot on the chart, moving the
chart only if the spot is near the edge or off it; a spot under the pointer
outlines its card, and a press on a bead scrolls the list to its card (a pill
opens its spot, 2026-11-08). The full
chart is the same map in a bigger box, never made twice (src/App.tsx). Its
address is `/?map`, pushed, so Back is the list again; a spot's link
(`/?spot=keel`) opens it on that spot with its dock. The top bar's Chart and
Spots button moves between the two (2026-11-01), as do Escape and the
collapse button above the zoom. Under 1100 pixels the map and the list are a
switch apart, the map first (2026-11-08). The old
addresses are put right: `/spots` is the root, and `/?chart` is `/?map`. The
root is always the list.

**2026-10-26 — A first visit opens on Near you, and it is never empty.**
The finder opens on the rider's favourites once they have saved a spot (the
heart on, since 2026-11-07), and on the spots round them before that. Round
the rider's own place Near you is every spot within
30 km, and says "No spots within 30 km of you." when there are none. Without
the rider's place it lists the 12 spots nearest where the chart was last
looked at, or the middle of Ireland, however far, with no distances on the
cards and one line above them saying so. The chart beside the list is fitted
to whatever it shows.

**2026-10-27 — The finder finds, sorts and filters, and asks for the
location only when the rider says so** (#246, #228, #229, #248; PRs #255
and #257). Find a spot is the kit's dialog (a sheet on a phone): a name typed
lists the places it names from every spot, not only the tab's, and under it,
with no heading, are the order (best first; nearest, once the rider's place
is known; A to Z), the fewest stars (on the day shown, since 2026-11-03) and the model the stars
are rated from. Each has four or fewer short options, so they are segmented
controls and a row of chips rather than closed selects, one tap to change
(2026-11-01). The model is
the rider's own, the one the display options and the spot page set. The tab
is in the address once one is chosen (`/?tab=favourites`, `/?tab=near`; the
heart since 2026-11-07). An empty list of favourites points to the search,
the spots nearby and every spot's page. The finder does not ask the browser
as it opens: without the rider's place it lists the spots nearest where the
chart was, which give no distances, and asks only when the rider presses the
locate button (2026-11-07). A place kept from an earlier yes is read again
quietly, and a no is not asked again unless the rider presses it.

**2026-10-27 — A phone's sheet names its rows in words.** On a phone the
dock's rows were glyphs alone, labels at 8.5px and units at 8px, figures at
11px (#221): a rider at arm's length on a beach could not read them, nor tell
the gust factor from the tide. Each row is now named in a small label
(`eyebrow`), its unit under it ("Wind kn", "Waves m", "Current kn", "Rain
mm/h"), in a column that stands while the hours slide. The figures are at
`body` (13px), the wind at 14px and its gust at `caption`; "25 g32" still fits
a column. A wide screen keeps its glyphs. The warnings strip on a phone is one
line, the highest level's mark, "3 warnings" and their kinds, cut with an
ellipsis, and a press opens every warning in full, one under the other (#220):
a strip that scrolled sideways showed one half-sentence and hid a gale warning
past the screen's edge.

**2026-10-27 — The finder's hours keep their words readable, and its cards
hold their shape while they load** (#245, #247, #249). A gone hour and a dark
one were faded whole, their figures with them: a gust came to 1.9:1 on a gone
hour and 1.6:1 on the hatched dusk. Now only the marks fade (the sky, the
arrow, the stars); the band behind the gone and dark hours is paled under a
veil of the ground, and their figures stay at 4.5:1 or better. While the
places are read, the list is the cards' shapes, each the height a card will
be, the first saying "Loading the spots…"; while a place's hours are worked
out, they are the shapes of their figures, with "Loading the forecast…", and
the dock's wind row the same, not dashes that read as no forecast
(ui/Skeleton).

**2026-10-29 — One menu in four groups, and the layers are the rail.** The
owner: the old Layers panel ("What the chart draws", its tiles and its
dialog) goes, and the chart's extra layers are the rail of small round glyphs
by the zoom, glyphs only, on a phone as on a desktop (src/LayerRail.tsx);
there is no Layers row in the menu. What colours the map is not on the rail
but in the map's dock (2026-11-07). On a phone the rail stands under the
zoom, down the right edge, and wherever it would run into the dock it scrolls
in the room above it; a tap names the layer and whether it is on, for a
moment. What a layer cannot draw just now (the currents past their hours) is
a small dot on its button and a line under its name. The model is chosen in
the display options. The site menu is the same on every page, in four
groups: Chart and Spot finder; Settings and Display options; About and Take
the tour; then the site's other sections, Use with AI last. From a page that
is not the map's, Display options, About and the tour are the home page's
address with a word on it (`/?options`, `/?about`, `/?tour`), which the map
answers, opening the chart first where the thing is the chart's.

**2026-10-31 — Modern white and dark** (the spot page and Spot finder
designs). The owner found the off-white paper "a bit gross" and asked for "a
premium modern white and a dark black mode", fewer typefaces, and no small
grey text on every figure. It replaced the paper's values, not its rules (one
filled action per view, warm means now, wind colours mean wind): the ground is
white (`#ffffff`, a second sheet `#f5f5f7`), the ink near-black (`#111114`),
lines a hairline of ink at 12%, and controls flat, with no paper gradient or
lit lip. A dark theme sits beside it under `<html data-theme="dark">`
(`#0c0c0e`, ink `#f2f2f4`, the magenta and the red accent lifted to read on
black); since 2026-11-01 dark is the default. The type is two faces: Fraunces
for a spot's name and the wordmark, Inter for everything else, figures at even
width; labels are in sentence case, untracked, at 12px.

Measured, not assumed, on white: `ink` 18.85:1, `ink-2` 11.30:1, `ink-muted`
5.86:1 (5.39:1 on `sunken`, 4.71:1 on `raised`, a control's fill on a card),
`line-strong` 3.38:1 (a stroke's bar, not
text's), `chart-magenta` 6.59:1, `warn` 6.57:1, `pen` 4.73:1 and `pen-ink`
5.70:1. White on the hovered accent is 6.59:1. On black: `ink` 17.48:1,
`ink-2` 11.86:1, `ink-muted` 6.10:1 (5.58:1 on `sunken`), `line-strong`
3.70:1, `chart-magenta` 6.82:1, `pen` 6.38:1, `pen-ink` 7.84:1, `warn`
6.96:1.

**2026-11-01 — Premium, modern and flat: one kit, one top bar.** The owner:
"We're changing the brand entirely": premium, modern, high quality. The old
look went from the code, not only from view: the paper frames and double
edges, the paper grain and its float, the sheens and gradients, the heavy,
double and ink rules, Fraunces for headings and for names in lists, the italic
serif, uppercase letter-spaced labels and the puffin. Dark is the default
theme, white the other, and the rider picks Light, Dark or Auto. Headings are
Inter, in sentence case. Structure is space and soft cards (`bg-sunken
rounded-surface`), with hairlines only inside a card; a box over the map
floats on its shadow. The corners of 2026-10-24 (10, 14, 18 and the capsule)
stay. The kit was rebuilt to match (BRAND.md): four buttons, of which one
filled a view; chips that are pressed and tags that are words; segmented and
tabs; a switch for what takes effect at once; rows in a soft card; notices
with a coloured square and the level in words; an empty state with no frame;
a dialog that is a bottom sheet under 640px. `Pane`, `Surface`, `Masthead`,
`PageHeader`, `Kicker`, `Headline`, `SectionHeading` and `Puffin` are gone.
Every page with a head has the one top bar: the wordmark at the left, the spot
search, a section's own actions, one outlined button for the other view
(Chart, or Spots on the chart), light or dark, and the menu at the far right;
on a phone the search folds into a round button and light or dark moves into
the menu. The button replaced the black List and Map buttons at the foot of
the chart and the finder (2026-10-26); under 1100 pixels the finder has its
own Map | List switch over its dock again (2026-11-08). The site menu is a drawer from the
right, where its button is: no rule under its head, its groups named in grey,
the current page on a soft pill with "You're here", Light, Dark or Auto at its
foot.

**2026-11-01 — No pen and no lift.** The owner: the new site has no pen
drawings anywhere, and the lifted card belongs to the old paper look. The red
pen's loops, hand-drawn frames, handwriting, underline and strike are gone
from the kit, with the handwriting face and its animation. The dock's chosen
hour is outlined flat in ink inside its column (`.tt-shown`), as the Spot
finder outlines the hour shown, and slides from hour to hour; its hour is set
in ink, a size up. The line at now is straight and red, fading down the hours,
and the model's handover a straight dashed line. The open spot's light stands
a size up with no shadow. The tour rings its target in the focus colour. A
sold price is struck through in `ink-muted`; "new" on a listing and a count of
new posts are marks of the kit; a reply's name is plain. The red stays as the
accent (`pen`, `pen-ink`) for the line at now and what is off. The phone app
(`mobile/`) follows separately.

**2026-11-01 — One Settings, and no ring until a key is pressed.** The owner:
"a single settings page is enough". The display options (units, the hours,
the model and the blend's models) are gone as a dialog, a menu row and a
glyph; Settings took them in as its fifth part, Forecast, across the foot of
the dialog on a desktop, saved with the rest by its Save. The menu's middle
group is Settings alone, and the old address `/?options` opens Settings. The
owner also did not want the magenta ring round the first row of the menu, a
dialog's close button or the search box the moment they appeared: the boxes
hold the focus themselves (see Focus, above), and the search lifts a step
instead of taking an edge.

**2026-11-01 — A scrub bar in place of the dock, and no chart frame.** The
owner: the chart's dock was a table to read, and the spot page already reads
a spot's hours better; the chart wants "something minimal where a rider can
really easily scrub back and forward and see how the wind or wave or tide
changes". The dock is gone, and with it the Blend view, the fold of rows under
it and the phone's sheet. In its place a bar the full width of the map
(`src/ScrubBar.tsx`): the controls in one row (the spot, Full forecast, the
close, play and step, Wind | Waves | Tide, the key, Now), and under them the
strip of the forecast's hours (zoomed in to the hours since 2026-11-14). Under
the curve one thin row is the stars as colour, and a pill over the playhead
reads the moment. With no spot chosen it is a plain timeline that still moves
the map. Everything the dock's rows held (the gust factor, the waves' period
and direction, the current, the sky, the rain, each model's own line) is on
the spot page, which also opens at an hour (`?at=`) and has a page for a point
on the open water (`/spot/@lat,lon`). The neatline, the chart's black and
white frame with its degrees, is gone too: the map meets the top bar and the
floating boxes directly. And a count of stars has one colour wherever stars
are drawn: the stars' own shades, `stars-1` … `stars-5`, on the glyphs too
(`ui/StarGlyphs`), a seller's rating alone staying in ink.

**2026-11-02 — The data alone in the scrub bar, a still readout, fewer
layers.** The owner, from the site on a phone: the bar's controls crowded the
data to its foot, and its Now sat over the Wind | Waves | Tide switch. The
bar is now the data alone: no name, no close, no play or step, no switch, no
key, no Now. Over the strip the moment is read out in cells that keep their
places as the playhead moves (the time, the wind, the stars, the waves, the
tide), a reading an hour lacks saying "–"; the strip draws the wind and the
stars, and under them a lane each for the waves and the tide. The card beside
the spot's pill opens its page (2026-11-08; a tapped point has its name beside
its mark); a tap off the spot lets it go, the bar's forecast with it, and
the next tap picks a point. The spot page's readout over its graph was cells in
fixed places too, held in view on a phone (gone, 2026-11-09), where the band
names floated over the hours instead of taking a column and the hours scrolled
under a playhead are the hour read out. The layers' rail lost what does not change a rider's day,
so it stands whole in a column on a phone: the chart's own parts (depth
tints, contours, relief, names) are always drawn, the satellite is one button
from high tide to low to none, and the loupe is on or off (with it off, no
mark: the range ring went on 2026-11-08). On the spot finder a card opens its spot's page wherever it is
pressed, its picture too; the list's head is one row (since 2026-11-07 the
day, the heart and a filter button) and the filter opens the stars, the order
and the model in a sheet. Light, dark or auto left the foot of the site menu for the first part
of Settings.

**2026-11-02 — A spot card in the AI apps.** An AI app that supports MCP
Apps draws get_spot_forecast's answer as a card beside its reply
(`mcp/app/`): the wordmark, the place from above with the hour's wind blowing
across it in its own colour, a pin with its name, wind and stars, the day's
hours in the site's colours with a tab per day, and "Open on wingfoil.ie".
The site's look, not a look of its own: its colours are read from
`ui/theme.css` as the card is built, light and dark as the app is; the
wordmark is the site's own Fraunces cut into outlines; and the words take the
app's system face. One HTML file of about 20 KB with no fonts and no library,
so it opens at once in a chat. An app without MCP Apps reads the answer's
text as it always has.

**2026-11-02 — The AI page as a scene.** The owner: the page was a bland
line over a list. Now "wingfoil.ie is fully compatible with your bots" types
itself, a phone rises with an AI app on it, someone asks where to wing foil
on Saturday and the app answers with a little wind chart from wingfoil.ie;
then the phone slides over and the apps come in beside it (`ai/web/scene.ts`,
`ai/web/ai.css`). On a phone's width the line sits over a smaller phone and
the list follows straight under it. Any scroll, tap or key skips to the end,
as does less motion. Each app is shown by its maker's own mark, unaltered, from
its brand page (`public/logos/`), with no line under it until a press has
something to say; one-colour marks take the ink, black on light and white on
dark, as their makers ask. A line under the list says the marks are their
owners' and that none of them endorses the site. Le Chat is Mistral Vibe since
Mistral renamed it. Claude and Claude Code have their own marks too, since
2026-12-30, when the owner asked for them.

**2026-11-03 — The spot finder steps through the days, and after dark opens
on tomorrow.** The owner, at 19:59 on a November evening: every card's tick
sat on 18:00, the map said "Stars at 19:00 today", and there was no way to
look at tomorrow, so the page was no use once the day was over. The list's
head leads with the day, ‹ Today ›: an arrow either side steps a day at a
time through today and the five days after it, each arrow off at its end,
the arrow keys stepping too, and the day said as Today, Tomorrow, then the
weekday, with its date in grey. Every card's bars, the list's order and the
fewest stars its filter asks for are the day's, and so are the chart's
lights beside it. Once the hour now is
past the end of today's rows (the hour after last light) at every spot
listed, the finder opens on tomorrow, at its early afternoon. Today, the
hour now is the nearest hour, as a clock is read (19:59 is 20:00), on the
cards and the pill alike; an hour off either end of the day's row is ticked
nowhere, never on the last hour in its stead.

**2026-11-09 — With the map first, the finder opens on the hour now.** The
owner, on a phone at 18:45: the map opened on Tomorrow 13:00. Under the width
for the list beside the map, the map is what opens, so it opens on today and
the hour now, at any hour; › steps to tomorrow. The ruling above stands where
the list is beside the map. On that dock the hours' track is its own row under
the chips, the dock's width and a thumb's height. The top bar's Map | List is
one button naming the view not shown. A pill's peek is a small card at the
left, the place's name the link to its page, with no words about tapping.
On a phone the list has no dock, and its head says the day's name alone
between two small arrows.

**2026-11-03 — The depths are a layer, off by default.** The owner: a first
visit read the figures in the water before anything else, and could not say
what they were. The depth tints, contours, their figures, the soundings and
the land's relief, all from the one survey archive, are one switch, Depths,
under the Sea on the layers' rail, and off until a rider turns it on. This
reverses the ruling of 2026-11-02 that they are always drawn; the names still
are. While it is off nothing of the archive is read, not even its header
(`force5/src/chartStyle.ts`), and a rider's old stored choice of the three
parts is dropped, so everyone starts with it off once.

**2026-11-03 — The hours after dark, shown or left out everywhere.** The
owner: some riders do not care about the night and do not want to see it at
all; it is a distraction. Settings has one choice for it, Hours: "Day and
night" or "Daylight only", in its Forecast part, day and night by default (`nightHours`, kept on the
device with the other preferences and read before the first frame). After
dark is from last light to first light, the sun 6° below the horizon; an hour
is after dark when its time falls there (`shared/web/afterDark.ts`, one rule
for every view). Off, the night is left out, not shaded: the spot page's
graph and the chart's scrub bar draw each day's hours from first light to
last, the days side by side with the thin line between them, every band
breaking at the line rather than running across the night. The readout, the
playhead, the keys and a wheel move from one day's last light straight to
the next one's first, and now, after dark, is the next first light. The
twilight either side of sunrise and sunset stays, drawn as the day is and
not rated, its stars read as "Twilight"; nothing says "Dark". The spot
page's day cards and hour table, and the spot finder's stars, already count
the daylight alone. The "Now" cards over the week still say the light now,
and the app keeps its own settings.

**2026-11-03 — The wind as measured, on the map.**
The owner: the readings of the weather stations and buoys should be shown,
on the map too. The Live wind layer draws each Met Éireann station and Marine
Institute buoy as a smaller, squarer pill in the buoy's gold (`buoy`, its
figures in `buoy-ink`) at the wind it last measured, faded past three hours
and gone past twelve. On the full chart a card opens under the pointer or a
tap: the station, its network, the wind, gust and direction, when it was
measured and whose data it is. It is on the full chart only, a switch under
Wind in Layers, off until asked for, so the forecast is the chart's first word
there; the finder's map has none (2026-11-08), and its cards keep the
readings.

**2026-11-03 — The measured wind beside the forecast, on every timeline.**
The owner: the current conditions should be on the timelines too, and at
Now the readout should say them, not the forecast. Each place is paired with
its nearest weather station or buoy (`force5/src/windObs.ts` `pairStation`):
within 25 km, an inland mast counted at twice its distance, so the coast's
or a buoy's is chosen unless the inland one is much nearer; none past that.
Wherever its readings are shown its name and distance go with them, so a
rider knows it is not the beach. On the spot page the wind band draws the
station's hours up to now in the buoy's gold (the mean a line with a dot an
hour, each gust a ring), each reading at the middle of the hour it
measured, with its own line in the Wind key; at Now the readout's wind,
gust and direction are the station's last reading, with "Belmullet 1 km,
21:00" quietly on the label's line, and every other hour, past ones too,
reads the forecast. The Wind card above says the same reading at Now, with
the same note after "Wind" and the shore word for its direction, and so do
the picture's rose and its foot box (2026-11-15), so no two of them disagree
(`measuredNow`, the one answer all read); a reading with no direction has
no rose, so the picture keeps the forecast's then. A reading over
three hours old is not the wind now, so Now falls back on the forecast then, as it does with no station near. The
scrub bar's readout says the measured wind, with a gold square in place of
the wind's swatch and "Measured · Belmullet 1 km", with the playhead at now
or before it. A finder card on today has one quiet line under its county,
"Now 3 g5 kn · Belmullet 1 km" after a gold dot; other days, none.

**2026-11-04 — The spot page's graph on a phone: names beside the hours, and
a finger that drags.** The owner, from a phone: the band names floating over
the hours' left edge hid the first figures under them, the stars and a
warning's mark ran into the Gusts cell, the top of the graph looked cut off
under the readout, and a finger on the graph could not move it. The band
names now take a column of their own on a phone too, 60 px, in the caption's
size, so no figure is ever under one. (The readout over the graph, and the
names held below its foot, went on 2026-11-09.) The
graph takes the browser's own touch handling: a sideways drag scrolls the
hours under the playhead and an upward one scrolls the page. It had been
held to sideways pans alone, so a drag whose first movement was upward, as a
finger's often is, moved nothing at all, and the page could only be scrolled
from above the graph. The
Models band is on the tens either side of the week's model winds, 52 px tall
rather than 72 px on a scale from calm to 36 kn, so its lines fill it instead
of a strip of mostly empty band.

**2026-11-04 — The spot page's graph in two sections, Wind and Waves, each
with its blend.** The owner picked the design. The graph is now two sections
on the same hours, scrolling as one: Wind (stars, wind, direction, wind blend,
gusts, sky, rain, tide, current) and then Waves (height, direction with
height, peak period, wave blend, then each swell and the wind sea the lead
model splits the sea into). The Models band is now **Wind blend**: each model
the rider blends as its own line, its blend in ink over the band from the
lowest model to the highest. Waves gets a **Wave blend** of its own: every
wave model's line through its own steps, the published wave blend in ink,
and a dotted mark where a model's run ends inside the graph. The headlines
stay one model's own, the wind's (and so the stars) as the stars rule picks
it and the waves' the finest wave model at each hour, or the one the rider
picks in Settings, handed on past its run; a blend is said in its own band,
its readout and its card, never in place of a headline. With no wave blend
published, the per-model lines and the leading model stand alone. Sea and
Waves left the wind's bands for the new section; the wind's readout keeps
the sea on one line. Sheltered water, which the open sea's waves do not
reach, has no Waves section, as its year has no waves.

The readings stay apart: wind values and wave values never share a card. On
a phone each graph's tag says its own (2026-11-09; the readout held at the top
is gone). On a desktop
each section had its own readout (gone with the bar, 2026-11-08), and a card beside the pointer lists that
section's models and blend alone; a click holds the hour and the arrow keys
step it. Several crossing lines cannot all be told apart by colour, so the
global models' lines (ECMWF, GFS and their wave models) are dashed as well,
which also parts ECMWF's purple from ICON-EU's blue for a colour-blind rider.
The wave models have hues of their own in the theme (`--color-wave-*`), five
told apart side by side on both themes. The phone's band-name column is 68
px, room for "Wind blend". The graph reaches every day the data does, to
ECMWF's fifteen, the day cards with it.

**2026-11-04 — Blend as a choice, for the wind and the waves.** The owner
ruled that a rider may read the headline from the blend. Settings → Forecast
offers **Blend** after the wind models, and **Blend** after "Finest at each
hour" for the waves. A rider on the wind's blend has the wind, the gust, the
direction and the stars from the weighted blend of every model, the very line
the Wind blend row draws, so what they read is what they see; the map, which
draws one model's frames, draws HARMONIE's and says so. A rider on the
waves' blend has the median height, period and direction, with the swells of
the finest model that has the hour, never averaged; where no wave blend is
published, the finest model at each hour stands in. The defaults are
unchanged: HARMONIE then ECMWF for the wind, the finest wave model at each
hour for the waves, each blend drawn beside them.

**2026-11-06 — Marks that read from far out, and a time bar with a scale.**
From the national zoom a spot with no stars at the hour is a small dot, red
where it is offshore; a rated spot is a ring large enough to read its figure,
with no arrow; and a mark that would stand on a better one steps down to a dot
in its own colour (`thinLights`, force5/src/lightHit.ts). Every spot stays on the chart. The scrub bar stays the
data alone, as 2026-11-02 has it, but it is opaque, its wind is a solid fill on
a scale, and its bands are named in a column of their own. With no spot chosen
it has one lane, how many spots have stars at each hour.

**2026-11-06 — The tidal depth is a look worth seeing.** The owner on the tidal depth: "the depth around the
coastline... a really nice light coloured blue effect". It "is a gradient
showing the tidal data at the exact hour... most likely pretty expensive, but I
do want it on the finders map"; "I'm happy that you only see it when you zoom in
on the whole Ireland chart... too much data"; "When you zoom out we just put
like a little bit of a faint blue glow around, like a cheap, something much
cheaper. And then when you zoom in, then you know it shows the more detail."
It is the map with no field on (2026-11-07), and the Tide field since
2026-11-16.

**2026-11-07 — The sea's coast is the chart's one bright line.** At country
zoom every lough, pond and river polygon, and every island in them, was
outlined in the coast's ink, and dozens of squiggles across the midlands and
Scotland drew the eye off the coast, where the spots are. Now the coast's ink
goes round the sea alone. Inland water is a wash of the water's ink (the
rivers' colour, as on the light chart paper and land are a shade apart), faint
and with no line below zoom 7.5, where ponds and intermittent water are left
out too. From 7.5 the wash comes up and the loughs take a faint shore of their
own, full by zoom 9 (`INLAND_QUIET_UNTIL`, force5/src/chartStyle.ts). The
basemap's tiles carry no area, so a lough is not chosen by size; they thin
their own water the further out they are, and the faint wash leaves what they
keep a few pixels at most. An island in the sea is a hole in the sea's
polygon, so its outline is the coast's and stays; the tiles drop the smallest
at the widest zooms.

**2026-11-08 — The spot page is the forecast: small cards, no bar, one label.**
The owner, over a run of notes: too much sat above the forecast, "a waste of
space", and the eye is at the pointer, not at a bar above the graph. Top to
bottom the page is now the name and Save; a thin line of the nearby spots
(wind, today's best stars, the spot itself on a capsule, replacing the row of
cards and the column beside the picture); warnings and notices each on one
thin line (`Notice compact`, the Met Éireann attribution at its end or under
them); the day cards, with their mini graphs and no "Models agree" or
"Offshore", and two arrows at the end of their row; then small Stars now,
Wind now and Waves now cards beside a small satellite picture with its rose
and its tide switch; then Wind and Waves. The cards always say now. Only the
picture follows the hour under the pointer. With no stars now the Stars card
says the next, "Next ★★★ Wed 08:00", and goes there. "Water at the launch",
"Light left" and the Next stars band are gone; the launch depth is said only
with the tide, in the label, and the factual note under
The spot stays. "Sea" goes everywhere in favour of Waves.

There is no bar of readings over the graphs. Over a row the pointer brings a
small label, time first, then only what that row says that is not easily read
from the screen: stars with the wing or why none, wind with gust, arrow and
gust factor, every model with the blend last, sky in words, rain, tide with
its next turn and the launch, current, waves with their period and range, or
one swell alone while the others fade. The large card, with its model lines
and Models range, is gone, replacing the card of 2026-11-02. A phone has no
pointer: see 2026-11-09. The day names are in a row at the top of each graph
(2026-11-09), held to the screen while each day is on it, each with its first
and last light where it has the room; the foot keeps the hours alone. A cursor
with the hour on a tag runs through both graphs; the line for now is red, as
the mark rule asks. A click holds the
hour: moving the pointer no longer moves it, but up and down still reads the
other rows at that hour, and the column's tint deepens, so nothing is drawn
beside a figure that could cut it. Esc, the cross inside the tag or a click on
the held hour lets go. The arrow keys step the hour, up and
down the rows, Home goes back to now. The strip of days marks the day under
the cursor and outlines the days on screen, whole cards only (2026-11-09),
following the graphs as they scroll. The scroll bar is gone: the arrows, a mouse drag past a few pixels, a
wheel or a trackpad move the hours.

Night is darker than day in both themes: `night` over the card, ink at 4.5%
in the light theme and black at 30% in the dark, where ink would lighten it;
faint parallel lines rise through it at 45°, 8 px apart (6 on a phone), ink at
6% and 7%; figures over them have a halo of the night's own colour, a ring
never a plate, so a line beside a figure still reads. Hidden
nights draw neither. The gust is its own figure, raised and in the gust's
colour beside the wind's, not yellow, which is Met Éireann's, raised clear of
the speed and a figure's width away, so a windy hour reads as two numbers; the
Gusts row and its factor go, the factor said in the label and the Table, a
gust that costs a star marked by a short bar under the figures, never through
them. The bands' rail labels stay
inside the rail ("Models" for both the wind and wave blends).

Wave heights take a setting of their own (`waveUnits`, Settings, "Wave
height", feet by default): whole feet, "under 1 ft" when small ("<1" in a row
of figures), on every wave and swell height drawn from the forecast, the map's
pills and legends and the finder's bars and the chart's scrub bar included.
Tide and depth stay in metres, and so does the wave climate under The spot,
whose numbers are from a different source and its own size classes.

**2026-11-28 — The wave's face leads, the swell beside it.** Riders read a
sea in face height, so wherever the sea is shown the face it stands up to on
the beach comes first, "3–4 ft face", and the sea it comes from beside it,
"2 ft @ 10 s swell" (`force5/src/waveFace.ts`; the formula and its limits in
docs/STAR_RATINGS.md). The Waves card on a spot page leads with the face, the
swell, its way and the water on the line under it; the hour's card in the
Waves graph ends with the face under the sea; the phone's tag reads both; the
table has a Face column before Waves. The map's wave pill has room for one
figure and gives the face's range with the period raised ("↙ 3–4ft ¹⁰s"); the
phone's peek gives the face, then the swell on a quieter line. The graph's
own figures stay the sea's height, as its line is.

**2026-11-09 — The now band is short, and the graphs carry their own days.**
The owner asked for "a couple of small cards" and "a little version of our
satellite image". The Stars now, Wind now and Waves now cards and the picture
are now one row as tall as a 96 px square of picture; beside the square, on the
same card, the hour the rose reads, its wind, and the High tide | Low tide
switch, so nothing lies over the picture. The rest of each card is used: on a
wide window the figure stands on the left and what qualifies it on the right.
The Stars card says what is true now ("Dark", "No stars", or the stars with
the wing), then the next stars, the time alone a link. On a phone the stars
take a row, wind and waves share one, and the picture's card another.

Each graph has its own row of day names as its first row, on the graph's
hours, in place of one row above the Wind title. Under the names, along the
top of the plot, is a rail with nothing else on it: the red Now and the
cursor's tag ride there, so neither can cover a name or a figure. A held
hour's cross is inside its tag. On a desktop the tag stands on the graph the
pointer is over.

A phone keeps no block of readings: its tag at the playhead says the hour,
then that graph's reading ("Tue 14:00 · 9 g14 kn", "Tue 14:00 · 2 ft 6 s"). A
tap on a row brings the same small label a pointer does, and rides with the
playhead; a second tap puts it away. The launch depth is in that label's tide
reading alone.

The strip's outline goes round whole day cards, a sliver under 48 px not
counted. A day whose name does not fit whole in what is left of it, to the
window's right edge as to its left, has no name, nor a daylight range without
one. The Sky and Direction rows keep every sixth hour where a group would
touch the next. The plot fades at its two edges and a figure that would be cut
there is not drawn; the lines and areas run on under it. The cursor's line
breaks at the figures of its hour, so it never strikes through what it points
to. The strips of nearby spots and days fade at their right edge, their last
card resting clear of it. A swell row past the lead model's split says so once
in words, and the label over it says the same: a split not forecast is not a
calm sea. The Direction rows name their figures in the rail (kn, gust; ft). On
a phone a warning's first line is its level and kind, its coast under the
chevron with the rest. The star row draws only hours with
stars; an hour with none says why in its label. Below 1180 px the warning's credit is
the same short line as beside it on a wide window.

The nearby spots are the riding places within 30 km, nine at most, and the
nearest however far: a riding place's page had been given none, so the strip
had never drawn. It stands under the name and Save, as the order above has it.

**2026-11-08 — The spot page's graphs start with the forecast.** This changes
the ruling of 2026-11-07 that the page's graph starts at Irish midnight: the
graphs and the strip's outline start at the first hour any model has wind, or
at now if that is still to come, and never draw empty hours before it. Today
stays whole in the data (2026-10-25) and in the hours after the first wind;
nothing of it is drawn where there is nothing to draw. The table keeps its day
from midnight.

**2026-11-28 — The full chart is the chart alone.** The owner: on the
chart the focus is the chart. It has no top bar: three round buttons float
over it, the size they were, the search at the top left (it opens into the
field, and a spot found is flown to), and at the top right the Layers and
the site menu, which is the way back to the Spot finder on every width; the
List and Map switch is the finder's alone. The field's chips, the zoom
buttons and the layers' rail are gone from it: a finger pinches, a wheel or
a trackpad zooms, the keys zoom the focused map with + and −, and the
Layers ends with a step out and in for a finger that cannot pinch (zooming
out has no single-pointer way otherwise). Layers
opens a sheet from the foot of a phone's screen, a box under its button on a
wider one, with the map unblurred behind it so a choice is seen as it is
made: the map's colours (Wind, Waves, Weather, Tide or off), the wind model
the chart draws, the wave model its Waves draw, the layers in their groups,
and the zoom. The field's legend stays, small, over the foot's right end, and the
model's name at its left opens the Layers at the model. The chart draws a
model of its own, ECMWF unless another is picked there, because it is
opened to see the weather coming in off the Atlantic and ECMWF's crop
reaches far out over it; it opens a little west of Ireland for the same
reason. The rider's model still rates every star and draws the finder's
map. The foot is the time alone, now a red line on it; a spot chosen is its
ring and, beside it or on a phone above the foot, its small card, with no
week drawn under the chart.

---

**2026-12-27 — A session's line says how fast.** On /track the line was one
colour from end to end. It is drawn in three, each a third of the session's
top speed: grey, ink and, for the fastest, the chart's magenta, which marks
the best of something. The wind's ramp stays the wind's. A key on the map
gives the speeds, and each figure over it stands under its name.

**2026-12-27 — The spot page's days end with the forecast.** A run that ends in
the small hours gave the strip one more day, a card of dashes over an empty
graph. A last day with no wind in its daylight is left out.

**2026-12-27 — The finder: one wind bar a spot.** The
owner picked the design. A card had four thin bars, each named by a symbol, and
none said when to go. It says now, in this order: the spot, its best stars on
the day and the hours that have them; the wind, large, in the wind's own colour
(a graph by the hour since 2026-12-30, below); and a line of words for the waves, the tide's
next turn and the weather at the hour shown. This replaces the card's bars for
the waves, the sky and the stars, and the ruling of 2026-10-28 that left the
tide off a card.

- **Pressing an hour picks it** on every card and on the map, and the arrow
  keys go from hour to hour.
- **On a phone, a pill tapped opens the spot's card,** the list's own, over the
  strip of hours. The map moves up where the card would cover the spot, and
  its round buttons stand over the card. This replaces the small peek beside
  the pill.

**2026-12-27 — From far out the chart has a label for each county.** A hundred
and fifty rings said that there are many spots. One pill a county says where it
is good: the most stars any of its spots has, its name, the wind across them
and the way it blows. No label stands on another. One with no room is its stars
alone. A press flies to the coast, where every spot has its own ring. Currents
and depths are drawn there too, not before.

**2026-12-27 — The chart's time runs from edge to edge.** This replaces the
playhead in the middle, and the bare ends it left, on the chart. The hour is in
words at the left, and under it is a block for each hour in its wind's colour,
the chosen one ringed. A chosen place's name stands beside the hour. The
finder's strip beside its map keeps its playhead.

**2026-12-27 — What is on the map is chosen by its picture.** The panel is "On
the map", not "Layers". The four fields are four pictures of their own colours.
Each switch says where it draws. The wind at the stations is "Measured wind".

**2026-12-27 — Settings shows one setting at a time, with your week beside
it.** The owner chose this from mock-ups. It replaces the one long page, its
two columns, the row of buttons down it and the frames round its pictures. At
the left is every setting with what it stands at; beside the list is the one
chosen, its name large. On a phone the list is the first screen and a setting
the next, with an arrow back.

- **What a setting does is shown under it.** The wind's strength and direction
  have your next seven days at a spot of yours, a day a disc, rated again as a
  handle moves. The weight has the wing we suggest in five winds, and the units
  have four winds read in them.
- **The wind has one scale:** the stars in their colours, with their counts in
  it, and two large round handles. The same two figures are under it on
  steppers, for a finger that wants one knot.
- **A handle is a disc of ink with the ground round it,** on the wind's scale,
  the direction web and the upwind circle. This replaces the dashed magenta
  ring of 2026-10-28: at this size a handle says itself that it moves.
- **Save is in the head at every width.** There is no foot.

**2026-12-27 — A member is a face.** Where no picture was given, the face is
one letter, dark on one of four quiet colours, and a name always has the same
one. A thread's row starts with the face of who started it and ends with who is
in it; a message has its face at the left and its words beside. A profile shows
the member's home spot with its picture, stars and wind now, and the wings,
board and foil they ride. All four are the member's to fill in, and what is
left empty is not shown.

**2026-12-27 — An empty page is the sea, and a way on.** Nothing
here yet, nothing found, a page that is missing and one that did not load all
open on one drawing (redrawn 2026-12-31, below), with no rider, wing or board.
It replaces the round grey icon, and everything
under it starts at the left. On a page that is nothing else it runs from edge
to edge; in a column it is as wide as the column.

- **There is something to open under it.** A missing page has the three spots
  with the most stars today, one to a county, with the hours that have them.
  In the community it is the threads with new replies, or the latest; in the
  marketplace, what is new.
- **The drawing's colours are its own** (`scene-*`), the same in both themes,
  and are used nowhere else.

**2026-12-28 — The finder's pills are small, and say no name.** For a day each
pill on the finder's map said its spot's name after its stars, and a long name
ended in three dots. The owner: "big massive pill things". They are as they
were: an arrow, the wind and its gust, filled in the stars' colour. A pill
pressed or pointed at has the name on its card.

**2026-12-28 — The spot page opens on the table.** The owner: "maybe we should
try having the default being just the table style of view". It says every hour's
wind, gust, waves, tide and weather as a figure. The graph is a press away, and
a rider who picks it finds it there next time.

**2026-12-28 — A name is never cut off with three dots.** The owner: "really
annoying". A spot's, a listing's or a thread's name goes on to a second line,
and its card grows. So do the county, the station and the town beside it. (The opening words of a
message, and the weather warning's one line, fade since the ruling of
2026-12-30 below.)

**2026-12-28 — The spot page says no depth at the launch.** The owner: "I just
want rid of this launch stuff". The tide's height stays, in the table and on
the graph. The depth beside it is gone from the table, and so are the line on
the tide at which the launch has a metre of water, its key, and the sentence
under The spot. With them goes the button that asked riders for an unknown
depth. The spot stands on the page only where there is a note on its shore.

**2026-12-28 — The table draws the wind's way.** The Direction column on a
spot's table is a picture and not words: a round patch of the coast, north up,
the sea blue and the land grey, with an arrow the way the wind is going. Into
the land is onshore, along the shoreline is cross-shore, out over the sea is
offshore, and an offshore arrow is red. The words are said to a screen reader,
and on a hover or a tap. Where the shore's facing is not known the arrow
stands alone.

**2026-12-28 — A table's first column is as narrow as its times.** The hours of
light are not said in the table's head: its rows are those hours. The stars
stand beside the time.

**2026-12-28 — The hour's card draws the wind's way too.** The owner, of "From
the east-north-east, cross-onshore": "Remove this slop text." The card has the
table's arrow over land and sea beside its figure, and no sentence under the
stars. Of "Falling to 15:28": "What does falling to mean?" The tide says its
next turn, "Next low 15:28".

**2026-12-30 — A finder card draws every hour.** The owner, of the wind in
three-hour blocks, which were three on a December day: "less quality, less
information". Of a row of hours, a graph and a whole table, the owner picked
the graph: "it shows the star ratings, it shows the gusts and the wind speeds
very clearly. And it shows the time." The wind is an area in its own colours
with the gusts fainter behind it, each with its figure; under it the hour's
stars are a strip in theirs, then the hour. The dark is left off. A day of
more than twelve hours has figures at every second one, and always at the hour
shown, which has a line down it.

**2026-12-29 — The spot page has a History tab.** The owner, of the year's
charts folded under the forecast: "this should be like a tab", and of the
charts themselves: "It's hard to really understand what this graph is
actually saying." Table, Graph and History share one switch. History has a
bar a month with its figure on it, under a title that says what is counted:
days a month over 12 kn (three hours in a row between 08:00 and 20:00), average wave height, days with powerful swell (12 s and
over). A compass shows the direction of each, in one colour. Every title says "average", the owner's word. No bands, no
ranges, no notes. It is not remembered: a page opens on its forecast, and
picking a day goes back to it.

**2026-12-29 — The foot of the spot page is its data sources.** The owner, of
"Check the water before you go out" and a notice that the water notices were
not loading: "Get rid of this at the bottom here." What stayed was a closed
"Data sources", since the licences ask for the credit.

**2026-12-31 — A spot page has a Social tab.** The owner, of the comments:
"they're right down at the bottom", and of events and other riders'
activities: "I think it's a higher level kind of tab". So beside the spot's
name, or under it where there is no room, are Forecast and Social, over the
forecast's own Table, Graph and History.

- **The page opens on the forecast,** and says there what the other tab has:
  how much is new since this device last looked ("8 new", in words), and the
  next event. A row at the foot of the forecast opens it too.
- **Social is the events ahead, the activities and the comments,** which stand
  beside the events on a computer. Add an event and Lost and found are there.
  An event has the forecast for its own hours.
- **A spot with no events has those within 30 km,** named by their spots.
- **An activity is at every spot within 5 km of it,** with the beach beside
  this one named: which spot is nearest is a matter of where a ride began.
- **It shows nobody more than they could see already:** what is published is
  members', what is on the map is everyone's while it is there, and a visitor
  is told only how many more there are.

**2026-12-31 — A spot page has no sources line.**
The owner, of "Data sources": "I want those to be hidden. You see them if you
open up the weather warnings." So a warning's credit and a water notice's are
under their own chevron, and the rest are listed in the site's terms. A warning
is its name and its dates: it says what it does to the stars only when it takes
them. The warnings are the width of the page.

## Still open

- **Preflight.** Tailwind's reset stays out (D3). Tried on 2026-09-22 with the
  map's colours all on the theme: the marketplace did not move, but all 36 map
  shots did (line heights, margins and box sizing through the dock and every
  panel). The map's stylesheets were written without a reset and lean on the
  browser's defaults; turning it on is a layout pass of its own.
- **`.legend-gradient`'s eight `rgb()` stops** in `src/styles.css` are a stale
  copy of an old wind ramp, in a rule nothing draws. Removing the rule is the
  owner's call.
- **Model hues are not theme values.** See the ruling of 2026-09-16. Whether
  they become theme values (a further family made official) or stay in
  `MODEL_CATALOG` beside the model list is undecided; they have not been checked
  for contrast or for telling apart, in either theme. Decide before the third
  ensemble lands.
- **The phone app** (`mobile/`) still draws from its own hand-written radius
  and shadow tokens in the old look; porting it is its own piece of work.

**2026-11-07 — The finder is the list, and the glow stays on the shallows.**
The owner on the line over the cards: "I just want the list of nearby
locations... simpler, more clean." So the finder has neither the day's best
hour over its cards nor the line saying where the list is measured from, which
replaces both in 2026-10-26 and 2026-10-27; the spots are simply listed. The
browser is asked only on the rider's word (the locate button on the map, since
the later entry of this date). On the
glow: "It's only meant to show essentially the really shallow parts of the
water, so it should only be a very subtle little glow around the coastline until
you zoom in and then you see the real data." It is drawn on the shallows and
reaches a few hundred metres past them, not out over the sea.

**2026-11-07 — The spot page keeps today whole, and the finder's map opens round
the rider.** The ruling of 2026-10-25 reaches the spot page: its graph and table
start at Irish midnight, and it still opens on the hour now. It reads the
models' own runs, so a morning hour can differ from the chart's, which carries
the finest run forward in the blend. With the rider's place known, the map
beside the list opens round them at `FOIL_FULL_ZOOM`, where the tidal depth is at full
strength, not fitted to every spot within 30 km.

**2026-11-07 — Every wind visual shows where the rider goes.** The owner:
"offshore is going to blow you out to sea, onshore is going to blow you to the
land. So it's the direction that you would move if you were windsurfing or wing
foiling." Every arrow points the way the wind blows, and every dial shows where
a rider would be carried: the offshore red on a loupe's rim stands on the sea
side, and the stars page's dial has offshore on the sea and onshore on the land,
as Settings does, with an arrow for each wind. The needle stands on that same side,
pointing out across the rim, so an offshore wind's needle is in the red. Compass
words stay the wind's own, "SW" for a wind from the south-west, as every forecast
says it.

**2026-11-07 — The loupe is always on the satellite picture.** The owner: "we've
already built this primitive... What direction you can sail in, that's what we
need to show here." A rideable hour always draws the rose: in an onshore wind
with no way out, two plain reaches, the no-go and the drift. Under the rider's
floor, in daylight, the picture draws the same rose faintly.

**2026-11-07 — One loupe.** The owner: "we've kind of built two primitives... we
just have one loupe." The satellite picture and the finder's cards draw the same
component, `Loupe` (shared/web/Loupe.tsx), a card's in small; the card's own
drawing is gone. The chart draws the same rose and dial from the same geometry
(force5/src/focus.ts) over the map.

**2026-11-07 — The list follows the map.** The owner: "if I scroll over to
Dublin and I don't have a location set, it should start showing me some of the
spots there... the user can change where they're searching by scrolling around
on the chart on the right hand side and then the list should update based on
what they can see." And: "Even if we show them just as little muted dots, that
would be better because then I can hover over it and then I can see the spot
information. Like I can see that there's no wind."

On a wide screen, with the heart off, the list is the spots in the map's view,
read when the camera settles and never through a pan, its sort and filter kept,
and with distances where the rider's place is known. At most 30 cards, and a
quiet line after the list says how many are in view and to zoom in for the
rest; their order goes by how wide the view is (the later entry of this date). An empty view says so. Before the
map has a view the list is the one 2026-10-26 gives, and the map opens as it
did: fitted to that list, or round the rider. It is never fitted because the
list changed, since a fit moves the map and the map is what the list follows.
The heart on keeps the rider's own list, fitted as before; under the wide width
the heart off is as it was. A card under the pointer no longer pans the map with
the heart off, because its spot is already in view and a pan would change the
list under the pointer; with the heart on it still does.

Every spot now stands on the finder's map: how, and what a hover shows, is
2026-11-08's.

This replaces, in 2026-10-26, the chart showing only the listed spots and being
fitted when the list changes, and on a wide screen the 12 spots nearest where
the chart was and "No spots within 30 km of you.", both of which stay for the
narrow list and the first paint. It replaces, in 2026-10-27, the spots nearest
where the chart was as what a wide list shows without the rider's place. In
the 2026-11-07 entry on the rider's place, the map still opens round them at
`FOIL_FULL_ZOOM`, and the list is then what is in view, not every spot within
30 km.

**2026-11-07 — The list's head is one row with a heart, and every card has
four rows.** The owner chose the design. The Favourites | Nearby tabs and the
spot count over the cards go; the head is one row, ‹ Day › ♥ ⚙: the day
stepper, a heart and the filter. The heart is a toggle that shows when it is on
(filled in ink, the heart filled). On, the list is every favourite wherever the
map is, the best first, and pressing it fits the map beside the list to them; a
rider with favourites opens with it on, and with none saved it says to press
the heart on a spot's card. Off, the list is the spots in the map's view, at
most 30, with the quiet line to zoom in. `/?tab=favourites` links open with the
heart on, and `/?tab=near` with it off.

With the best first asked for, the spots in view are ordered by how wide the
view is across, in kilometres, not by the zoom: wider than 180 km, the best
spot in each county leads (each a pill's width apart on the map), then the rest
by their stars, so the whole country opens on every coast rather than one bay's
neighbours, which share a forecast; from 120 to 180 km, by their stars; under
120 km, the nearest the map's middle first, as the rider is looking at one
stretch of coast. The rider's own order (nearest, A to Z) holds at any width.

"Use my location" leaves the filter sheet for a locate button on the map beside
the list, under the zoom. A first visit is never asked where the rider is; a
press asks the browser (again, even after a no, as the rider has now asked),
turns the heart off and opens the map round them, or round them and the few
nearest spots where none is within 30 km. Under the wide width the map has its
own locate button over the dock since that layout got its map (2026-11-08),
and the filter sheet has none. The map beside the list loses its Full chart button (the top
bar has Chart) and the line at its foot.

Every card shows four rows, whatever the map shows: Wind, Waves, Sky and Stars.
Waves is the sea's height hour by hour on its own ramp (`--color-waves-*`, pale
green to indigo, re-themed so the high end stays strongest), with the wave's
face on the beach every three hours (the middle of the range the pills give). Sky is the cloud, the sun's yellow at a clear sky to grey under a
full cover (`--color-sky-*`, which mean the weather and do not re-theme), with
the air's temperature on it and the rain as a strip of the weather's rain blue
along its foot. Water the open sea's waves do not reach (a lake, a lough, a
harbour inside its walls: the wave runs are read and none has it) keeps its
Waves row, empty. The Wind, Waves and Sky bars are one height and the Stars a
thin one under them. A row's figures and hours stand every third hour where the
run is hourly and every step where it is three-hourly, never crowded together,
and a figure at a bar's end is held inside it.

This replaces the head of two tabs and a count (2026-11-02), "Use my location"
in the filter sheet (the first entry of this date), and the two-bar card.

**2026-11-07 — The map's colour is one field, chosen with lit chips in a dock.**
The owner's design for the finder and the chart. What colours the map is one
field, Wind, Waves or Weather, chosen with three chips in a dock centred on the
map's foot (src/MapDock.tsx), the same on the finder and the full chart. At
most one is on, and pressing the one on turns it off. With none on, which is a
first visit, the map is dark and plain and the shallows glow blue round the
coast (the tidal depth); with a field on the glow hides. (Since 2026-11-16 the
glow is the fourth chip, Tide, a first visit's field, and none is the plain
map.) Wind is the coloured
wind; Weather is the sky with the rain over it (2026-11-08); Waves is the wave
height on the sea alone, and its chip is shown only while there are wave
frames for the map to draw (force5/src/mapField.ts `offeredFields`). The rider's last
choice is kept, none too (`wingfoil.map.field.v1`); a rider who had Coloured
wind on starts on Wind.

The chips are a kit variant, `Chip variant="lit"`: off, a ghost with no edge or
fill, a small line icon and a muted word, a faint fill under the pointer; on,
the chip glows in its layer's colour (`glow-*` in ui/theme.css), a fifth of it
for the fill, the edge at about seven tenths, the icon in the colour and the
word in full ink. No cross, a 150 ms fade, `aria-pressed`, one stop on Tab with
the arrows walking the chips and Escape turning the field off. Their words read
at 4.5:1 off and on in both themes; on white the edge takes a deeper shade so
the glow still reads (ui/tv.test.ts). This is an exception to the accent rule's
pressed chip filled in ink, for the map's layer chips alone: there the chip is
a swatch of what it turns on. Wind's glow is the wind ramp's mid green, so the
wind rule holds; the glows are a new colour family, written in the theme, and
the Waves legend draws the cards' own wave-height ramp (`--color-waves-*`), so a
metre is the same colour on the map as on a card.

The legend stands at the dock's right: "Shallow water" with its swatch with no
field on (since 2026-11-16 no field on has no legend, and the swatch is Tide's
when zoomed out), else the field's ramp with its unit and a few figures under it,
evenly spaced and never touching (src/MapScales.tsx). It names no source, and
on a phone there is none. Under the chips on the finder's map is the strip of
hours (2026-11-14). It and the cards share one hour both ways, and with a
field on the map draws that hour. The full chart keeps its scrub bar with the
stars, the dock standing over it with the chips and the legend alone. The chart's rail
loses Coloured wind, Tidal depth and Rain, and their exclusion of each other
(2026-11-06) with them; it keeps the particles, live wind, currents, the
depths, the satellite and the loupe.

**2026-11-08 — Pills for the cards in view, beads for the rest, linked on
hover.** The owner chose the design. On the map beside the list a pill is a
card the rider can see: every card at least half in the list's view has its
pill on the map, always, and none is left off because a neighbour is close,
reads the same or would touch it. The pills are read again 150 ms after a
scroll of the list comes to rest, never in the middle of one, and whenever the
cards change. A pill stands centred on its spot, with no dot under it and no
line to it. Where spots are close, each pill moves the least it must to stand
clear of the others, of the map's controls and of the dock, the sea side first,
at most about 40 px from its spot, and keeps a small notch on the edge facing
its spot, pointing at it (force5/src/pillPlace.ts); the first card's pill moves
least. Pills are neutral, dark with light words in either theme, never filled
in the stars' colours (until 2026-11-15, below), and say what the dock's field shows
(force5/src/pillContent.ts): with no field on, the wind's arrow, the wind with
its unit and the sky ("↗ 13 kn" and a cloud); with Wind, the arrow, the wind
and the gust; with Waves, the sea's arrow, its height and its period, and none
at a spot the sea's waves do not reach; with Weather, the sky beside the air's
temperature and the rain while it rains. The arrow alone may be red, offshore.

Every other spot is a bead: a dot of 4 to 5 px, off-white at low strength on
the dark map (dark on the white one) with a thin dark halo, the same whatever
the map shows, with a 44 px reach where the nearest bead is the one meant. A
bead a pill stands on gives it the place.
No spot's name stands on the map beside the list; the map's own place names
stay.

Under the pointer or the keys a pill turns light, light with dark words and
icons in either theme, and its card is outlined; a card under the pointer
turns its pill light. A bead under the pointer turns into its light pill and
outlines its card where the list has one. A bead pressed scrolls the list to
its card, or opens its spot where the list has none; a pill pressed opens its
spot. No card opens over the map beside the list, a station's reading's
included, and nothing there is ringed but the keys' focus.

This replaces, in 2026-11-03, the pills in the stars' colours with the spots'
names beside them; in 2026-11-06, the pill beside the list stepping down to a
dot; in 2026-11-07, every listed spot as a pill, the muted dot and its card
over the map; and in 2026-10-26, a press on any spot beside the list scrolling
to its card. The full chart's rings and names went the same day (the ruling
after this).

**2026-11-08 — The sky and the waves on the map.** The owner's design. The
Weather field is the sky: grey for cloud and the sun's yellow for a clear sky,
from ICON-EU's total cloud (`clct`) on the cloud's own ramp (`--color-sky-*`),
black where the sun is down (`--map-sky-night`), worked out from the sun's
height at each cell for the hour shown, twilight between, with the hour's rain
over it in the rain's blues (force5/src/sky.ts). Its code is a chunk of its own,
read only when the field is first on. ICON-EU reaches about three days: past
that the field draws nothing, and the legend says so quietly ("Sky map to
Wed") in place of its ramp, while the cards and pills keep their sky from the
other models. The legend is the sky's ramp, night to cloud to clear, and the
rain's beside it, a few words under each, evenly spaced and never touching.

The Waves field is the wave height on the sea alone, from ECMWF Wave over
the Atlantic (2026-11-28; before, the Marine Institute's Irish Shelf SWAN,
which can still be drawn), a frame every three hours, then six, on the cards'
own wave-height ramp (`--color-waves-*`), so a metre is the same colour on
the map and on a card; land and the open sea past the model's grid are left
clear. Where the model leaves the water by the shore unsolved, the nearest
solved cell's height is carried in, as far as a card reads the model's figure
(8 km for SWAN, 40 km for ECMWF), to the basemap's coast (2026-11-15). Its
legend reads "Metres" with 0, 1, 2, 3 and 5+. Its chip stands only while the
model's pointer lists frames, as the page finds once it is idle; the source is
named in About the map, never in the dock. This replaces, in 2026-11-07, the
Weather field as the rain alone and Waves as a chip to come.

**2026-11-08 — Map | List under 1100 px, the best five as pills where no list
stands beside the map, and no range ring.** The owner's design. Under 1100
pixels the finder is the map or the list, the map first: the top bar, the map
the screen's height, a Map | List switch (a small dark pill) over the dock, a
locate button, and the dock at the foot, the three chips the screen's width
and the strip of hours under them (2026-11-14), with no legend and no zoom
buttons. The list is its one-row head and its cards, the switch and the chips
staying where they stood on a solid strip; the hours go, the cards having them.
With the heart off the list is the spots the map showed. "Use my location"
left the filter sheet: the map's locate button asks.

On the phone's map and on the full chart, where no list stands beside the map,
the best five spots in view have pills (force5/src/pillBest.ts): the most
stars at the hour, then the rider's favourites, then the map's own figure (the
wind, the wave height, or how fine the sky is), spread at least about 90 px
apart and never two saying the same side by side where five can be. Zoomed
in, where a handful of spots fill the screen and neighbours share one
forecast, the rest of the five go to any spot in view whose pill on its spot
stands clear of the others (2026-11-28), a pill by the map's edge reckoned
moved in off it: a spot with room for its pill is not left a bead. They are chosen again only when the camera rests somewhere new or the field
changes, never through a scrub, so they hold still while what they say moves.
Every other spot is a bead, and no spot's name stands on the full chart either.
A pill tapped turns light and stays a pill: on the phone a peek opens over the
dock with the spot's wind, waves, weather, tide and stars, and a second tap
opens the spot; on the chart the scrub bar becomes the spot's forecast
(2026-12-09, below), and the chart has no card.
A tap among close spots means the nearest of them, finger or mouse: there is
no "Spots here" list to choose from. A spot chosen in the search is flown to, given its light
pill and chosen: beside the list its card is outlined and brought into view,
on the phone its peek opens; it no longer opens the spot's page from the
finder. The finder's map shows no station's tag: at the country's zoom they
read as a second set of pills. The range ring goes as a style; with the loupe
off there is no mark round the open spot but its light pill, and the loupe
stays an on/off glyph in the rail.

This replaces the list alone under 1100 pixels (2026-10-26), the List and Map
buttons' going (2026-11-01, for the finder under 1100 pixels), the range ring
and the spot's name beside its light on the chart (2026-11-02), and the
station tags beside the list (2026-11-03).

**2026-11-08 — No full chart on a phone.** The owner's decision. Up to 720 px
the finder's Map and List are the whole of it: Map | List stands in the top bar
beside the search, in place of Chart, and the layers are the dock's Wind, Waves
and Weather. The chart's address opens the map, a spot's chart address opens
the spot's page, and the menu leaves out Chart and the tour. Wider screens keep
the chart.

**2026-11-10 — The chart's loupe on the picture, and red only for the wind
blowing.** The owner: the loupe on the satellite picture was "different from
the one we use in our chart", and "the red offshore is too confusing because
the wind isn't blowing that way"; the loupe is on the picture "because it shows
where you can go and drift". The chart, a spot's satellite picture and the
finder's cards now draw one loupe from one drawing (force5/src/loupeDraw.ts,
its look force5/src/loupe.css): the fine rim with the compass ticked outside
it, N, the ride rose with its words and distances, and the needle in the
wind's colour. On a photo it is drawn in the photo's own white, shade and red,
as the chart is in the dark. The bezel is red only where the hour's wind is
carrying a rider out: OFFSHORE along a red arc for an offshore wind, a lighter
span for a cross-offshore one, and nothing for any other wind. The spot page's
picture grows from the 96 px square of 2026-11-09 to a frame the rose fills,
drawn at the picture's own scale so its distances are true: on a phone the
width of the page under the cards, wider than that beside the cards, which
stand one over another. The half-way ring's distance is written only where it
clears the rim's.

**2026-11-10 — The chart again on a phone, from the menu.** The owner: "we
need to introduce the chart again, like it was, except Map and List should stay
the exact same... chart should only be accessible through the hamburger menu."
This replaces the entry of 2026-11-08. Up to 720 px the finder's Map | List
stays in the top bar, and the menu's Chart opens the full chart (`/?map`) as
it was. On the chart the top bar's switch says List and goes back to the
finder's list; there is no Chart or Spots button in the bar. A link to a spot
on the chart from elsewhere (`/?spot=keel`) still opens the spot's own page on
a phone, and the tour stays off the phone's menu.

**2026-11-14 — A rated ring for every spot on the chart again; the pills stay
on the finder's map.** The owner: on the chart "we used to have a little
circle for every spot, which showed the wind direction, and it was coloured by
the wind conditions and showed how many stars it got"; "it was very simple to
look at the whole area on the chart and see which spots were good and which
weren't". The pills work better on the finder's simple map, and the chart
should have the more detailed version. So on the full chart (`/?map`) every
spot is its ring again (force5/src/lights.ts, src/map.css): filled in the
stars' pink to purple from one star to five, dashed at none, grey in the dark,
struck in red offshore, its figure the stars at the hour and a short arrow
blowing downwind, red where it is offshore or cross-offshore. The open spot's
ring is a size up, with its riding wedge behind it. From the national zoom a
rated spot's ring is a size up and keeps its arrow, a spot with no stars is a
small dot in its own colour, and a ring that would stand on a better one steps
down to a dot; closer in a dashed ring with no stars gives way to a rated one
beside it (`thinRings`). Every spot stays on the chart. No spot's name stands
there: under the mouse or the keys a ring grows and says its name and wind on
an ink label beside it. A ring tapped opens the spot on the chart as a pill
did, with its card beside the ring and its arrow on a wide screen and the
scrub bar below.

The finder's map, beside the list and the phone's Map, keeps its pills and
beads unchanged. This replaces, for the full chart, the best five pills and
the beads of 2026-11-08, and the ring with no arrow from the national zoom of
2026-11-06.

**2026-11-14 — A strip of hours under the finger, about eight across a
phone.** The owner, from the site on a phone: the map's time was a play
button, a day's arrows, the chips and a plain slider with no hour marks, and
scrubbing it lagged, the map stepping an hour at a time behind the finger;
the chart's strip squeezed the whole week into the screen's width, about two
pixels an hour, "far too zoomed out". Both are now one strip of hours
(`src/TimeStrip.tsx`, `src/stripHours.ts`): about eight hours across a phone
(an hour 40 to 60 px wide, so a day or so across a desk's screen, never a
week), a notch for every hour, every third hour's figure, and the day's name
where a day begins ("Mon 14"), past midnight straight on into the next day.
A playhead stands still in the middle and the hours slide under it: the
browser's own scroll, which a finger drags one to one and flings on with the
platform's momentum, coming to rest on one of the forecast's hours (scroll
snapping); a mouse drags it, a wheel turns it, a tap or a click glides to an
hour, and the keys step hours and days. The motion is never the page's: the
words over the playhead are written on each frame without a render, the page
is told the hour only as the playhead crosses into another, as an update
that waits on nothing, and the map reads the frames either side of its hour
ahead. On the finder's map the dock is the Wind, Waves and Weather chips and
the strip under them, the hour in words over its playhead ("Today 16:00",
"Sun 09:00"): no play, no day arrows, no tide and no spot. The days step in
the list's head alone. On the chart the scrub bar keeps its readout and its
drawing (the wind and gusts, the stars, the waves and the tide, or with no
spot the spots with stars), drawn along the same strip and scrolled under the
same playhead, its wind scale the whole forecast's so the curve never
stretches under the finger. This replaces the hour bar of 2026-11-07 (play,
the words, and 06 to 21), the phone's day arrows on it (2026-11-08), and the
scrub bar's week in view sliding on through the fortnight with a playhead
dragged across it (2026-11-01).

**2026-11-15 — The pills in their stars' colours, and every figure with its
unit.** The owner, of the finder's map: a pill is black, white under the
pointer, and should instead "change colour based on how many stars it gets";
and a wave pill's bare "2" did not say feet or metres, nor the wind's its
unit. So a pill on the finder's map (beside the list and on the phone's Map) is
filled in its spot's stars' pink to purple, one star to five, as the chart's
rings are (`--color-stars-1…5`), edged a step deeper, its words in ink on the
two pinks and in paper on the three purples (`.lt-tint`, src/map.css). With
no stars at the hour, after dark, or with Waves on, it stays neutral, dark
with light words: the stars rate the wind, not the sea. A cross-offshore
arrow, red, stands on a small dark disc so it does not sink into the pink.
Under the pointer, the keys or its card a pill still turns light. Every
figure says its unit after it: the wind with no field and with Wind ("↗
13kn", the gust raised beside it), and a wave's height in the rider's feet
or metres ("↙ 2ft", its period raised beside it); Force alone says itself
("F4"). This replaces the neutral pill of 2026-11-08 and the bare figures
with Wind and Waves.

**2026-11-15 — The wave colours reach the coast, and a calm sea reads as
sea.** The owner asked that the Waves field's colours reach the coast. SWAN
solves no water next to much of the shore: most of Dublin Bay, and the first
few kilometres off Portmarnock, Malahide, Rush and Skerries, are land to it,
so the colour stopped offshore and left a dark band along the coast. Now each
unsolved cell within 8 km of a solved one takes the nearest one's height, the
same reach a spot's own figure is read from (force5/src/waveField.ts,
`carryToCoast`), and the picture is drawn for the view and kept to the
basemap's sea, read from the chart's own water each time the map settles
(force5/src/waveLayer.ts): the colour reaches the coast the chart draws, and
never the land, a lough or a river. Past the view, until the map settles
there, it is SWAN's own sea alone. In the dark theme the ramp's calm end
(`--color-waves-m0`, `--color-waves-m05`) is lifted to a muted sea-green, a
step lighter than the deepest depth tint and greener than any, so a flat sea
reads as the field's colour, not as the chart with nothing on it. This
replaces the Waves field's colour ending midway between SWAN's last wet cell
and its first dry one (2026-11-07).

**2026-11-15 — Wave stars, in their own green.** The owner asked for a way to
rate the waves, apart from the wind, with "another colour for the waves", and
picked green. Each daylight hour's sea has wave stars out of five
(force5/src/waveStars.ts, docs/STAR_RATINGS.md), the period first, never
moving the wind's stars. They are a leaf green, pale to deep, one star to
five (`--color-wave-stars-1…5`), kept apart from the wind's pink and from the
sea's height ramp (sea-green to indigo). With Waves on, a pill on the
finder's map is filled in its wave stars' green the way a pill is filled in
the wind's pink (`.lt-wave.ws1…5`), and neutral with none; a card's Waves bar
carries them as a strip along its foot, as the sky carries the rain; the
phone's peek gives them after the sea's figures; and the spot page's Waves
section is headed by their strip, as the Wind section is by the stars, the
hour's label giving the stars.

**2026-11-15 — A hover shows the data, never an explanation of it.** The
owner: "hovering over data should only show the data. It shouldn't explain
the data." The spot page's hour labels give the figures alone: the wave stars
without their reason, an hour with no wind stars as "No stars" without the
reason, and the gust factor as its figure without what it costs (in the
label and in the table's cell). The graphs no longer mark where the models
change: the wind's and the waves' "<model> from here" lines and the Wave
blend's "<model> ends" marks are gone, and each model's line simply stops
where its run does. This replaces the dotted run-end mark of 2026-11-04 and
the reason in the wave stars' label of the entry above.

**2026-11-15 — The spot page's day and hour pinned at the top.** The owner
approved a redesign of the spot page that keeps its stacked Wind and Waves
graphs on one timeline, their figures, the days ahead, the loupe on the
picture and adds a dashboard's navigation,
cards, filters and motion. It comes in four steps; this is the first. The
day cards and a time slider sit in a bar that stays pinned under the site's
bar as the page scrolls through the forecast (the site's bar stays at the top
of a spot's page for it), on a phone as on a desktop. The slider is a ruler
of the week's hours, a tick an hour (a three-hour row further out is three
ticks wide), each with a small bar for its wind, in the stars' pink where the
hour has stars, grey where it has none; the nights are shaded, the hours
after dark left out where the rider hides them, and a day's first hour has a
taller mark. A needle stands still in its middle, the hour over it on a tag
("Now", "Mon 13:00"), and the hours move under it: a drag, a swipe, a wheel,
a tap on an hour or the keys (an hour, a day with Shift or Page Up and Down,
Home back to now) choose the page's hour. It is the one hour the page already
had: the graphs' cursor and a phone's playhead go to it and the graphs scroll
to keep it in view, and the picture's loupe reads it. An hour chosen anywhere
else (the pointer on a graph, a held hour, a day card, Now) moves the slider
to it, gliding there when it is far. The day cards are smaller to stay
pinned: the name, then the best stars and the wind's range on one line (the
stars alone on a phone), then the day's curve along the foot (gone since 2026-12-30). The card of
the day the chosen hour falls in is filled in ink, replacing the capsule on
its name of 2026-11-09; the outline round the days the graph shows stayed
until 2026-12-30.
The graphs' day names hold under the pinned bar, and what the page scrolls
into view lands under it.

**2026-11-15 — The spot page's hour in four cards, the picture beside them.**
The second step of the redesign above. Under the pinned bar, "Stars now",
"Wind now" and "Waves now" give way to a Next good window bar and four cards
that read the page's chosen hour (now, where none is chosen), so the slider,
a day card, a held hour or the pointer on a graph moves them as it moves the
graphs. The bar names the first run of hours ahead with three stars or more
each, its best stars and its hours ("Mon 15:00–16:00 →"); a tap takes
the page's hour to the first of its best hours. With no such run ahead it
names the next hours with any stars ("Next stars"), and with none of those
says so. The cards: Wind (its stars, or "Dark", or the warning or
notice that takes them away; the speed with the gust in the gust's colour,
the unit, an arrow the way it blows; "SE · cross-shore", in the warning red
when offshore or cross-offshore), Waves (the wave stars, the height in
the rider's units with the period, the direction and the water's measured
temperature; "Water" with the temperature alone where no waves reach), Tide
(the height, rising or falling, the next high or low and its time) and
Weather (the air, the sky's glyph, feels like and the rain). At now the Wind
card says the paired station's fresh reading, as before. The satellite
picture with its loupe sits beside the cards on a wider screen, its foot
level with theirs (the row's height is the cards'), and under them on a
phone. The words under the picture go: the loupe's own foot box says the
wind and the shore, and the High tide | Low tide switch is small, over the
picture's corner. This replaces the cards of 2026-11-08 and 2026-11-09, and
their rule that the cards always say now. Without a picture the cards run
four across a wide page; a point on the open water has no bar and no stars.

**2026-11-15 — Tabs over the spot page's graphs.** The third step of the
redesign above. Directly over the Wind graph, on a desktop: the model tabs
(Blend, then each model), which are the rider's one model choice, the one the
map draws and the stars rate (the ruling of 23 October 2026), not a setting of
the page's own; a thin rule; then a switch for each of the graph's rows that
can go: Stars, Direction (its figures and the gusts' marks with it), Models,
Sky, Rain, Tide and Current. Over the Waves graph: Wave stars, Direction (the
period with it), Models and Swells (every swell train and the wind sea
together). The Wind and Waves rows themselves always stay. Models, Current,
the wave Models and Swells start off, the rest on, and the rider's switches
are kept on the device for their next visit (force5.prefs.v1 `spotRows`). A
row switched off folds away and one switched on opens: its height eases from
where it is to where it is going, the rows under it and the graph's foot
moving with it, the row itself cut to its open share and fading as it goes
(at once where the rider asks for less motion). The key under the graphs
names only what is drawn. A switch is offered only where its row has
something to draw: no stars at a point on the open water, no Swells where no
model splits the sea. On a phone there are no tab rows: one "Model & rows"
button in the Wind heading, beside the Graph | Table switch, opens a sheet from
the foot of the screen with the model, the Wind rows and the Wave rows. The
models' names leave the Wind heading, as the tabs name them. The Table view
keeps every column whatever the switches say (they are the graphs' rows), with
the model tabs over it, as the model moves its wind and stars.

**2026-11-15 — Bars on the spot page's graphs, motion, and an hour's card
broken down.** The fourth and last step of the redesign above. The forecast
is hourly, so the Wind row draws an hour as a bar (a three-hour row further
out is a bar three hours wide): the wind as the bar, in a neutral grey, the
gust as a fainter part of the same bar above it, the whole bar in the stars'
pink where the hour has stars, as the time slider's are. The wind's area,
its line and the gust's dashed line are gone, and with them the band where
the models disagree on the Wind row; the Models row keeps that band. Where
the hour is the blend's (the rider reads Blend), a small dot in each blended
model's own colour stands at that model's wind on the bar. The Waves row is
a bar an hour as high as the whole sea, the swell below and the wind sea
above in the shares of the sea's energy they carry (a height's square, as
the heights add); where the lead model does not split the sea, the bar is
one colour. The figures stay printed on the graph, under the bars.

When the model, the rows or the hours shown change, nothing is drawn again
from nothing: every bar, dot, line, scale and row height eases from where it
stands to where it is going, over the half second a row takes to fold
(`useEased`, spot/web/report/opening.ts, a cubic ease-out), from wherever it
had got to if it was still moving; with less motion asked for, at once. The
bars are drawn in their row's own place and moved there whole, so a row
folding above them, or the hours scrolling, does not draw them again.

The card beside the pointer (or under a finger's tap) breaks the hour down,
every line on one line, its figures in a column and a gust or a period in a
smaller, quieter column beside them. On the wind's rows (Stars, Wind,
Direction, Models): the hour, the direction and the shore on its right; where
the hour is the blend's, a line a model ("ECMWF 12 g21") with its dot, and
the measured wind at Now; then under a rule the hour's own, the blend's or
the model's ("Blend 14 g22 kn"), and the gust factor or the stars as before.
On the Models row the lines are always each model's, the total the blend
it draws. On Sky and Rain: the air, how it feels, the rain and the cloud,
the sky in words on the right. On Tide and Current: the tide, its next turn,
the launch's depth and the current, rising or falling on the right. On the
waves' rows: the wave stars on the right, each swell and the wind sea with
its direction, height and period, then under a rule the whole sea; on the
wave Models row, each model and the blend. It is still the data alone (the
entry of 2026-11-15 above), and replaces what the label of 2026-11-08 says
row by row.

**2026-11-16 — Tide is the map's fourth field.** The owner: "On the map view
we have Wind, Waves and Weather. There should be a fourth option, Tide, and it
shows the tidal gradient that we've built." The dock's chips are Wind, Waves,
Weather and Tide, in that order, one at a time as before
(force5/src/mapField.ts), on the finder's map and the full chart alike. Tide
is the tidal depth (2026-11-06): the shallows coloured by the water over them
at the hour shown, the seabed's heights above LAT against the nearest tide
station's prediction for that hour (behind a weir, the basin's own level), so
it moves with the tide as the hour moves. Beside the list the hour is the
cards', which the strip of hours scrubs; on the full chart, the scrub bar's.
From `FOIL_MIN_ZOOM` in it is the depths themselves; further out, the coast's
faint glow, with no tide in it. Its chip glows in the shallows' own blue
(`glow-tide`, the legend's swatch), with the tidal depth's glyph as its icon,
as About the map draws it.

Its legend is the depth of water at this tide, as a ramp generated from the
scale the map draws the water with (`depthScale`): the foreshore the tide has
left ("Dry"), the waterline, then the water from 0 through the step at 1 m,
where a mast clears the bottom, to 3 m, fading out past 6 m. Out past the
depths' zoom the ramp gives way to the glow's swatch and "Zoom in for this
hour's depths", as the other fields' notes stand in for theirs.

None is now the plain map. Tide is a first visit's field, because the owner
wanted the tidal depth on the finder's map from the start (2026-11-06): the
map opens as it did, with the shallows glowing, but the chip lit says what
the blue is, and pressing Tide again (or Escape on the chips) turns it off
to a dark, plain map with no glow and no legend. A Waves rider where no wave
frames are listed sees Tide meanwhile. The choice is kept in
`wingfoil.map.field.v2`, none too; a choice kept before in
`wingfoil.map.field.v1` is read once, its none (which was the glowing
shallows) as Tide, and a rider who had Coloured wind on still starts on Wind.
Under Tide the pills say what they say with none: the wind and the sky. On a
phone the four chips share the dock's width, each as wide as its word, and
under 360 px without their icons. This
replaces the map with no field on as the tidal depth and its "Shallow water"
legend (2026-11-07). The phone app's chart has no field chips (its Layers
sheet keeps a Tidal depth switch) and is unchanged for now.

**2026-11-16 — No time slider on the spot page; one heading over the Wind
graph and table; a model chosen eases.** Three corrections to the redesign
above, at the owner's request after it shipped.

The time slider under the pinned day cards (the entry of 2026-11-15) is
removed: the owner found it served little purpose. The day cards stay pinned
under the site's bar, and the hour is chosen as before everywhere else: the
pointer on a graph, a held hour, a phone's playhead, a day card (today's back
to now) and the Next good window. The graphs' cursor, the playhead, the
picture's loupe and the hour's cards follow it as they did. Where the
earlier entries say the slider moves or follows the hour, read these.

The Wind heading reads the same over the graphs and the table: "Wind" on
the left, the Graph | Table switch on the right (a phone's Model & rows
button just before it), and on a desktop the model tabs under it. Before, the
table dropped the title and moved the switch to the end of the tabs' row.
The Waves heading is laid out the same way, the wave models on its right.

Choosing another model eases as switching a row does. The models' runs start
at different hours, so the hours the graph spans start earlier or later with
the model (the hours start where the wind does); before, every bar, figure
and day name moved along by the hours put on or taken off at once, and the
graph seemed to jump to another screen. Now the hours on screen stay where
they are while their bars ease to the new model's, and an hour one model
has and the other has not grows from the foot or goes down to it. Where the hours that were
on screen are gone, or on a phone, where the playhead stays on its hour,
what is on screen glides to its new place over the same half second. A
day's width with the night hidden is a whole day's lit hours, so it no
longer changes with the model. With less motion asked for, the new model is
drawn at once, still in place.

**2026-11-28 — Waves on the map cover the Atlantic, from ECMWF Wave.** The
owner saw the Waves field cover little more than the east coast: SWAN's
frames are a crop of the sea round Ireland, 11° W to 5° W, while the chart
reaches 30° W. ECMWF Wave now publishes wave-height frames over the ECMWF
wind's own box, 30° W to 2° E and 44° N to 62° N, at every step of its
fifteen days, and the Waves field draws them by default. Its 0.25° cells are
some 25 km, so by the shore it is the open sea's height, not the beach's: the
cell by every coast is land to it, and its heights are carried in up to
40 km, as far as a card reads its figure, to the basemap's coast. SWAN's finer
frames can still be drawn in its place (src/useWaves.ts takes the model), and
About the map names the model drawn.

**2026-12-07 — The spot page has a way back, and no line of nearby spots.**
The owner, on a phone: "there should be a back arrow to go back to the list
of the spot finder", and the line of other spots under the name "is clutter".
An arrow now stands before the spot's name. From the finder it steps back in
the browser's history, so the list is as the rider left it, on the same tab
and as far down; from anywhere else (a shared link, the search, the chart) it
is a link to the finder. The line of nearby spots of 2026-11-08 is gone at
every width, with the forecasts the page read for each of them after it had
drawn: comparing places is the finder's work, and it is now one tap away. A
point on the open water still names the nearest riding place under its name.

**2026-12-07 — The chart's model name picks the model.** The owner: "the
lower left hand wind model picker should pick the models not open the
layers." The name over the chart's foot, which opened the Layers at the model
(2026-11-15), is now the list of the chart's models itself: pressed, a phone
shows its own picker with ECMWF, HARMONIE, ICON-EU and GFS, and the one
picked is drawn. The Layers keep their own choice of the model, and the two
say the same.

**2026-12-07 — The chart's Layers are rows, each control at its right.** The
owner called the sheet "quite messy" and asked whether lists at the right
would be better than the segmented pickers. It had nine headed groups for
twelve controls, three kinds of control and two notes, and it scrolled on a
phone. The map's colours stay one control across its head, every answer in
sight, because the map changes behind the sheet as it is pressed. Under it
there is a row for each thing else, its name on the left and its control on
the right: the wind model and the satellite photo are lists, each layer is a
switch, and the zoom is its two buttons. There are no headings, and the
glyphs beside the layers' names are gone. The wave model has a row only
while the Waves colour the map, and the line about the stars' model is said
only where it is not the chart's. The owner chose this over lists alone with
the chips kept. This replaces the groups of 2026-11-15.

**2026-12-07 — Settings is rows, then the pictures.** Settings had six
headed parts, each with a line of help, small grey names over its controls
and a rule between one part and the next, for what is mostly a list of
values. It now opens as the chart's Layers do: light, dark or auto across
its head, because the screen changes as it is pressed, and under it a row
for each value, its name on the left and its control on the right (the
kit's `SettingRows`). The weight is a stepper. The wind's units, the wave
height, the hours and the wind's and the waves' models are each a list
behind a face that says the answer in words. A note under a name says only
what the control cannot: what the weight is for, and what the chosen model
is. The three pictures (wind strength, wind direction and riding upwind)
keep their headings and their one line of help, because each has to say
how it is dragged, and the models in the blend are a heading and their
list. Parts are kept apart by space, with no rule. On a desktop the rows
stand at the left over the wind direction, and the wind strength at the
right over riding upwind. Nothing that could be set before is gone, and Save
and Cancel are as they were. This replaces the parts and their help lines
of 2026-10-26 and the Forecast part of 2026-11-01.

**2026-12-07 — The spot page's Model and rows sheet is rows.** On a phone
the sheet had three grey names over a model control five answers wide and
two groups of chips, whose names ("Direction", "Models") said which graph
they were for only through the name above them. It is now laid out as the
chart's Layers are: the model is a row with its list behind a face, and
each row of the graphs is a row with a switch, the Wind graph's and then the
Waves graph's, the three runs kept apart by space. The waves' rows are named
in full ("Wave direction", "Wave models"), so no heading is needed. The
sheet and its button are called Model and rows. A desktop keeps the model
tabs and the chips over each graph.

**2026-12-07 — The phone's List and Map is the top bar's own button.** In
the top bar the switch had kept the look it has over the map, a dark pill's
light grey words, which on the white bar read as a control that is turned
off, and it stood shorter than the round buttons beside it. In the bar it
is now an outlined button in ink, at their height, as Chart is on a wider
screen. Over the map it keeps its dark pill.

**2026-12-07 — About the map says each thing once.** The grey asides beside
a heading stay where they add a unit or a source ("metres below chart
datum", "knots", "INT 1") and are gone where they only said the heading
again ("a pill or a bead", "solid, outlined, dots", "either or both"). The
key's marks have a hairline between one row and the next and none under the
last, so an odd mark out leaves no rule under an empty cell, and the
chart's scale stands on a quiet line of its own under the lede.

**2026-12-07 — An hour card's second line may wrap, and an empty Spot
section has no card.** On a phone the Waves card cut its second line short,
losing the sea's direction and the water's temperature; each card's second
line may now take two lines. Under The spot, when nothing is known about the
launch, "No survey of the seabed reaches this launch yet." stands bare in
grey under the heading, as an empty state has no frame; the soft card is
kept for a depth or a note on the shore.

**2026-12-07 — The spot page's table is tighter, keeps its hour, and says
the wing with the stars.** The rows were about 52 px for one line of text;
they are about 40 on a desktop, and a touch height on a phone. Figures are set
at even width, so a column reads digit under digit. The Wing column said the
same size in every row on a calm day, because the size is held at its largest
in light wind, the same hours that have no stars. The wing now stands beside
the stars, in the hours that have stars, on a desktop, and its column is gone.
On a phone the table showed the hour, the stars, the wind and its direction,
and cut off the rest at the page's edge with nothing to say that it scrolled.
It now runs out to the screen's edge, so the next column shows that there is
more, and the hour holds still at the left while the rest is scrolled.

**2026-12-07 — A spot's card on the chart, and its peek on a phone, are
lines with no names.** The card had a column of small grey names (Wind,
Waves, Weather, Tide) beside figures that already say what they are, a row of
five dots for no wave stars and another for no wind stars, and the hour in
words that the scrub bar or the strip of hours says just below. It is now
the name and the county, then a line each: the wind's arrow, the wind and the
gust; the wave's face and, under it, the swell; the sky's glyph and the air;
and the tide's glyph with "Rising tide, high 14:20". The wind's stars stand at
the end of the wind's line and the wave stars at the end of the waves', each
only where the hour earns some, or would but for the gusts or the shore; an
hour with none says "No stars" (or "Dark") once, on the wind's line. A line
with nothing to show says what is missing in words ("Waves not known", "No
sea waves here", "No tide here"). The hour is not said on the card. This
replaces the rows and the foot of the peek of 2026-11-09 and the card of
2026-11-14.

**2026-12-07 — How the stars work says who they are for in sentences.**
The line under the page's lead had small grey names over its controls
("Stars", "Model") on a desktop, and on a phone, where those were hidden, it
read "Ours Settings ~80 kg HARMONIE", which says nothing. It is now two short
sentences with the folds and the link inside them: "Our stars, from
HARMONIE. Wings sized for ~80 kg. Change the stars in Settings." The model and
the weight open below the line as before. The page no longer says that the
spot page marks where one model hands over to the next, which it stopped
doing on 2026-11-15, nor that the stars never come from a mix of models,
which Blend does.

**2026-12-07 — About the map's key has the chart's ring.** The key said
"every mark on the chart" but showed the finder's pills and beads alone,
told the reader that the chart has pills (it has had a ring for every spot
since 2026-11-14), and that a tap among close spots "asks which" (it takes
the nearest since 2026-11-08). It now leads with the ring, drawn as the chart
draws it, says that the pills and beads are the finder's map's, and says what
a tap does. The four marks make two even rows.

**2026-12-07 — The spot page's graphs name their rows with glyphs.** The
owner: "I don't like lots of text in menus or on screens. Even in the
timeline data bars on spot pages I would prefer use glyphs instead of
writing like "direction", etc." The column at the left of the Wind and Waves
graphs named each row in a word, with "kn, gust" under Direction. Each row
now has a glyph there instead: a star for the stars (the wind's and the
waves'), lines of wind for the wind, a compass for the direction, a chart's
line for the models, a cloud and the sun for the sky, a drop for the rain,
the map's tidal depth for the tide, the chart's feathered arrow for the
current, waves for the waves and a stopwatch for the period. The compass is
a ring with a needle, so it never reads as one of its row's own arrows.
Under a glyph stands the unit that its row's figures need: knots under the
wind's direction, feet under the waves', millimetres under the rain and the
current's unit under the current. The swells share one glyph, two crests
rolling in (2026-12-27). The column is 44 px wide on a desktop and 36 on a phone (it was 72
and 68), so the hours have more room.

A glyph is the same wherever its row is named, so a rider learns it once. It
stands beside the row's name on the switches over a desktop's graphs and in
a phone's Model and rows sheet. It heads the table's column with the unit,
where the face, the gusts and the air keep their words because they have no
row. And it stands beside its name in the key's first group, The rows, which
is where a rider looks one up. Every glyph keeps its word for a screen reader
and says it to a pointer or a tap (2026-12-27). The table's "Gust factor" is "Gusts", since its
figures say "1.4×". On a phone the tag on the Waves graph's playhead says the
stars and the face only: the sea's height and period are the rows under it.
The glyphs are one set for the whole site, in shared/web/readingGlyphs.tsx.
This replaces the names' column of 2026-11-04.

**2026-12-07 — The spot page's cards say what they are with glyphs.** In the
same pass for fewer words, the four cards of the hour no longer have a name
over their figures. Each has the glyph that its row has in the graphs: the
wind's lines, the waves, the tidal depth, and the cloud and sun for the
weather. A card with only the sea's temperature keeps the word "Water". The
phone's Model and rows button is its sliders alone, named for a screen
reader and on a hover, as the finder's own options are. The count of wave
models beside a phone's Waves heading is gone, and a desktop still names
them. The graphs' days are named as the day cards name them: "Today 7",
"Tue 8", "Wed 9", with the hours of daylight beside them on a desktop. The
heart that keeps a spot is the heart alone at every width, filled when it
is kept, as on a phone and on the finder's cards. A point on the open water
says "nearest spot" rather than "nearest riding spot".

**2026-12-07 — The spot index and the empty pages say less.** The index's
lead is "149 riding places, by county.", and the count beside each county is
gone, because the county's card lists its places. An address that names no
spot says that nothing has that name and that it may have been renamed; its
two buttons, All places and Chart, are the ways on, so the sentence that
named them is gone. The missing page's picture is a broken link rather than
a compass, because the compass is now the direction's glyph.

**2026-12-07 — The finder's cards name their bars with glyphs.** The four
bars on each card were named Wind, Waves, Sky and Stars in small grey words.
Each now stands after the glyph that names it on the spot page's graphs and
on the map's dock (lines of wind, the waves, the cloud and sun, a star), with
its word kept for a screen reader and a hover, and the bars are wider for it.
The dock's chips keep their words beside their glyphs, because the dock is
where a rider learns what each colour of the map is, and its glyphs now come
from the same set.

**2026-12-07 — About the map draws the site's own glyphs.** Its rail drew the
particles' streaks for Wind & gusts, a rain cloud for Weather and a glyph of
its own for Waves, where the dock and the spot page draw lines of wind, the
cloud and sun and lucide's waves. It now draws those, at its rail's stroke,
so one thing has one glyph everywhere. The paragraph under Round your spot
began with a fragment ("About the headings you can hold"); it now says what
the loupe shows in sentences, and names Riding upwind in Settings as what
sets the no-go's width.

**2026-12-07 — Settings' notes and help lines are shorter.** The model's note
says what the model is and what follows it ("2 km · 2½ days, then ECMWF past
the end of its run."), not that the map, the wind and the stars are its,
which choosing it already means. The wave model's note under "Finest at each
hour" is "The next model takes over as each run ends." The wind strength's
line is "Drag the ringed handles to where the wind gets too light and too
strong for you. The stars under them show how each speed is rated." The wind
direction's line is only how to work it; the winds' own sentences under it
say which are harder. The weight's note and the riding upwind part are as
they were.

**2026-12-07 — How the stars work says it once.** The lead is "We rate every
daylight hour out of five stars.": the line under it already says whose stars
they are and links Settings, which the lead said again. One forecast, your
choice and How much wind suits you lose the words that pointed at the site
menu and at where the model's name is, and "That is context. It never changes
the stars." is "They never change the stars."

**2026-12-07 — The site menu's groups have no names over them.** The small
grey names over the menu's groups ("Forecast", "Your settings", "Help" and
"More from wingfoil.ie") are gone. The groups stay, in the same order, and
the space before each group, wider than the space between its rows, keeps
them apart. Each group is still a list named for a screen reader, so nothing
is lost to one. This reverses the part of the ruling of 2026-11-01 that named
the menu's groups in grey. The owner was asked and chose it today ("use your
recommendation and go for it").

**2026-12-07 — The menu's current row says nothing beside its name.** The
"You're here" at the end of the row for the page you are on is gone. The row
keeps its soft pill and its semibold, so the page is still marked by more
than colour, and a screen reader still hears it from `aria-current`. A
section in preview keeps its quiet "Preview" at the row's end, the page you
are on or not. This reverses the part of the ruling of 2026-11-01 that put
"You're here" on the current page's pill. The owner was asked and chose it
today ("use your recommendation and go for it").

**2026-12-07 — Settings has no Cancel.** The foot of Settings on a desktop
is "Reset to ours", when something differs from ours, and Save. Cancel beside
Save is gone, because the close button, Escape and the backdrop already shut
it keeping nothing, so Cancel was a fourth way to do the same thing. A
phone's Settings had none already: Save is in its head by the close button.
This reverses the part of the ruling of 2026-10-26 that named Cancel among
the ways to keep nothing. The owner was asked and chose it today ("use your
recommendation and go for it").

**2026-12-07 — A pressed chip is quieter.** On a desktop the spot page's
graphs have a row of switches over each graph, and five or six of them were
on at once, each filled in ink: they were the loudest thing on the page. A
chip that is on is now filled in a soft grey, the hairline's grey, with no
edge and its words in ink and semibold. A chip that is off has no fill, a
hairline round it and its words in the second ink at medium weight, and it
takes the control's grey under the pointer. So on is told from off by the
fill against the outline and by the weight, and not by colour alone; a chip
that is on stays as it is under the pointer, so a hover is never taken for
on. The words read at 14.6:1 on the fill in white and 12.9:1 in dark, and
off at 11.3:1 and 11.9:1. Pressing a chip moves its width by less than a
pixel. This is every chip of the kit's default kind: the spot page's row
switches, the finder's fewest stars, and the marketplace's and the
community's chips where those sections are switched on. The map's layer
chips (`lit`), the segmented control and a pressed button are as they were.
The owner was asked and chose it today ("use your recommendation and go for
it").

**2026-12-09 — The map's foot is one slim row.** The owner, of the finder's
map: the dock was a tall slab, four chips stretched across it over a strip of
hours with the hour in words above that, and it hid too much of the map; the
chart's foot was a different box again. The foot is now one row a control's
height (44 px), and each of its parts is its own pill that the map shows
through a little (`--map-float`, with a blur behind it).

- **The strip of hours** (`src/TimeStrip.tsx`) is one line, on the finder and
  the chart alike. An hour is 18 to 26 px wide, so about sixteen hours stand
  across a phone and two days or so across a desk's screen: this reverses the
  eight hours of 2026-11-14, so that the day and the night either side of the
  hour are in sight. The day is lit in the sky's pale blue and the night is
  dark behind the hours (`--strip-day`, `--strip-night`), over the middle of
  Ireland, since the map is an area's and not one spot's; the colours are the
  sky's so that they are never taken for a field's. The hour in words is on
  the playhead itself, not on a line of its own above. The night's hatching
  and the days' lines on the chart's bar are gone: the dark and the day's
  name say both.
- **The chips** (`src/MapDock.tsx`) are their glyphs, and the one that is on
  has its word beside it. On a dock under 520 px (a phone) they fold into one
  round button, the glyph of the field that is on, so the hours keep the
  row; pressed, it opens the four chips along the row in the hours' place,
  and choosing one closes them.
- **The legend** has the row's right end where the hours keep 260 px beside
  it. Where it has not, it stands over the row for about three seconds after
  a field is chosen, and while the chips are open or pointed at. A phone had
  no legend at all before.
- **The chart's model** is small underlined letters beside the "i", with no
  pill: the underline says they can be pressed.

The owner saw it as a mock-up and chose it ("let's build this").

**2026-12-09 — Floating controls on a whole-screen map, the wind on the strip
of hours, and a forecast table on the chart.** The owner looked at the slim
foot on the live site the same day and asked for more. This entry changes
parts of the one above.

- **No top bar over a whole-screen map.** On the finder's map, where it has
  the screen (a phone, a tablet), and on the full chart, the wordmark stands
  on its own pill at the top left with the search beside it, and the List (or
  the chart's Layers) and the site menu at the top right. The Chart button is
  out of the bar: the chart is reached from the menu. Beside the list on a
  desk's screen the bar stays, and so it does on pages that scroll.
- **The fields are one round button, at every width.** It stands over the
  row's right end, under the locate button, and opens the four fields one
  above the other. The owner did not want them left of the hours at any
  width, so the fold under 520 px is now the only form, and the hours have
  the whole row. The finder opens on Wind.
- **The legend is upright and not in the row.** The owner: the foot is the
  time's. Each ramp stands upright, its least at the foot, its unit over it
  and its figures beside it (`src/MapScales.tsx`). On the finder it stands
  over the row's left end for about three seconds as the map opens and after
  a field is chosen, then goes, at every width. On the chart it stays, at the
  left over the model's name.
- **The strip's day is the wind.** The owner: the lit day read as a wind
  forecast, and was only the daylight. The day's hours are now coloured with
  the wind on the map's own scale, and the dark is the night
  (`src/stripWind.ts`). With a spot's peek open it is that spot's wind. With
  none, it is the middle wind of the spots the map shows. It was proposed
  that the spot be named on the strip; the owner ruled that out, since a
  rider reads it as the area's wind. The chart's strip is coloured the same
  way while no place is chosen there.
- **The chart's bar is the chosen place's forecast.** With a spot or a point
  chosen, a table stands under the hours and slides with them
  (`src/StripTable.tsx`): a column for every third hour, and rows for the
  stars, the wind's bearing, the wind and the gust on the wind's colours, the
  sea, the sky, the air, and the tide's curve with its high and low waters.
  Each row is named by a glyph at the strip's left end. A point off a spot
  has the wind's rows alone. The place's name is a small tag over the bar's
  left end, as wide as its words, and not a bar of its own. With a table the
  bar runs to the screen's edges and its foot, round at its top alone, so
  that no room round it is wasted. Over a table the
  hours' line is slim (30 px) and plain, with no day and night: the table
  scrolls with it and says the rest. The playhead is the hours' height, and a
  soft band an hour wide stands behind the figures at the time. This reverses "the chart is the
  chart alone" of 2026-11-28 for a chosen place: it was put to the owner that
  the table show only when a place is chosen, and that was agreed. The card
  beside a chosen spot's ring is gone, and the phone's peek on the chart with
  it. The owner also raised letting the rider choose the rows; that is not
  built.
- **The chosen spot's ring** is much the largest on the chart. A glow round
  it was tried and the owner did not like it: bigger is enough.
- **A phone's chart opens on Ireland alone,** the whole coast in view, with
  no Atlantic to its west: there is no width for it.
- **The depth contours have a soft shadow** a little to their south
  (`--map-shade`), so the sea bed reads as steps down.

**2026-12-12 — The spot page's figures scroll in from the edge.** The owner,
from a phone: the figures on the Wind and Waves graphs flickered in and out
as the hours were scrolled. A figure that the window's edge would cut was not
drawn (2026-11-09 above), so each one popped into being once it was whole.
Every figure is now drawn wherever its hour is, and the scroller cuts it at
the edge as it cuts the bars and the lines, under the same fade. On a phone
the figures pass under the column of row names until it folds away. The
tide's times scroll with their turn of the tide too, and are no longer held
inside the window. What says the hour (the Now tag, the cursor's tag, the
day names) still stays in sight.

**2026-12-12 — The spot page has no hour's card.** The owner, from a phone:
the card that stood beside the playhead sat half off the left of the screen,
and it was never asked for. It is gone at every width, with what only it
used: a tap on a row on a phone, the up and down arrow keys that moved it
through the rows, and the fading of the other swells while the pointer was
over one. This replaces the card of 2026-11-15 and the label of 2026-11-08.
The tag over the playhead still says the hour, its stars and its wind, and
the hour's cards at the top of the page still follow the hour, as the key's
figures do.

**2026-12-12 — A phone's peek opens beside its pill, and is smaller.** The
owner, from a phone: the peek at a spot sat at the bottom left, far from the
pill that opened it. It now stands beside the pill that was tapped, to its
right where there is room, else to its left, below it or above it, always
wholly on the screen, under the controls along the top and over the dock,
and never over the pill. It keeps beside the pill as the map is moved, and
stands aside while the pill is off the screen. It grows out of the pill's
side over the fast duration, and appears at once where less motion is
asked for. It is much smaller: the name as the link to the spot's page,
the wind and its gust with the wind's stars, the wave's face with the wave
stars, and the sky with the air and the tide's next turn ("High 13:10") on
one line, in a smaller type. The county, the close button and the swell's
line under the face are gone. A tap away from the spots closes it, as
Escape does. Where an hour has no stars, nothing is said: no "No stars"
and no "Dark". A line with nothing to show is left out rather than saying
what is missing. This replaces the peek of 2026-12-07.

**2026-12-27 — A glyph says its word when it is asked.** Every glyph that
names a row, a card or a bar (`shared/web/GlyphName.tsx`) shows its word on a
small ink tag under a pointer, and for two seconds after a tap. A browser's own
title never came on a phone, where the glyphs were the only names there were.
Nothing is written beside a glyph at rest: the ruling of 2026-12-07 stands.

**2026-12-27 — Stars are drawn one way.** The spot page's cards and its Next
good time drew the stars as pips while everything else drew stars. The pips are
gone: a rating is `StarGlyphs` wherever it stands, one place excepted, the
rings and pills of the map, which are too small for five of anything.

**2026-12-27 — A warning that takes the stars away stands over the forecast.**
A red wind warning sat under both graphs, so a rider met five blank hours and
no reason. What takes stars away now comes first on a spot's page; the other
warnings and notices stay under the graphs, as before.

**2026-12-27 — A page with no forecast says so.** A forecast that did not
arrive read as a week with no wind. The spot page gives the reason and a Try
again in place of the report. A chart's model that is out of date says so at
the top of the screen, with the way to another.

**2026-12-27 — On the whole country, the lights come first.** The chart's rings
keep further apart, a live reading gives way to a ring it would touch, and the
currents step back, so with every layer on the spots are still what is read.

**2026-12-27 — The heart with nothing saved offers spots.** The four nearest
the rider, or the map's middle, stand in the list as cards, each with its heart to press,
under one line that says what the heart does. It used to be that line alone.

**2026-12-27 — One control for a choice of one.** The finder's filter mixed
pills with a segmented bar for the same kind of question. All three are
segmented bars; pills are for choices that add up (a thread's tags).

**2026-12-27 — A wrong field has a warm edge, not a warm ground.** Four things
missing from a form were four red slabs. The edge and the words are enough.

**2026-12-27 — No page is the end of the road.** A sold listing, a short list
of saved gear and the way in to selling each end in what else is for sale
(`MoreGear`); a member who follows no channel is shown the busiest four, each
a press away.

**2026-12-27 — The list of every spot has a way down it.** It opens with the
counties as buttons that jump to their cards, and with the rider's own places
first where they have kept any. A point on the open water names its nearest
spot on a button, with the distance.

**2026-12-27 — Settings has ways down it.** It is still one dialog and one
page. Under 1000px, where its parts are one long column, a row of buttons
stays over them and jumps to each picture. Two columns need none.

**2026-12-27 — What a thing is about is shown, not only named.** A review the
rider gave has the item's photo beside it. A listing with no photo has a band
that says so, not a picture's worth of grey. An empty channel offers its own
tags as ways to begin, and each opens the new thread with that tag chosen. A
member with gear for sale has a button to it on their community profile. A
notification not yet read is a filled row as well as a dot.

**2026-12-27 — A tapped point's name has a box.** Its position and its wind
lay as bare words over the lights. They stand on the ground, as every box over
the map does.

**2026-12-27 — A measured wind is edged in gold, not filled with it.** The Live
wind tags were solid gold and louder than the spots' own lights. The ground is
now the page's and the gold is the edge: still the one mark of a measured wind,
and second to the stars. From afar the currents' arrows are fewer and fainter.

**2026-12-27 — Rain falls from cloud.** On the Weather field a wet cell greys
toward a full cover before its blue is laid on. Blue over the sun's yellow was
olive.

**2026-12-27 — A scale is in the rider's unit.** The wind's legend said knots
whatever Settings had. Its colours are the same; its marks are the rider's.

**2026-12-27 — The strip of hours says where it ends.** Past the forecast's
first and last hours the strip is bare, with "Forecast starts" and "Forecast
ends" beside the edge. A chosen place's row glyphs stand beside its first hour.

**2026-12-27 — A graph with every row on has lines between its rows.** One
hairline over the models, the sky, the rain and each swell. A row
of figures names its unit once, so Force writes 4 there, not F4. A week with no
wave stars says so in the row.

**2026-12-27 — Settings frames each picture.** Still one page with nothing to
click through, as ruled: each picture and what it sets has a frame, and the
wind direction web is over its words at a size its own words can be read at.

**2026-12-27 — The map names the nearest spot.** After "Use my location", where
no list stands beside the map, a tag names the nearest spot and its distance.
A forecast that is out of date offers the next model on a button.

**2026-12-27 — A profile shows where someone talks.** Under the threads a member
started stand the latest five they replied in.

**2026-12-28 — The spot page has a graph and a table, and no view of one day.**
The owner: "it just adds extra complexity and it doesn't really give us
anything extra". A day drawn large was a second design of the same hours, with
its own rows, names and filters. The switch in the Wind heading says Table and
Graph.

- **The card for the hour stays** over both, from the design of 2026-12-27: the
  wind large, the way it meets the shore in a sentence, and the waves, the tide
  and the weather under it.
- **The table holds three days,** from the day pressed, one under the other.
  Each day's head repeats the columns' glyphs, so a reader far down still knows
  what a figure is, and a glyph pressed says its word.
- **One card a day, in both views,** in the strip pinned under the site's bar.
  Its wind is a bar for each part of the day, in the wind's colours. The day
  read is a step lighter, not solid ink, and one outline is round the days the
  graph shows or the table holds.

**2026-12-30 — The community is laid out as the spot page is.** The owner: "we
need to make sure that this new dark UI is consistent across all of those
screens". Its pages run the width of the window on the top bar's own edges, and
the channels stand under the wordmark; what is read or filled in still stops
at its measure. A thread's way back is the spot page's arrow before the title,
and its channel is the first word of the grey line. What is new on Latest is a
plain figure, as a channel's counts are, not a pill.

**2026-12-30 — Members go by a nickname.** The owner: "why can't it all be more
or less anonymous?" Nobody is asked for a real name. A new member starts under
the username they chose, or under a made-up one such as "Rider 4821", and their
circle is an initial. The name and the photo that come with a Google or an
Apple sign-in are never shown, or read.

**2026-12-30 — The finder's map has a time picker for its one day.** The owner,
of the coloured pill of hours over the map: "it's not the full width and it's
not optimally using the space". Then: "we don't really need a forecast here as
well because we've got it on the left-hand side … All we really need here is a
time picker". It replaces the finder's strip of hours of 2026-11-14 and the
wind along it; the full chart keeps its strip (`src/TimeStrip.tsx`).

- **One day, first light to last** (`src/DayScrub.tsx`), the day the list
  shows. A thumb with the hour on it is dragged along a plain track; the hours
  gone are fainter, and now is the red line. It follows the finger and comes to
  rest on an hour the forecast has. The first hour and the last are always
  named at its two ends: "I don't like the way this doesn't tell you the time
  at the start and the end".
- **A solid bar the width of the map, on its bottom edge,** in the page's own
  ground. Not a shade fading up over the map: the map's colours are the wind,
  and a shade over them changes what they say.
- **No forecast in it.** The wind by the hour is on the cards.
- **The legend stays, beside the list,** over the fields' button at the right.
  On a phone's map it is still there for a moment and goes.
- **On a phone's map the day and its steps are over the hours,** the list's head
  being off the screen.

**2026-12-30 — A shared session is its rider's circle at the spot.** The owner:
"it should be like an avatar and you can click on it and it'll show you what
they did", and it "needs to use the same components" as the events. A rider can
put a session on the map for 24 hours. Their face, a photo or a picture, is one of
the things at the nearest spot: tucked behind its pill, and a row of the list it
opens to. Pressed, a page of its own has the route, drawn in its speeds, and says
how long they were on the water, how far they went and how fast. No route is on
the map.

- **The start and the finish are always cut off.** The least is 200 m, and the
  rider can choose more. They see exactly the line everyone will see before
  they share it.
- **Each session is shared by choice.** Opening a file sends nothing. (Since the
  ruling on dashboards below, a session is also kept, for its rider alone.)
- **It carries the day and never the hour,** so nobody can tell when a rider is
  away from home.

**2026-12-30 — An event is its picture, or its brand's name, at the spot.** The
owner asked for events on the map for the day being viewed, as a circle with an
uploaded picture or a brand name, with a far more subdued pulse than a first
try had. An event stands on its own day, and at the hours it is on its ring is
pink and glows slowly. What was lost or found in the last 14 days stands on the
map the same way.

- **Only on the Spot Finder's map.** The owner: "we don't want these to appear on
  the chart. The chart is for, just the data." The same goes for shared sessions
  and for lost and found: nothing riders put on the map is on the full chart,
  and a link to one opens its own page.
- **One round button on that map** (the calendar) shows or hides events, shared
  sessions and lost and found, and adds one.
- **Nobody is named.** The page says the brand or club and how many are going,
  never who.
- **A small row on the map, and a page of its own.** The owner: "We don't want
  these big cards on the screen", "if you click on it, it should bring you to a
  new page". The row that comes out of the spot is all the map says of an event,
  a shared session or something lost or found. Pressed, its page opens, and the
  way back is the same place on the map. A link shared to one is that page.
- **Two lines a row, and no third.** "There's only supposed to be two lines",
  "just put the time it starts. If you want more information you can click on
  it". An event's row is its name and its start, beside a round avatar: its
  picture, else its brand's name or its kind's mark on one of the avatars' four
  colours. The rows of a list are all one width, the longest one's ("I would
  prefer that they line up"). The
  forecast's row is its wind and its spot, with no time on it. A name too long for the row fades at its end, on a phone as well.
- **Its photos are on its page.** Whoever is going, and its organiser, can add
  ten each, at the end of the squares. One pressed opens large, to swipe
  through. Whoever added a photo, or the organiser, can remove it. Once the day
  has passed the button says "I was there".

**2026-12-30 — A rider has a dashboard, trophies and a place on the
leaderboards.** The owner: "each user should have like a dashboard", with
"trophies for like the fastest rider and the longest distance total and then the
longest distance in a single session", and "if we make that really look awesome".
A session is now kept until its rider deletes it. /dashboard has their own,
/riders/<nickname> what another has published, and /leaderboards who leads.

- **Private until published.** A session is saved for its rider alone. Publishing
  it (the profile and the leaderboards, for members) and showing it on the map
  (for everyone, for 24 hours) are two choices, and either can be undone.
- **On the water, or it does not count.** Nobody else sees a session until its
  route has been checked against the map's water. It cannot tell a foil from a
  boat; members can report a session, and the site's team can delete it.
- **Gold, silver and bronze are for places alone,** and the place is always
  written: on the cup, on the podium, beside the name.
- **The podium rises once,** when a board is opened, and not for a reader who
  asks for less motion.
- **The figures come first, and large.** The bars by month and the routes are
  what is under them.

**2026-12-30 — The Spot finder's map is the whole Atlantic.** The owner: "I just
don't like that there's just a wee small square box cut around Ireland and you
can't see further out into the Atlantic". The finder's map draws ECMWF, from
the American coast to the Baltic, and pans and zooms out over all of it with no
edge to the colour. It opens on the spots, as before. A spot's own wind and
stars stay the rider's model's (HARMONIE, then ECMWF), so the colour and a pill
over it can differ: the legend says "ECMWF" over its ramp, the one source a
legend names, and About the map says to go by the spot's number. This replaces
the rulings that the finder's map draws the rider's model.

**2026-12-30 — A recorded ride is an activity.** The owner: "let's call it
activity". Every page, message and button says activity, never session or run.
The code, the address of the API and the tables keep the name session. A
session is still what the forecast finds, and what riders plan together.

**2026-12-30 — The finder steps through ten days.** The owner: "Why does Spot
Finder only go 5 days ahead? We have all this other data." It was six days by a
number of ours, not by the data; ten is as far as the waves come with their
swell. After the sixth day the forecast steps six hours at a time and is a
rougher guide, so the line under the day says "less certain", with the date, as
the weekdays come round again. A run of good hours ends with the light, never
at the forecast's next step in the night.

**2026-12-30 — Words fade at the end and run across, and there are no status
dots.** The owner, of sentences "chopped off with 3 dots": "text kind of fades
out, and then if you hover over it, it scrolls across. That's a good pattern."
And: "I also don't want any status dots anywhere." The rules are "Words that do
not fit" and "No status dots" above.

- **On a touch screen, and for a reader who asks for less motion, the words
  wrap.** There is no hover to reveal them with, and a line that moves by
  itself is a distraction, so nothing is hidden in the first place.
- **The line waits a moment, then moves at a pace it can be read at,** and goes
  back when the pointer leaves.
- **Gone with the dots:** the one on an unread thread and an unread
  notification (it says "New"), the one on the Spot finder's filter (the button
  is filled), the tour's row of them (it says "Step 2 of 5" already), and the
  one before a card's measured wind (it says "Now").

**2026-12-30 — No explanations, and the spot page's days are plain cards.** The
owner, of three lines under a picture: "We don't need all this text." The rule
is "Nothing is explained that shows for itself" above, and the community, the
marketplace and lost and found lost theirs. Of the days on the spot page: "This
border around these days looks" bad, and "what are these knobs coming up?" The
outline round the days that the graph shows is gone (2026-11-09), and so are
the bars of wind along each card's foot, whose tops were all that showed. A
phone's card gives the wind's range in their place. The day being read is
filled a step lighter, and so is a chosen trophy on the leaderboards.

**2026-12-30 — Force 5 has its own lettering.** The owner: "the pink five", and
"the rest of the font should be the same font that we have our wingfoil logo
in". So the name is the wordmark's sister (`Force5`), in the list of models too,
where a name was only ever in Inter. The wind is in the 5 alone, whose top is
drawn out like a flag. An F made of a weather chart's feathers was tried and
dropped: its third arm read as a mistake. Over the webcam it is the F and the 5
and nothing more ("that's all you need"): the hour is already on the page. It
stands alone: a circle
round the F and the 5 was tried beside a heading, filled and then as a fine
ring, and dropped.

**2026-12-31 — Force 5 is ours and says so, and each forecast has a mark.** The
owner, of Force 5 in the wind and wave pickers: "it's not a wave or wind like
forecast data", then "we can keep harmony, but also keep force 5 on the left".
So Force 5 is first in the pickers with a line that says it is our version and
what it is built from, HARMONIE is beside it on its own, and the wave faces,
which Force 5 works out, credit it. Asked for "little glyphs or symbols that
represent these other forecasts": the weather services' logos are not ours to
use, so each forecast has the grid it is worked out on, small squares,
triangles, an octahedron or a cube, in its line's colour (`ModelGlyph`).

**2026-12-30 — What each model says is held over its graph, and the hour's card
keeps its height.** The owner, of moving along the graph: "It is jumping
because there's no stars and then if you pick one with a star then it jumps."
And of the models: "I can't even read what it says", with a way asked for "to
tell what each of the models says for the wind and then if you scroll down it
shows you what it says for the waves". So the head of each graph, which already
held the days at the top of the screen, has a row over them (`ModelBar`): the
hour read out and a cell for each model with its figure, its gust or its
period, and its direction. The Wind graph's hands over to the Waves graph's as
the page is scrolled. This brings back a readout over the graphs (gone since
2026-11-08), but says the models and not the hour again, and covers nothing.

- **A cell keeps its place.** A model that does not reach the hour has a dash.
- **The model that the page's figures are from is filled a step lighter.** Force
  5's cell goes on past HARMONIE's run, as its headline does.
- **A phone has the hour and the unit at the end of the days' row,** so the
  models have the whole width.
- **The card holds the room of its longest hour:** the wave stars' place is kept
  at night, and a line that wraps keeps the lines that the week's longest needs.

**2026-12-31 — Who is signed in shows on every page, and a map carries less.**
The owner: "whenever you're logged in, there should be something on the screen
to show that you're logged in on every screen", and of the map: "get rid of"
the wordmark, and "the search icon keeps jumping around". So:

- **The rider's face stands beside the menu button on every page,** over a map
  too, and at the top of the menu. It goes to their account. It is kept on the
  device, so it is drawn with the page. Signed out, a plain figure at the same
  place opens the sign-in. The chart alone has it only in the menu.
- **The search is beside the menu everywhere:** in the top bar on a computer
  and on a phone, and over a map. List and Map, the search and the menu stand
  at the same places on the map and on the list.
- **No wordmark over a map.** The menu's head has it, and it goes home. This
  replaces the wordmark's own pill there.
- **What floats over a map shows more of it through** (`--map-float`). On a
  phone's finder map the buttons at the top and the side are the time line's
  own glass (`--map-glass`): one look for all that floats there.
- **A phone's round buttons at the map's side go while a spot's card is open:**
  pushed up by the card, they covered the menu.
- **The menu's order** is the Spot finder and the chart; what riders share;
  help, Use with AI last of it; then Your account, Your activities and
  Settings. This replaces the order of 2026-10-29. "Forecasts can be wrong" is
  gone from its foot.
- **The community, switched off, stays in the menu as "Coming soon",** greyed
  and no link. The account is then a page of its own, `/account`: the nickname,
  the sign-in's own settings, signing out and deleting it.
- **A sign-in comes back to where it was opened,** from the comments to the
  comments.
- **"No advertising" is not a house rule.**

**2026-12-31 — A phone's time bar is one slim line that opens while it is
used.** The owner, of the bar with the day over the hours: "far too much on the
screen", "I just wanted this to be very small and minimal", and that things on
the map "could be more transparent". So at rest the map's foot is a line 36px
tall, the map seen through it: the hour on its thumb between the arrows that
step the day. While it is used the hours' figures rise over it and a small pill
says the day, and both fold away a moment after.

- **The hour never folds away.** On another day than today it has the weekday
  with it, and from a week on the date too.
- **What is pressed is still 44px tall.** It reaches past the line, over the map.
- **With a spot's card open the day comes alone,** the card having the hours.

**2026-12-31 — The finder's map is the same beside the list as on a phone.**
The owner, of the see-through buttons and time line on the map alone: "let's
just keep it this transparent thing on this view and the view with the sidebar
on the left". So beside the list the map runs to its own foot, with the slim
time line over it in place of the solid bar, the events, locate and field
buttons round and see-through at its lower right, and the legend at its lower
left. The zoom, a computer's alone, is a pill of the same glass. This replaces
the bar "as opaque as the page" and the figures always in sight under it.

**2026-12-31 — The full chart is the weather, and nothing else.** The owner: the
chart "looks crap right now", and it "is for people who want to see long horizon
forecasts, they want to see the whole map" and "switch between the different
layers". So:

- **No spots on it.** No rings, no county labels, no search and nothing chosen.
  Spots are the Spot finder's. An old link to a spot on the chart
  (`/?spot=keel`) opens the spot's own page, at its hour.
- **Two buttons, Layers and the menu.** The wordmark, the search, the model's
  name, the legend and the credits' "i" are gone from over the map. The key, the
  model and where the data comes from are in Layers.
- **A day and time picker at the foot** (`src/ChartTime.tsx`), over every hour to the forecast's
  last day. Left and Right step the hour, and with Shift the day.
- **A tapped point still says its wind,** beside its mark. A second tap lets it
  go.
- **The panel is called Layers.** "On the map" said nothing.

This replaces the search and the three buttons of 2026-11-28, the rings of
2026-11-14, the scrub bar and its strip of hours (2026-11-01, 2026-12-09,
2026-12-27), the county labels of 2026-12-27, the loupe on the map and the
model's name over it (2026-12-07).

**2027-01-01 — The chart's time is a line of days across the whole screen.**
The owner: "it shouldn't be one day here, it should be probably like a week. And
then if you keep scrolling over it lets you scroll up to like 15 days". Then, of
a bar in the middle of a wide screen: "why not just extend this to [...] the full
width of the screen so that you've got more days there". So the line at the
chart's foot is days, not hours (`src/WeekScrub.tsx`), edge to edge, each under
its name and date, and what does not fit is a swipe, a wheel or a drag further
on. The Spot finder's line stays one day, as the finder is.

- **The screen's width says how many days.** A laptop has near a fortnight, and a
  wide screen all of them. A day is never much narrower than the thumb.
- **On a phone the time stays in the middle and the days slide under it.** The
  owner: "the middle always stays there and then it slides across. So that way we
  get access to lots more of the left and right". Three days' width is in sight,
  since of seven "the phone screen can't really accommodate this very well", and
  there are no arrows.
- **With more width the thumb moves,** and scrolling only looks ahead: the thumb
  or a press changes the map.
- **A press on a day's name keeps the hour.** One on the line goes to the hour
  there.
- **The thumb held at an end pulls the days along,** so one drag reaches the last.
- **Nothing folds.** The days' names are the scale, so they are always there, and
  no pill says the day over them.

**2026-12-31 — The hour's card starts with the wind, and ends with the next good
time.** The owner: "why [...] would it show the next good time before it's
even showing me now conditions? And you don't need the word now." So the card
reads down in one order: the wind and its stars, then the waves (or the water),
the tide and the weather, then the next good time.

- **The one line across the card is over the next good time,** between the hour
  that the card reads and what is ahead. None stands between the wind and the rest.
- **The day and the hour stand over the wind,** at now too: "Today at 16:00",
  "Mon 4 at 11:00". The owner, once "Now" was gone: "it probably is needed",
  but "it shouldn't say now it should say like today at 4 PM".
- **Water with no waves says its temperature once.**

**2026-12-31 — A rider without a photo has a picture of the sea for a face.**
Most riders keep the name they are given, "Rider 4821", so every circle was an R.
A first try, line icons on coloured discs, was turned down: the owner wanted
"something more artistic", "like of a artistic sunset or artistic storm cloud".

- **Fifty scenes in three styles** (`ui/avatars`): oil paintings, travel posters
  and woodblock prints, "a mixture of all of them". Each fills its circle. No
  icon in the middle of a disc.
- **The account picks it,** so a rider has the same one everywhere, on every
  device, and keeps it when they change their name.
- **A photo still wins.** The picture is there where there is no photo, or where
  it does not load.
- **Each is told from the next at comment size,** by its main colour and its
  largest shape.

**2026-12-31 — The table chooses the hour, and a warning's card is the warning's
alone.** The owner: "you should be able to pick [...] in the table which one you
want to look at and then it should change the information up at the top".

- **A row pressed is the page's hour,** its ground a step lighter, as its day is
  in the strip. The card, the picture and the graph go to it; the table stays
  where it is. The hour now is marked until another is chosen.
- **One card at a time over the table.** The next closes the last at once, a
  scroll closes it, and a mouse has to rest on the stars or the mark for one to
  open.
- **A warning's mark names the warning,** and says nothing of the stars. The stars
  have a card of their own where something took one off, and it says only what
  did. "3 of 5 stars, 5 possible" is for a screen reader alone.

**2026-12-31 — A spot with a webcam has a small camera on its picture.** The
owner asked for "a little symbol" on the Spot finder for a spot with the
simulated webcam, "just at the bottom right of the satellite image". It is the
menu's camera with a wave in it (`webcamWater`), white on a dark round, in the
corner that the rose's ring leaves free, and it is on the phone map's card too.
It is a mark and no button: a press there opens the spot's page, as anywhere on
the card.

**2027-01-01 — A phone is offered the site as an app, once.** The owner: "if
somebody is visiting on mobile, we could probably have something that points them
in a direction to install the website as an app".

- **A line in a card, never a dialog that stands in the way:** under the map's
  buttons, at the top of the list, and under the bar on a spot's page. Not on a
  rider's first page, and not again once it is closed or followed.
- **The menu keeps it.** Install app is a row there until the site is installed.
- **Android's browser asks; an iPhone is shown how.** No site can open an
  iPhone's Add to Home Screen, so its button says See how, and the sheet is what
  to tap in that browser: numbered steps of a few words, the button's sign in the
  line and its name in bold. No line under a step, and none at the foot.
- **The installed site opens on the forecast,** never on the landing page.

**2026-12-31 — An empty page has the wordmark's wave, and its pink dot.** The
owner, of the dot over the wave: "this pink dot could be part of the brand [...]
if there's no comments or if there's no activity [...] we could reuse this to
show kind of nice pictures", and of the sea greens over black and white: "I
really like that green colour".

- **One crest, with spray blown back off it,** and the dot over it as a sun
  (ui/SeaScene.tsx). It replaces the headland and the half-set sun.
- **The water in front of the wave is lower than behind it.** The owner: "on the
  right hand side of the wave, we would expect that it would be lower".
- **Force 5's lettering has the wave** (ui/Force5.tsx), with its crest in the 5,
  and the 5 stands close to the e. The F and 5 over a picture has none.
- **The wave is for the brand and the empty places.** The owner turned it down
  beside the wind on a spot's page, at the end of the landing page, and over
  comments with none: "there's enough visual stuff going on in this screen".
  Those say "No comments yet" and no more.

**2027-01-02 — The tour leads through the site.** Three cards did not "have
enough content": "I think leading through the user configuring their preferences
for the star ratings and the wind conditions", then "the spot page", "the table
and the graph view", "the social tab", "the chart" and its layers.

- **Seven cards, and Next takes the rider to each:** their wind, their wind
  directions, a spot, table or graph, Social, the chart, and its layers.
- **Each is on the thing it is about,** which works while the card is there. The
  owner, of a card that rang a spot instead of the setting: it "wasn't even
  explaining how to personalize" the stars.
- **Plain instructions.** Not "The stars are yours to set", but "Personalise
  your stars here". Never what is obvious on the screen, such as how to zoom.
- **Offered once, on a first visit,** by a card in the middle of the map: Take
  the tour, or Not now. It is in the menu after that, on a phone too.
- **The card stands out.** The owner found it "a little bit hard to see because
  it's the same colour as the background". Its edge runs from pink to violet,
  a light runs round it once as each step comes, and in dark it is a step
  lighter than the page.
- **Nothing is dimmed or blocked.** What a card is about has a ring in the
  focus colour, and a rider who goes ahead is met where they are.
- **Installing the site waits** for the next visit (shared/web/firstVisit.ts).

This replaces the tour's staying off a phone's menu (2026-11-08, 2026-11-10).

**2026-12-31 — Friends, and no timeline.** The owner: "you should be able to
also add friends", and "I don't really want to have to build timelines". So what
friends do shows where it already was, before everyone else's: their activities
on a spot's Social tab, their names on an event, and first in a comment's @ list.

- **A list of friends is faces and names.** The owner: "you can click in to see
  more information". Nothing else is on the row.
- **Another rider's page has their activities first,** then what they are going
  to, then their trophies and totals. The owner could not find them at the foot.
  On a phone they are one row to swipe. The dashboard keeps its own order.
  How many there are, and their hours, are not counted under the name: "you'd
  be able to go and look at some stats", which are further down.
- **The pink ring is for whoever is online now,** clear of their picture, on
  activities, comments, the leaderboards, the list of friends and their page,
  which says "Online now" too. The owner: "instead of putting the pink for people
  who are friends, we should put the pink for people who are live". It is the
  chart's magenta. The podium keeps its medals' rings. Friends say "Friend" in
  words.
- **Adding asks nobody,** since it shows nothing a member could not see already.
  Who is going to an event is shown only between two who have added each other.
  Who is online is shown to anybody signed in, as the owner chose, and a rider
  can hide it.
- **Riders are found by nickname, by a whole email address or by a link** they
  send. Somebody who has done nothing on the site is not said to be on it but to
  whoever has their email or their link.

**2027-01-01 — A leaderboard is always ten places.** The owner asked to be rid
of the line that stood for an empty board, and whether only the first was shown.
So a board says "Top 10" over its places, and draws those nobody has yet empty,
with no words about them. Publishing an activity and the reader's own activities
are buttons at the top. The page opens on all time: on 1 January both the month
and the year are empty.

**2027-01-01 — An event's name is over its picture, after an arrow back.** The
owner, of the Map button in the bar: "I didn't come from the map, I came from
the spot page", and "back obviously brings you back to where you were
previously". The page is its name, its picture, then its details.

- **The arrow goes back to the page before,** the spot or the map, as it was
  (shared/web/BackButton.tsx). On a shared link, with nothing behind it, it goes
  to the event's spot.
- **Its picture is a square, with its details beside it,** then the spot from
  above with the forecast beside it. The owner, of the picture across the page:
  "it's all stretched out", and of the page's right: "why is there such a big
  gap". The two columns fill the window: the pictures stop growing and the
  rest is the details' and the forecast's. On a phone it is one column, in the
  same order.
- **With no picture the spot from above stands in its place,** and the forecast
  runs across the page under it. A past event with a picture has neither.
- **The picture pressed opens whole,** for a flyer that the square cuts.
- **Its forecast is the Spot finder's own graph,** the wind and the gusts with
  their figures (shared/web/WindGraph.tsx), and the tide under it as a blue
  wave on the same hours, with the time and height of high and low water. A
  band down both is when the event is on. The owner, of plain bars: "this is
  hard to read, it doesn't even have any numbers", and of the tide: "that's
  very important". What the graph says is not said again under it.
- **A shared activity has the same arrow,** in place of its Back to the map.
- **The bar has no way back in it.** It is the same bar as on every other page.

**2027-01-01 — Each layer is chosen by a small map of itself.** The owner, of
the four strips of colour in the chart's Layers: "why don't these layers
actually show like a little sample of what it would look like", "a little small
version of the map". So Wind, Waves and Weather are the chart over Ireland and
the sea to its west, and Tide is close in on Malahide estuary, where its sand,
shallows and channel show. They are pictures of the chart itself, light and
dark, taken by `scripts/layer-pictures.mjs`: run it again when a field's colours
change. This replaces the bands of colour of 2026-12-27.

**2027-01-01 — Settings is a page, and nothing is saved by hand.** The owner:
"maybe we need a different settings page. And in there you can configure like
your preferences but also your notification settings". It is `/settings`, each
setting at an address of its own, drawn over the map as the other pages are.
This replaces the dialog of 2026-12-07 and its Save. Its list is now the
account's (2027-01-01, one list down the left).

- **What you ride and read, then what is on your account:** the wind, the
  forecast, units and how the site looks, then notifications and who can find
  you. The two switches at the foot of Friends moved here.
- **A change is kept as it is made.** There is no Save, no Cancel and no draft.
  Reset to ours shows once anything differs.
- **On a phone the list is a page and a setting is the next one,** so the
  phone's own way back is the way back. On a wide screen the two are side by side.

**2027-01-01 — Notifications are a bell and a list.** The owner: "if there's an
event at one of your favourite spots, you get a notification as well as if you
get a reply on a comment".

- **The bell is beside your face,** for whoever is signed in, with how many are
  new. On a wide screen it opens the newest few; on a phone it goes to their page.
- **The page is the list alone.** The owner, of switches at its foot: "I think
  this looks very messy down here". A gear goes to them in Settings.
- **A phone or a computer is told with the site shut, if its rider turns that
  on,** of a reply, a mention or an event. An event waits for the morning.
  Comments at a favourite spot are one row under the bell, and never sent.
- **An event's row does not say who added it.**
- **Reply under a comment** puts that rider's name in the box.
- **Favourites are on the account,** so they are the same on every device.

**2027-01-01 — One list down the left, for the account and for Help.** The
owner, of About the map's rail: "it's actually quite nice and easy to follow",
and of the menu: "ways that we can reduce the amount of stuff". So what is a
rider's own, and what explains the site, are each one page with its list.

- **Your account** holds General, Activities, Events, Friends and Contributions,
  then every setting. The settings work signed out; the rest ask for a sign-in
  in their place beside the list.
- **Help** holds each part of About the map, then our model, Use with AI, the
  tour, support and who we are. "Our model, explained" stays one page.
- **The menu is nine rows,** in place of sixteen. What left it is a row in one of
  those two lists, and the menu lights the one a page belongs to.
- **Every part has an address,** and the addresses there were still land on it.
- **On a phone the list is a page and a part is the next one.** From 900px they
  are side by side and the list keeps in sight.
- **A dialog is for one short task.** About the map was the last that held
  pages, so a dialog has no whole-screen shape and no rail of tabs any more.

**2027-01-01 — A month and a year on the leaderboards are won.** The owner: "if
you get one of these in one month, you get some sort of award for it", "at the
end of the year then you get another prize", "like a nice award badge". There
are four to win: fastest rider, furthest in total, furthest in one activity and
most jibes. Each has its own picture, each month its own colours, and a year's
is larger, in gold with ribbons (sessions/shared/badge.ts).

- **Picked on the 3rd, and kept.** That leaves two days to save what was ridden
  on the last one. Riders who are level both win. What is published or deleted
  afterwards changes nothing, but the site's team deleting an activity takes its
  rider's awards for that month and year.
- **It comes up by itself,** on the next page its rider opens, with Share
  beside Close. The owner: "share button is key as well".
- **Its link is the rider's to give.** It opens for anyone, and shows that one
  award. Nobody else is given the link on the site.
- **They are on the rider's page under the trophies,** and the last month's
  winners are under the leaderboards.
