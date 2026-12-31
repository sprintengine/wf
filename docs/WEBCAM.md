# The webcam on a spot's page

A photo taken at the spot, with the water in it drawn from the forecast: the
shore, the land and the sky are the photo's, and only the water moves. It
stands beside the hour's cards, in the satellite picture's place, and follows
the hour the page shows. The F and the 5 of Force 5 over it say whose it is; the
hour is the page's to say.

- `spot/web/webcam/webcams.ts` lists the spots that have one, and turns
  the page's row into what the engine takes. A spot may have several: arrows at the sides of the picture, or a swipe, go round them. One may have a name, small on the picture.
- `spot/web/webcam/WebcamCard.tsx` and `WebcamPicture.tsx` are the card, its
  picture, the label and the wind's arrow. The arrow is turned to the way
  the camera faces, so it points the way the wind blows over the water in view.
  So is the small compass beside it. Play and pause is in the middle, as on a
  video: out of sight while it plays, until the pointer is over the picture or a
  finger taps it.
- `spot/web/webcam/engine/` draws it, with three.js. It is fetched only for
  these spots, once the picture is in sight, and stops while it is out of sight.
  A browser that cannot draw it gets the satellite picture; a reader who asks
  for less motion gets one still, until they press play.

## The water

`lagoon.ts` is for water where the wind's own waves are most of what shows, at each of its
places (`scenes/*/place.ts`). The waves are the wind's own, as high as the
open water upwind lets them grow (`fetch`, measured every 10 degrees). The forecast's
swells roll in under them only from where that water is the open sea, slowed and
raised by the shallows (`depth`), so the estuary never has any. `sea` is the colour of
clear water at a place; without it the water is brown with silt.
`beach.ts` is for the open sea: each swell and the wind's own chop come from the
finest wave model that divides the sea off the beach (`splitSea` in `webcams.ts`),
`solver.worker.ts` bends, slows and shelters each swell over the real seabed, and
the page's own wave height off the beach scales the whole. The forecast's chop is
the chop out in the bay. Close in it is only as tall and as long as the water the
wind has crossed can make it (`windSea` in the worker), so a wind off the land
leaves small ripples by the shore, rougher water further out, and few white horses
until it is well out. The land also takes some of the wind itself: air off the land
arrives slowed and picks up again over some hundreds of metres of water, and higher
ground and trees shelter the water behind them for about fifty times their height
(Markfort and others, 2010). The bay's seabed picture (`bed-bay.png`) holds both: the
height of the ground in its red and green, and the height of the trees in its blue, in
fifths of a metre. A place drawn by `lagoon.ts` lists it every 10 degrees (`tall`),
and `shelter.ts` works out the share of the wind for both. Wind off the land also holds a wave up, so it
breaks later, in shallower water and standing taller; wind behind it breaks it early.
How much goes by the wind's speed beside the wave's own, up to 15% of the depth it
breaks in, as measured on real waves by Feddersen and others (2023). The swell runs in to the beach whatever the wind does, and a
long one (over about 11 seconds) comes in long level lines. Off the
beach itself `surf.ts` takes those swells in at its seaward edge and works out the
shallow water as it moves, 25 times a second on the graphics card, so the waves
steepen, crash, catch each other up and run up the sand by themselves. It also
carries the white water of each roller and the foam it leaves. It runs for fifteen
seconds of sea before the first picture, a little in each frame. White horses come from the wind and gust speeds. The darker
gusts cross the water at the wind's speed; where each one is, is random, as the
forecast says only how strong the hour's gusts are.

The light on the waves is worked out from their slope: the photo's sky reflected
where they lean away, the water's own colour where they lean towards the camera.
The wind's waves are a full spectrum, not a handful of sine waves. `ocean.ts`
sums two square tiles of sea, about 65,000 waves in each, with a fast Fourier
transform on the graphics card every frame. Each wave's height comes from the
forecast wind sea (its height, its period and the way it runs), each travels at
the speed its length and the depth give it, and the crests are drawn sharper than
the troughs. Both beaches use it: on the lagoon it is all of the sea, on the open
beach it is the chop that rides on the swell.

Two small textures from the photo add what is too fine to simulate, `far.png` on
the lagoon beyond 30 metres and `chop.jpg` on the open sea. Both fade out as the
wind drops. With no wind there are no wind waves either: the lagoon lies still,
and an open beach has only its swell.

Where the sun is in front of the camera, small faces of the water throw it back:
each is a point that flashes and goes, more of them where the water already leans
the right way (`GLINTS` in `sea.ts`).

The sun itself is drawn where it stands at that hour, whenever it is in the view
(`SUN` in `sea.ts`): a white patch with a glow round it, warmer when it is low,
dimmed by cloud and hidden behind the land.

## The camera

`camera.ts` does to the picture what a cheap webcam does: a little dried salt on
the lens, grain, too much sharpening, and real video compression, in blocks of 16
by 16 that carry only what changed since the last frame. It sends about fifteen
pictures a second. A device that falls behind gets fewer lines, then fewer
pictures a second, and at last a still one (`LADDER` in `sea.ts`).

It never stays on a black frame. A grey panel stands until the first picture is
there. `painter` in `sea.ts` hears when the graphics card is lost or will not take
a shader, and `camera.ts` looks at a few points of the first picture, and again
every four seconds, to see that there is light in them: there is even at night. A
black picture is drawn once more without smoothed edges, and a lost card is
started once more; after that the page shows the satellite picture, if the spot
has one, and no webcam. The reason and the graphics card's name go to the browser's console.
A point of the scene that is not a number is left out before the camera blurs the
view into its glare, since one would turn all of it black.

## The light

The photos were taken with the sun up. With a low sun (`lowSun`, `LOW_SUN` in
`sea.ts`) the sky deepens and glows along the horizon, warmest under the sun, the
picture is a little darker, and the shore loses its sunlit faces and hard shadows,
as it does under cloud. After sunset it fades, and by night it is all but black, as a
real webcam there is. A "Night" label says so, from sunset to sunrise.

## On the landing page

The landing page runs the site itself on a phone and on a laptop
(`landing/web/live.ts`), and each opens a spot with a webcam: Donabate on the
phone and Kilcrea on the laptop, both at today's best hour (`?at=best`,
`bestHour` in `spot/web/spot.ts`): by day, and with the fullest tide of the hours
within a star of the best. On the laptop a finger then drags along the wind graph,
and the water is drawn for each hour that it passes. They are frames of the spot's page, so nothing
here is drawn twice. The pictures that stand until they are drawn are retaken with
`scripts/landing/shots.mjs`.

## Another spot

It needs a photo from the shore, level and wide, by day, with nobody in it, one more on
a grey day (until there is one, `dull.jpg` is a drawn layer of cloud), and
these measured from it: the place and height of the camera, the way it faces,
its lens and the row of the horizon in pixels. Cut the photo into what is behind
the water and what stands in front of it (`scenes/`), add the seabed for an open
beach or a `place.ts` for the rest, and list it in `webcams.ts`, with the spot's id in
`shared/web/webcamSpots.ts`, which puts the small camera on its card in the Spot
finder. A second view of a spot is one more entry in its list. Export the images
without metadata.

## Riders' videos

A rider can add a view from anywhere on the coast at `/add-webcam`, from a
spot's page, from the webcam's empty place there or from the menu
(`spot/web/video/`, `videos/`). It is compared with what the webcam draws for
the same hour, so what matters most is when and where it was filmed, and which
way it looks.

- On a phone, "Take video" films on the page with the back camera at its
  widest. The page notes the time, the place and the way the camera looks (the
  phone's compass), since a browser takes the place out of a video's file. With
  no camera to be had, the button opens the phone's own.
- A video already there is read for what it says. With no place in it, the pin
  starts where the phone is, or on the spot when the phone is far from it.
- One screen shows the video, the pin and the view. The view starts at the
  compass's or the file's, or else out to the water on the map
  (`seaward.ts`), and the rider can turn it.

It is kept under the spot or the nearest one, and with no forecast when that is
over 25 km away.

Each is kept with where the time, the place and the way it looks came from, the
name its rider gave the view, what the file says of itself (`VideoFacts` in `videos/shared/types.ts`: the
frame rate, the turn, the lens and the way the camera faced, where it says) and
the forecast for the hour as it stood when the video was sent. The video is in
the pictures' private bucket. The site's team is emailed three links that work
for 30 days: one to the video, one to everything kept with it, as JSON, and one
to say what it is worth in points.
