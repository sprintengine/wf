# The watch app

Wingfoiler, our app for Garmin watches: it records your rides, counts your jibes
as you go and sends each ride to the site. It also has the forecast for the spots
near you.

## A ride

The app opens on "Press start to ride". During a ride it shows your speed and
your top speed in knots, your jibes, the time and the distance, and it buzzes
twice for each jibe. Start pauses the ride and asks whether to go on, save it or
discard it. No other button does anything, and neither does the screen, because
water presses it.

A saved ride goes two ways:

- **To Garmin Connect**, as an activity called Wingfoil. Garmin has no
  wingfoiling of its own, so it is filed under windsurfing.
- **To the site**, through the phone, into the rider's own list, where nobody
  else sees it until they publish it. The watch keeps the ride until the site
  has it (`source/Track.mc`, `source/Site.mc`), and
  [`sessions/api/watches.ts`](../sessions/api/watches.ts) takes it in.

"Link to site", under down, links the watch: it shows a code, which the rider
types at wingfoil.ie/dashboard.

The jibes are counted by the site's own rule. `source/Jibes.mc` is
[`sessions/shared/jibes.ts`](../sessions/shared/jibes.ts) a second at a time,
and the two change together. A jibe shows about ten seconds after its middle.

## The forecast

Down, then Forecast: the spots near you ranked by their stars, each spot's
hours, and a glance with the best spot near you. Each list is one day's: its
last row opens the next day, and the back button returns. An hour shows its
weather, its wind with the wind's stars in pink, and its waves with the wave
stars in green. The round window in the corner fills with the tide, behind an
arrow that points up as it comes in.

The wind is in knots and the waves are in feet. "Units", at the end of the list
of spots, changes either of them.

The weather and wave icons in `resources/icons` are copies of the site's own
glyphs (`shared/web/glyphSet.ts`), in its dark theme's colours.

The forecast comes from `/api/watch` ([`mcp/api/watch.ts`](../mcp/api/watch.ts)),
through the phone. The watch rounds its place to about a kilometre before it
sends it, and keeps the last answer for when the phone is away.
If the watch has no fix from the last hour, it gives the GPS 15 seconds, then uses
the last place and says so.

## Building it

You need Java, Garmin's Connect IQ SDK, and the files of each watch, which
Garmin's SDK Manager downloads once you have signed in.

```sh
cd garmin
monkeyc -f monkey.jungle -d instinct3amoled50mm -o bin/wingfoil.prg \
  -y ~/.garmin/developer_key.der -w -l 3
```

The key is your own (`openssl genrsa 4096`, then `openssl pkcs8 -topk8
-outform DER -nocrypt`). Keep it safe and never commit it: Garmin's store only
takes an update that is signed with the key of the first release.

The watches it is made for are in `manifest.xml`: Garmin's round ones with a
glance and room for the app. They differ in fonts as well as size, so the ride
screen measures its fonts and stacks its lines (`source/Ride.mc`). Build one
watch at a time: two builds at once spoil each other's files.

To try it, start the simulator and run
`monkeydo bin/wingfoil.prg instinct3amoled50mm`. To put it on a watch, copy the
`.prg` file to `GARMIN/Apps` over USB.
