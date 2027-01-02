# The webcam on a spot's page

A photo taken at the spot, with the water in it drawn from the forecast: the
shore, the land and the sky are the photo's, and only the water moves. It
stands beside the hour's cards, in the satellite picture's place, and follows
the hour the page shows. The F and the 5 of Force 5 over it say whose it is; the
hour is the page's to say.

- `spot/web/webcam/webcams.ts` lists the spots that have one, and turns
  the page's row into what the engine takes. A spot may have several: arrows at
  the sides of the picture, or a swipe, go round them. One may have a name, small
  on the picture. Donabate, Donabate North Beach and Portrane have three each.
- `spot/web/webcam/WebcamCard.tsx` and `WebcamPicture.tsx` are the card, its
  picture, the label and the wind's arrow. The arrow is turned to the way
  the camera faces, so it points the way the wind blows over the water in view.
  So is the small compass beside it. Play and pause is in the middle, as on a
  video: out of sight while it plays, until the pointer is over the picture or a
  finger taps it.
- `spot/web/webcam/engine/` draws it, with three.js: the Force 5 physics
  engine, as built files from its own private repository. Do not edit them here.
  It is fetched only for these spots, once the picture is in sight, and stops while it is out of sight.
  A browser that cannot draw it gets the satellite picture, with a few words over it on why
  (`WebcamProblem.tsx`), for a screenshot to tell us; pressed, it is tried again. A reader who asks
  for less motion gets one still, until they press play.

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

It needs a photo from the shore, level and wide, by day, with nobody in it, and the
place, height and lens of the camera. The view itself is made in the engine's
repository. Here it is one entry in `webcams.ts`, with the spot's id in
`shared/web/webcamSpots.ts`, which puts the small camera on its card in the Spot
finder. A second view of a spot is one more entry in its list.

## Riders' videos

A rider can add a view from anywhere on the coast at `/add-webcam`, from a
spot's page, from the webcam's empty place there or from the menu
(`spot/web/video/`, `videos/`). It is compared with what the webcam draws for
the same hour, so what matters most is when and where it was filmed, and which
way it looks.

The page opens on what a webcam is: one beach, half the video sent and half the
webcam made of it (`video-and-webcam.webp`), and the points and the badge that
one earns.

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
