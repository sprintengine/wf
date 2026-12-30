# The webcam on a spot's page

A photo taken at the spot, with the water in it drawn from the forecast: the
shore, the land and the sky are the photo's, and only the water moves. It
stands beside the hour's cards, in the satellite picture's place, and follows
the hour the page shows. It says what it is wherever it is drawn: "Force 5
model" and the forecast hour, with the wind's arrow and speed and, on the open
sea, the height of the waves.

- `spot/web/webcam/webcams.ts` lists the spots that have one, turns
  the page's row into what the engine takes.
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
`beach.ts` is for the open sea: each swell and the wind's own chop come from the
finest wave model that divides the sea off the beach (`splitSea` in `webcams.ts`),
`solver.worker.ts` bends, slows and shelters each swell over the real seabed, and
the page's own wave height off the beach scales the whole. Off the
beach itself `surf.ts` takes those swells in at its seaward edge and works out the
shallow water as it moves, 25 times a second on the graphics card, so the waves
steepen, crash, catch each other up and run up the sand by themselves. It also
carries the white water of each roller and the foam it leaves. It runs for fifteen
seconds of sea before the first picture, a little in each frame. White horses come from the wind and gust speeds. The darker
gusts cross the water at the wind's speed; where each one is, is random, as the
forecast says only how strong the hour's gusts are.

The light on the waves is worked out from their slope: the photo's sky reflected
where they lean away, the water's own colour where they lean towards the camera.
Two small textures from the photo add what is too fine to simulate, `far.png` on
the lagoon beyond 30 metres and `chop.jpg` on the open sea. Both fade out as the
wind drops. With no wind there are no wind waves either: the lagoon lies still,
and an open beach has only its swell.

## The light

The photos were taken with the sun up. With a low sun (`lowSun`, `LOW_SUN` in
`sea.ts`) the sky deepens and glows along the horizon, warmest under the sun, the
picture is a little darker, and the shore loses its sunlit faces and hard shadows,
as it does under cloud. After sunset it fades, and by night it is all but black, as a
real webcam there is.

## On the landing page

The landing page runs the site itself on a phone and on a laptop
(`landing/web/live.ts`), and each opens a spot with a webcam: Donabate on the
phone and Kilcrea on the laptop, both at today's best hour (`?at=best`,
`bestHour` in `spot/web/spot.ts`): by day, and with the fullest tide of the hours
within a star of the best. They are frames of the spot's page, so nothing
here is drawn twice. The pictures that stand until they are drawn are retaken with
`scripts/landing/shots.mjs`.

## Another spot

It needs a photo from the shore, level and wide, by day, with nobody in it, one more on
a grey day (until there is one, `dull.jpg` is a drawn layer of cloud), and
these measured from it: the place and height of the camera, the way it faces,
its lens and the row of the horizon in pixels. Cut the photo into what is behind
the water and what stands in front of it (`scenes/`), add the seabed for an open
beach, and list the spot in `webcams.ts`. Export the images without metadata.
