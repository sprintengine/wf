# wingfoil.ie Market

A free classifieds marketplace for second-hand wingfoiling gear, in the spirit
of DoneDeal and Gumtree: members list what they no longer ride, buyers browse,
save, ask for the seller's contact details and deal directly. The site takes no
cut and holds no money. Sellers build a public history and a star rating from
the people who actually contacted them.

It is a self-contained package in `market/`, separate from the wind map. The
two share the `ui/` kit and its theme, the root `package.json`, and one line in
`src/main.tsx` that hands every `/market` URL to this bundle.

```
market/
  shared/          types, vocabularies (categories, counties…) and zod schemas
                   used by BOTH the API and the browser
  api/             the site's one API: Hono, SQLite, Clerk verification, photo storage
    src/           app.ts (routes) · server.ts (put together) · db.ts · repo-sqlite.ts ·
                   repo-memory.ts · storage.ts · auth.ts · index.ts (development)
    cloudflare/    worker.ts, how it runs in production, and its build
  web/             React pages mounted under /market by src/main.tsx
  .env.example     every variable, documented
```

## What it does

- **Browse** with search (full-text plus title/brand match), filters
  for category, county, condition and price, three sort orders, paging.
- **Listings** with up to 8 photos (resized in the browser to ≤1600px JPEG and
  uploaded to the site's own bucket), title, description, category,
  condition, brand, size, year, price in EUR or GBP, county and town.
- **Accounts** via Clerk. One `users` row per account serves the whole site
  (`site/`): it is made the first time anything needs it, with a name, picture
  and handle to start from. Selling has no profile step: the ad form shows
  the email buyers would be given, the one you signed in with until you
  change it there, and publishing keeps it.
- **Contact reveal**: signed-in buyers ask for the seller's details on a
  listing. That is recorded as an enquiry, which the seller sees as a count on
  each listing. A member can ask 30 sellers a day.
- **Reports**: any member can report a listing, five a day. Each new one is
  emailed to `CONTACT_EMAIL` where the API sends email. The site's team
  settles them under **Your ads → Reports**: take the listing down with a
  reason its seller reads, leave it up, or suspend the seller. A listing taken
  down cannot be edited or relisted, and a suspended seller's listings are
  hidden until the suspension ends. Staff are the accounts `SITE_STAFF` names
  by their Clerk user ids; no route grants it.
- **Ratings and reviews**: a buyer who revealed a seller's contact can leave a
  1–5 star review with a comment, once per listing, editable later. Sellers
  cannot review themselves.
- **Seller pages** (`/market/seller/:id`): rating, review count and histogram,
  items sold, live listings, sold history, all reviews.
- **Your ads**: live and sold listings with enquiry counts, mark as sold /
  relist / remove, saved listings, reviews given, profile editing.

## Run it locally

Two processes: the Vite site and the API. No Clerk account or object store is
needed for development.

```bash
npm install

# 1. the API, with a dev identity switch; its database is .cache/site.db
MARKET_AUTH_MODE=dev npm run market:api

# 2. the site, signed in as a fixed dev user; /api is proxied to the API
VITE_MARKET_DEV_USER=aoife npm run dev
# open http://127.0.0.1:5173/market
```

`MARKET_AUTH_MODE=dev` accepts `Authorization: Bearer dev:<name>` and the site
sends exactly that when `VITE_MARKET_DEV_USER` is set. Both are refused when
`NODE_ENV=production`. `MARKET_DB_FILE=:memory:` forgets everything at a
restart. `SITE_STAFF=dev_aoife` makes aoife one of the team.

Tests: `npm test` runs `market/api/src/app.test.ts` against the in-memory
repository with a fake storage driver, covering validation, ownership, photo
cleanup, status visibility, saving, enquiries, reviews and seller stats. Every
store's tests run on SQLite too, on a fresh database with the site's own
schema. `npm run market:api:smoke` runs the API as Cloudflare does, in its own
runtime on this machine, and uses every section once.

## In production

The API is one Cloudflare Worker (`api/cloudflare/worker.ts`) with one
SQLite-backed Durable Object behind it, which holds the whole API and its
database. There is one of that object, so its transactions are real ones and
its limits are counted in one place. Pictures are in an R2 bucket that only the
Worker can read; it serves them at `/api/market/uploads/…` without waking the
object. Both are kept in the EU, and all of it is within the Workers Paid plan's
allowance at the site's size: 10 GB is the most one object holds.

The release train deploys it, and [docs/RELEASES.md](../docs/RELEASES.md), "The
API", says what has to be set. There is nothing to set up by hand at Cloudflare.
The schema is applied when the object starts (`src/schema.ts` lists every
section's steps). Cloudflare can put a Durable Object's database back to any
moment of the last 30 days.

1. **The website** needs two build-time variables wherever it is built:
   `VITE_CLERK_PUBLISHABLE_KEY` and `VITE_MARKET_API_URL`. The static host must
   rewrite `/market/*` to `index.html` (the same SPA fallback the map already
   needs for any deep link).

   There is nothing on disk at `/market`, `/market/sell` or
   `/market/listing/:id`: the site is one `index.html` and `src/main.tsx` reads
   the pathname to decide which bundle to mount. Three hosts, three answers, and
   all three are already handled:
   - `vite preview` has the fallback built in; nothing to configure.
   - `deploy/local/Caddyfile` does it with `try_files {path} /index.html`.
   - Cloudflare Pages (and Netlify) read `public/_redirects`, which ships two
     rules — `/market` and `/market/*` to `/index.html 200`, and nothing
     broader. A blanket `/*` rule would be wrong: the origin may also serve the
     ingest output under `/weather` and `/marine`, and every loader in the
     product gates on `!response.ok` and then parses the body. A missing
     snapshot, a pruned frame, a model that has not published yet and a failed
     API call all have actionable messages that a 200 HTML body would turn into
     a parse error. `deploy/local/Caddyfile` keeps `/weather/*` and `/marine/*`
     out of its `try_files` for the same reason. A host that reads neither
     file needs the same two rewrites configured by hand, or every direct load
     and refresh under `/market` 404s.

2. **Clerk**: create an application, enable the sign-in methods you want, add
   `wingfoil.ie` as an allowed origin. The API reads the `sub` claim of the
   session token and, once per person, asks Clerk for a name and picture to
   start their `users` row from. After that the row holds what
   the member types, not what Clerk holds.

## API

All routes are under `/api/market`. Authenticated routes take
`Authorization: Bearer <Clerk session token>`. Errors are
`{ error, message, details? }`; validation failures are `400` with
`details` keyed by field.

| Method  | Path                                                                          | Auth       | Purpose                                                     |
| ------- | ----------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------- |
| GET     | `/health`                                                                     |            | liveness                                                    |
| GET     | `/meta`                                                                       |            | categories, conditions, counties, limits                    |
| GET     | `/listings?q&category&county&condition&minPriceCents&maxPriceCents&sort&page` | optional   | browse active listings                                      |
| GET     | `/listings/:id`                                                               | optional   | one listing; removed ones only for the owner                |
| POST    | `/listings`                                                                   | required   | create (409 `contact_required` without a contact email)     |
| PUT     | `/listings/:id`                                                               | owner      | edit; the photo array is the full desired set               |
| POST    | `/listings/:id/status`                                                        | owner      | `{ status: active \| sold \| removed }`                     |
| GET     | `/listings/:id/contact`                                                       | required   | seller contact; records an enquiry                          |
| PUT     | `/listings/:id/saved`                                                         | required   | `{ saved: boolean }`                                        |
| GET     | `/listings/:id/review`                                                        | required   | may the viewer review, and their existing review            |
| PUT     | `/listings/:id/review`                                                        | required   | `{ rating 1–5, comment? }`, create or update                |
| GET     | `/sellers/:id`                                                                | optional   | public seller page with stats, listings, reviews            |
| GET     | `/me`                                                                         | required   | profile, own listings, saved, enquiry counts, reviews given |
| PUT     | `/me`                                                                         | required   | the same handler as the site's `PUT /api/me`                |
| POST    | `/listings/:id/report`                                                        | required   | `{ reason, note? }`                                         |
| GET     | `/reports`                                                                    | staff      | listings with open reports                                  |
| POST    | `/listings/:id/takedown`                                                      | staff      | `{ reason }`, removed for good                              |
| POST    | `/listings/:id/dismiss-reports`                                               | staff      | close the reports, leave it up                              |
| PUT     | `/sellers/:id/suspend`                                                        | staff      | `{ until }`, or null to lift it                             |
| POST    | `/uploads`                                                                    | required   | `{ contentType, byteLength }` → presigned PUT               |
| PUT/GET | `/uploads/*`                                                                  | signed URL | the pictures: a signed link takes one, anyone may see one   |

Beside `/api/market`, the same process serves the site's own `GET /api/me`
and `PUT /api/me` (`site/api/router.ts`): your `users` row, whichever section
you are in. `DELETE /api/me` deletes the account everywhere, the sign-in at Clerk
included, (`site/api/forget.ts`). Every write route answers 403 `suspended` while the caller's
`suspended_until` is in the future.

It also serves `GET /api/me/rider` and `PUT /api/me/rider`
(`site/api/riders.ts`): what the account keeps of the rider so it follows
them across devices, for now their own star rating, `{ customStars,
updatedAt }` (a version 3 rating, or null while ours rates), in the
`rider_profiles` table. A `PUT` is kept only when its `updatedAt` is newer than the
stored one, and none is taken as newer than the moment it arrives; the answer
is what is kept after. A page from before 25 October 2026 may still send
`keptStars`, which is dropped, or a rating made from a level (version 1 or 2):
that write is answered 200 with what is kept, and changes nothing, and a
stored rating of that kind reads as null. These two are not behind a
suspension: nobody else sees them.

The same process also serves the app's star-condition alerts under
`/api/alerts` when `FEATURE_ALERTS=1`, and evaluates them where
`ALERTS_EVALUATE=1`: see [`alerts/README.md`](../alerts/README.md) for the
routes, the evaluator, the release pipeline's announce contract and what is
stored. Its tables are prefixed `alerts_`.

With `FEATURE_COMMENTS=1` it serves the comments on spots, events,
activities, lost and found things and listings under `/api/comments` ([`comments/api/router.ts`](../comments/api/router.ts) lists
the routes), in tables of their own (`comments`, `comment_reports`). Whoever can see a thing
can read its comments ([`comments/api/subjects.ts`](../comments/api/subjects.ts)),
and they are deleted with it. The pages show them when the site was built with
`VITE_FEATURE_COMMENTS=1`. Reading is public and writing needs a sign-in. A
member whose `users.role` is `staff` can delete any comment, and sees which
have been reported, and where, above the comments on any page.

With `FEATURE_LOST_FOUND=1` it serves lost and found under `/api/lost-found`
([`lostfound/api/router.ts`](../lostfound/api/router.ts) lists the routes), in
tables of its own (`lost_found_reports`, `lost_found_answers`,
`lost_found_flags`). The page is
`/lost-and-found`, in a site built with `VITE_FEATURE_LOST_FOUND=1`. Its photos
go under `lost-found/`. An address
somebody gives is sent only to the one person they agreed to share it with, and
a report is deleted, with the answers to it, when it is taken down or after 180
days.

With `FEATURE_POINTS=1` riders earn points for helping
([`points/api/`](../points/api/router.ts)): for rating the conditions at a spot
(`ratings`), for comments and the upvotes on them (`comment_upvotes`), for
saving activities, and for a video once the site's team has said what it is
worth, by the third link in the email it comes in. No total is kept: the points are counted
from those rows when they are asked for, so what is deleted takes its points
with it. What each is worth and where the levels start is in
[`points/shared/types.ts`](../points/shared/types.ts). The pages are
`/contributions` and `/points`, in a site built with `VITE_FEATURE_POINTS=1`.

Whatever is switched on, it takes the videos riders send of a spot under
`/api/videos` ([`videos/api/router.ts`](../videos/api/router.ts) lists the
routes), in a table of its own (`videos`). They go up in parts, under
`videos/`, and are emailed to `CONTACT_EMAIL` as links that work for 30 days.
Nobody else can see one. Each is kept with when and where it was filmed, what
the file says of itself, the wind as the rider felt it and the forecast for
that hour as it stood.

With `FEATURE_EVENTS=1` it serves the events on the map under `/api/events`
([`events/api/router.ts`](../events/api/router.ts) lists the routes), in tables
of its own (`events`, `event_going`, `event_flags`). The maps show them in a site built with
`VITE_FEATURE_EVENTS=1`. Their pictures go under `events/`. Nobody is told who added an event or who is going, only
how many, and an event is deleted when it is taken down or 30 days after its
day.

With comments or events switched on, it also keeps each member's favourite
spots under `/api/favourites` and tells them of replies, mentions, events and
comments under `/api/notifications`
([`notifications/api/router.ts`](../notifications/api/router.ts) lists the
routes), in tables of its own (`favourite_spots`, `notifications`,
`notification_comments`, `notification_settings`, `push_targets`, `push_key`).
A notification is deleted after 60 days. One is sent to a phone or computer as a
standard web push, signed with a key that is made the first time it is needed
and kept in the database, so there is nothing to set. What waits for the morning
is sent by the same pass as the alerts.

With `FEATURE_SESSIONS=1` it serves the sessions riders share on the map under
`/api/sessions` ([`sessions/api/router.ts`](../sessions/api/router.ts) lists the
routes), in tables of their own (`shared_sessions`, `shared_session_flags`). A rider shares one at `/track` in a site built
with `VITE_FEATURE_SESSIONS=1`, and it is on the map for 24 hours, then deleted.
The watch's file is never sent: the page sends the line with its ends cut off,
the day, and the distance, time and top speed.

Photo flow: the browser resizes, calls `POST /uploads`, `PUT`s the bytes to
the returned URL, then includes `{ key, width, height }` in the listing. The
API only accepts keys it issued to that user (`market/<userId>/…`). Photos
dropped from a listing, or belonging to a removed listing, are deleted from
storage. A link is signed for one name and size and takes nothing else. Abandoned uploads that never reach a listing are not yet swept.
Do not put an expiry rule on the bucket for it: live photos share the prefix,
so the rule would delete them too.

## Data model

Tables are prefixed `market_` so the database can be shared. The one
exception is `users`, which belongs to the whole site.

- `users` – one per Clerk account: handle, display name, avatar, county, bio,
  role, `suspended_until`, and nullable contact details that are only served
  through the contact endpoint and to their owner.
- `market_listings` – the listing; `status` is `active | sold | removed`.
  A removed listing keeps its row (reviews still point at it) but is hidden.
- `market_listing_photos` – ordered photos with their storage key and URL.
- `market_saved` – a member's saved listings.
- `market_contact_reveals` – who asked for whose contact on which listing.
- `market_reviews` – one per (reviewer, listing); `seller_id <> reviewer_id`.
- `market_reports` – who reported which listing and why; open until settled.
- `market_mod_log` – every takedown, dismissal and suspension by the team.
- `market_seller_stats` – a view: live/sold/total counts, mean rating, count.
- `migrations` – the steps of every section's schema that have been applied.

## Design

The pages are Tailwind and the shared kit in `ui/` and nothing else (D7 of
the community forum epic): every design value comes from `ui/theme.css`, and
each page keeps its recipes beside what it draws (`browseStyles` in
`pages/BrowsePage.tsx`, `listingStyles`, `sellerStyles`, `sellStyles`,
`meStyles`, and the shared ones in `components.tsx`). There is no product
stylesheet; `market/web/shell.test.ts` asserts there is none. The site menu in
the header is force5's (`force5/src/SiteMenu.tsx`) and is drawn from the same
kit and theme; the header asks it to stand on a card (`ground="content"`),
which gives it the card pill and a solid panel rather than glass. The rules
the theme cannot hold (one filled action per view, what warm and the wind
colours mean, the ceilings) are in
[`docs/DESIGN_PRINCIPLES.md`](../docs/DESIGN_PRINCIPLES.md).

## Not yet built

- In-app messaging. Contact is by email; the site asks for no phone number.
- Limits on visitors who are not signed in. Members are limited
  (`api/src/limits.ts`); a rate limiting rule at Cloudflare would do the
  rest.
- Email notifications to sellers (new enquiry, new review).
