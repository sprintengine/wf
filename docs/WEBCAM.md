# The webcam on a spot's page

A photo taken at the spot, with the water in it drawn from the forecast: the
shore, the land and the sky are the photo's, and only the water moves. It
stands beside the hour's cards, in the satellite picture's place, and follows
the hour the page shows. It says what it is wherever it is drawn: "Force 5
model" and the forecast hour.

It is there only in a build with `VITE_FEATURE_WEBCAM=1` (`shared/web/features.ts`),
and so is the landing page's section on it.

- `spot/web/webcam/webcams.ts` lists the spots that have one, picks the hour
  (after dark, the next one with the sun up) and turns the page's row into what
  the engine takes.
- `spot/web/webcam/WebcamCard.tsx` and `WebcamPicture.tsx` are the card, its
  large picture, the label and the wind's arrow. The arrow is turned to the way
  the camera faces, so it points the way the wind blows over the water in view.
- `spot/web/webcam/engine/` draws it, with three.js. It is fetched only for
  these spots, once the picture is in sight, and stops while it is out of sight.
  A browser that cannot draw it gets the satellite picture; a reader who asks
  for less motion gets one still.

## The water

`lagoon.ts` is for water no swell reaches: the waves are the wind's own, as high
as the open water upwind lets them grow (`fetch`, measured every 10 degrees).
`beach.ts` is for the open sea: `solver.worker.ts` bends, slows and shelters each
swell over the real seabed, and the page's own wave height off the beach scales
what comes in. White horses come from the wind and gust speeds. The darker
gusts cross the water at the wind's speed; where each one is, is random, as the
forecast says only how strong the hour's gusts are.

The light and shade on the waves is the photo's own water (`photoWater.ts`): a
piece of it travels with the waves for a moment, then gives way, patch by patch,
to the next. It is turned to the hour's wind. What waves look like depends on
the angle between the wind and the line of sight, so each point takes the part
of the photo (`water.webp`) that was seen at its own angle, the right way round
or mirrored. Where the photo has no such angle, as with a wind straight at the
camera, it is the same water seen from above and rotated (`above.webp`).

## Another spot

It needs a photo from the shore, level and wide, by day, with nobody in it, one more on
a grey day (until there is one, `dull.jpg` is a drawn layer of cloud), and
these measured from it: the place and height of the camera, the way it faces,
its lens and the row of the horizon in pixels. Cut the photo into what is behind
the water and what stands in front of it (`scenes/`), add the seabed for an open
beach, and list the spot in `webcams.ts`. Export the images without metadata.
