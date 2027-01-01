# Builds and releases

How a commit on main becomes what wingfoil.ie runs. It is the shape SprintEngine
Studio's release train has: main feeds a nightly, a release stages what a nightly
already built rather than building again, and a promote puts exactly what staging
tested into production.

```text
pull request / push to main ──► CI ──────────────────────────────── (gate only)

02:17 UTC, if main moved ──► nightly ──► v2026.10.10-nightly.42 (prerelease)
                             build 3 images + the site once            images :nightly
                             CI gate, image smoke, real-data acceptance

dispatch "release" ──► staging ──► v2026.10.11-rc.57 (prerelease: images.json,
                       same digests :staging        site.tar.gz, staged.json)
                       smoke + acceptance again
                       site to Pages staging, smoke-tested

          you look at staging (STAGING_SITE_URL)

dispatch "promote" ──► production ──► v2026.10.11 (release)
                       the staged files, checked byte for byte
                       same digests :production, :latest
                       the same site build to Pages production, smoke-tested
                       then *Forecast jobs*, `update`, for the forecast worker
```

## The artifacts

| Image | Built from | What runs it |
| --- | --- | --- |
| `ghcr.io/sprintengine/wingfoil-forecast` | `force5/Dockerfile` | Every ingest job: Cloudflare Containers (through Home Compute), the Compose stack |
| `ghcr.io/sprintengine/wingfoil-web` | `deploy/local/Dockerfile.web` | The self-hosted site (`deploy/local`) |

The forecast image is the one that matters most: it is what knows how to fetch
each model and where to publish it. It installs its Python packages under
`force5/ingest/requirements-lock.txt`, so an image built today is the image built
last week. (A fresh build on 10 October 2026 picked up eccodeslib 2.49.0.30,
which crashes on exit beside pyproj and failed every HARMONIE, HARMONIE-EPS and
GFS-Wave job. The lock and the image smoke test are why that cannot ship again.)

It is published as one manifest list for **linux/amd64** and **linux/arm64**.
The nightly builds each platform on a native runner (`ubuntu-24.04` and
`ubuntu-24.04-arm`, no QEMU) and merges the digests with
`docker buildx imagetools create`. The digest in `images.json` is that list.
`:nightly`, `:staging`, `:production` and `:latest` are moved onto it with the
same `imagetools create` as before, so a promote carries both platforms. The
site image stays linux/amd64. Pip installs wheels only
(`--only-binary`), and the Dockerfile installs the esbuild binary named for
`TARGETARCH`, then refuses a node or a native library for the other CPU.

Each nightly also builds the static site once (`site.tar.gz` on its release).
One build serves every environment: at deploy time
`scripts/release/release.mjs configure-site` writes the environment's forecast
data address into `index.html` (`<meta name="wingfoil:forecast-base">`, read by
`force5/src/urls.ts`).

And it builds the API once (`api.js`), the Cloudflare Worker of
`market/api/cloudflare`, which a promote deploys just before the site.

Tags: `:<version>` and `:sha-<commit>` for every nightly, `:<date>-rc.<run>` for
a staged candidate and `:<date>` for a release, then `:nightly`, `:staging`,
`:production` and `:latest` moved onto digests as a build passes each stage. A
tag only ever moves to a digest that has passed everything before it.

## What tests what

| Check | Where | Catches |
| --- | --- | --- |
| `npm run build`, `npm test`, `npm run ui:lint`, API and Worker type checks | CI `web` | the site and its code |
| Ingest unit tests on Python 3.12 under the lock, `deploy/schedules.py --check` | CI `ingest` | the importers, the timetables drifting apart |
| Playwright, desktop and phone, on synthetic sample data | CI `e2e` | the map, dock, spot pages, marketplace, community |
| `scripts/release/worker-image-smoke.sh` | CI `forecast` (linux/amd64 and linux/arm64), nightly, staging | a module that cannot import or crashes on exit, the unit tests on the image's own Python, entry points, the blend bundle, the non-root user |
| `scripts/release/manifest_platforms.py` | CI `forecast-manifest`, nightly merge | a forecast manifest list that is missing linux/amd64 or linux/arm64 |
| `scripts/release/web-image-smoke.sh` | CI `images`, nightly, staging | health check, every client-side route, asset caching, data 404s |
| `scripts/release/api-smoke.mjs` | CI `images`, nightly, staging | the API in Cloudflare's own runtime: its schema, every section, a picture there and back, a restart that keeps everything |
| `scripts/release/acceptance.sh` | nightly, staging | the worker fetching **real** HARMONIE and GFS runs, `status.py` calling them fresh, publishing to an S3-compatible bucket with every referenced object present, and the site image drawing them in Chromium (`e2e/smoke`) |
| `scripts/release/wait-for-site.mjs` | staging, production | the page and every script of the new build are served before the smoke suite opens it |
| `e2e/smoke` against the deployed URL | staging, production (once Pages is set up) | the deployed site reading its environment's data, CORS included |
| `e2e/pages` against the deployed URL | staging | every page opens and reloads, signed in and signed out, on a computer and a phone, with the build's own sign-in package and a stand-in for the provider's server |
| `npm run ci` and both Metro bundles in `mobile/` | CI `mobile`, nightly | the app's types, lints, unit tests and bundles ([MOBILE.md](MOBILE.md), "What tests what") |
| `scripts/release/monitor.py` | every two hours, against production | a model gone stale, a pointer naming files that are not there, wrong cache headers, the site pointed at the wrong data (see "The production monitor") |

Run any of them locally against an image you built; each script's header says how.

## The nightly

`.github/workflows/release.yml` on its 02:17 UTC schedule builds main's head
only if main has commits the last nightly did not build, and refuses (red) if main
no longer contains the last nightly at all. *Run workflow → nightly* builds now,
gate skipped. Nothing is published until the CI gate, every image smoke test and
the acceptance run have passed; then the prerelease `v<date>-nightly.<run>` is
created with `images.json` (the two digests), `site.tar.gz` and `api.js`, and the images'
`:nightly` tag moves. Only the newest seven nightly releases are kept; their tags
stay.

Acceptance fetches HARMONIE and GFS for real. When Met Éireann's data portal is
down, every nightly and staging fails on HARMONIE whatever the release holds. A
dispatched nightly or release can then set *acceptance models* to `gfs`: do that
only while the outage lasts, and only for a release that leaves the HARMONIE
importer alone (`git diff <production tag> -- force5/ingest`). The site cannot
boot without HARMONIE, so acceptance then copies production's current HARMONIE
run into its volume (`scripts/release/seed_from_production.py`) and draws that.
Scheduled nightlies always fetch both.

## A release

Two buttons, with you in between. Both are *Actions → Release → Run workflow*.

1. **Stage: channel `release`** (optionally naming a nightly tag; the default is
   the newest). Staging only; nothing in production moves.
   - The nightly's digests get `:staging` and `:<date>-rc.<run>`; every image
     smoke test and the real-data acceptance run again, against today's
     providers.
   - If Cloudflare is set up, the nightly's `site.tar.gz` goes to the Pages
     project's `staging` branch, pointed at `STAGING_FORECAST_BASE_URL`, and the
     smoke suite runs against `STAGING_SITE_URL`.
     The build carries `_worker.js` (mcp/pages/worker.ts) and `_routes.json`,
     so Pages itself answers the MCP endpoint at `/api/mcp` and the watch
     forecast under `/api/watch` (mcp/api/watch.ts), reading the same data as
     the map, and serves the map, the spot index, the spot pages,
     `/stars` and `/ai` under their own title, description and crawlable text
     (mcp/pages/head.ts, mcp/pages/document.ts). `/spots` redirects to `/`.
     `/market` and `/community` stay the app and are kept out of search.
     Every other path stays a static file, with `_headers` (public/) caching
     the content-hashed `/assets/*` as `immutable` for a year. The build also
     writes `sitemap.xml` and `llms.txt` (scripts/build-sitemap.mjs), which
     `robots.txt` names. `www` on the pages the worker serves redirects to
     the apex; a zone Redirect Rule has to cover the rest of the host
     (public/_redirects).
   - Then, and only then, what passed is recorded as the prerelease
     `v<date>-rc.<run>` (the workflow run's number), tagged on the commit and
     carrying `images.json`, `site.tar.gz` and `staged.json`: the digests, the
     sha256 of both files, the nightly it came from, the commit, and the
     workflow run and attempt that staged it. A staging that fails records
     nothing. The run's summary names the candidate.
2. **Look at staging.** `STAGING_SITE_URL` reads production's forecast data with
   the candidate's site: click about, on a phone too.
3. **Promote: channel `promote`** (optionally naming a candidate in `staged`;
   the default is the newest one whose staging passed). Production only.
   - Before anything moves, the candidate is vetted: its `staged.json` must
     describe its own tag and commit; GitHub must say the *Staging* job of the
     run it names completed successfully; its commit must not be released
     already; it must contain what production runs; and if a site is to be
     deployed, staging must have deployed one.
   - The candidate's `images.json` and `site.tar.gz` are downloaded and checked
     against the hashes and digests in `staged.json`.
   - The digests get `:production`, `:latest` and `:<date>`; the same
     `site.tar.gz` goes to the Pages production branch, pointed at
     `PRODUCTION_FORECAST_BASE_URL`, and is smoke-tested at
     `PRODUCTION_SITE_URL`; then the `v<date>` release (`v<date>.2` for a second
     the same day) and its tag are created on the commit.

What is refused, and why:

| Refused | At | Why |
| --- | --- | --- |
| A nightly or candidate whose commit is already released | release, promote | a commit is released once |
| A candidate whose staging job failed, or has not finished | promote | only what passed staging reaches production |
| A nightly or candidate that does not contain the commit production runs | release, promote | production only moves forward |
| A site staging never deployed, once Pages is set up | promote | nobody has looked at it |
| Files that differ from what staging recorded | promote (production job) | production gets exactly what staging tested |

A commit is released once even where a repository variable has changed since. The
site's variables (`VITE_…`) are read when a nightly builds it, and the API's when
a promote deploys it, so a changed one needs a nightly built after it was set,
from a commit that production does not run yet. Set the variables before the
nightly that carries the work they are for. Where main has nothing new, a nightly
of it builds and passes, and is then refused here.

"Older than production" is decided by ancestry, not by date: production's commit
must be an ancestor of the candidate's. A date test would let through an older
nightly staged after a newer one shipped, or a nightly of a main rewritten since,
and both would take changes back out of production. To go back, ship a revert
through the train (or, in an emergency, move `:production` onto an earlier
release's digest by hand: `docker buildx imagetools create -t …:production <digest>`).

Staging and production run the train's own logic (`scripts/release/release.mjs`)
from the workflow's commit, and the tests from the commit being shipped, so a
candidate staged before a change to the train can still be promoted by it.

Why two dispatches and not one run that waits for an approval: an environment's
**required reviewers** are what would make the run wait, and on a private
repository they need a paid plan (GitHub refuses the setting on the free plan).
The production job keeps `environment: production`, so if the repository is ever
public — where required reviewers are free — adding yourself as one makes every
promote wait for a click as well.

### The app

The app ([MOBILE.md](MOBILE.md)) rides the same two dispatches. A nightly
publishes its JavaScript once, as an EAS update on a branch named for the
nightly, and attaches `mobile.json`; a release points the `staging` channel at
that branch (building and submitting a staging binary only when none runs its
runtime), and you try Wingfoil Staging from TestFlight or Play internal testing
alongside the staging site; a promote points `production` at the same branch,
checked to hold exactly the update groups staging ran, publishes
`app/latest.json` with the site, tells riders, and builds a production binary
for the stores only when the native code changed. Every app step is a notice
until `EXPO_TOKEN` and `EAS_PROJECT_ID` exist, so nothing here changes the
site's train until then. MOBILE.md has the diagram, the setup and how to roll
the app back.

### The forecast jobs

Since 18 October 2026 every job runs on Cloudflare Containers through Home
Compute's hosted control plane (its scheduler is hc-core). A promote does not move
them: each job is pinned to the worker image's digest, so production keeps running
the previous release's image until the jobs are updated. That is a workflow, and
needs nobody's computer: *Actions → Forecast jobs → Run workflow*
(`.github/workflows/forecast-jobs.yml`).

| Action | What it does |
| --- | --- |
| `status` | Lists every job: where it runs, its image, and how its last run ended, with the error. Changes nothing. |
| `update` | Moves every job to the newest release's image, or the release named, then starts the jobs named in `run`. |
| `run` | Starts the jobs named in `run` now, for example `icon-eu,water-quality`. |
| `logs` | Prints the end of the last run's output for the jobs named in `run`, with every secret taken out. Changes nothing. |
| `import-check` | Says what importing the jobs named in `run` from `deploy/home-compute/home-compute.json` would change. Changes nothing. |
| `import` | Adds those jobs to the live timetable, or changes them to match the file. Starts nothing. |

**What an update does** (`scripts/release/forecast-jobs.mjs`). Cloudflare cannot
pull from ghcr.io, so it first copies the image into Cloudflare's registry. A run
whose pinned digest is not the deployed image fails at once, so it then drains the
executor (runs that come due wait), lets the current runs finish, deploys hc-core
with the new image, points every job at the new digest and undrains. It undrains
even when a step fails. Any hour will do. If a job could not be moved, the run
fails and names it: run the same update again. A job that still behaves like the old
release in the first minutes may have started on a container that had not yet taken the
new image: `logs` shows it, and `run` starts it again.

**Setting it up**, once: a Cloudflare API token (*My Profile → API Tokens → Create
Custom Token*) for the one account, with *Account › Workers Scripts: Edit*,
*Account › Containers: Edit*, *Account › D1: Edit* and *Account › Account
Settings: Read*. Save it as the secret `CLOUDFLARE_JOBS_API_TOKEN` of the
`production` environment. It is separate from `CLOUDFLARE_API_TOKEN`, which can
only deploy the site. The account's ID is the `CLOUDFLARE_ACCOUNT_ID` variable the
site already uses.

**hc-core's image lines.** The update writes them in its own checkout of Home
Compute and does not commit them. Do not deploy hc-core by hand from Home
Compute's `main`, which still names an older image: every job would fail until the
next update.

**A new or changed job** in `deploy/local/jobs.toml` is not carried by an update. After
the update, so that new arguments never reach an old image, run `import-check` with the
job's name in `run`, read what it would do, then `import`, then `run`. Only the jobs named
are touched, and what was edited live is kept. The import holds a run to the 1200 s
Cloudflare allows. Its stale alert comes with it, at the registry's
`maxAgeHours`, unless Home Compute's `presets/wingfoil.json` gives the model its own.

**Afterwards**, run `status` once the next slots have passed, then the production
monitor (*Actions → Production monitor → Run workflow*).

## The production monitor

`.github/workflows/monitor.yml` runs `scripts/release/monitor.py` at 41 minutes
past every second hour (UTC), and on *Run workflow*. It reads production's data
at `PRODUCTION_FORECAST_BASE_URL` and changes nothing there.

**Which models.** Worked out from the checkout, so retiring or reviving a model
changes the monitor with it: every model of an enabled worker job in
`deploy/local/jobs.toml`, plus any the site lists (`force5/src/catalog.ts`),
minus every model the site calls `retired` or `planned`. Today that is HARMONIE,
ICON-EU, ICON-EU weather, ECMWF, GFS, GFS-Wave, MI SWAN, ECMWF Wave, tides, sea temperature,
the blend, wind observations, the weather warnings, the bathing water notices, the
forecast archive and the verification scores.

**What it checks**, per model:

- the pointer answers 200 and parses: a run (`wind`, `wave`, `weather`, the
  blend) as schemaVersion 2 with a usable `base` and spot square index, the
  other bundles as the schemaVersion 1 files they are, each naming its own model;
- its `run` is no older than `maxAgeHours` in `force5/ingest/registry.py` (the
  limit `status.py` calls stale) plus one hour, and its coverage has not ended;
- with HEAD requests, not downloads: every spot square it lists; for a tiled run
  every tile of the coarsest level and the first level-0 tile at the first
  frame, never one the pointer calls `absent`; for tides, every station file it
  names by `url`. About 140 requests in all, a few seconds;
- headers: every one of those files cached `immutable` and every tile served
  `br` or `gzip`; the pointer itself not cached for longer than five minutes;
- once `MONITOR_SITE_URL` is set (leave it unset until the first production
  release has deployed the site): the site answers 200 with the
  `wingfoil:forecast-base` meta naming the data domain, the first `/assets/`
  script it names is cached `immutable` (public/_headers), the picture a
  shared spot page names is a PNG, and the data domain's CORS lets the site's
  origin read a pointer. No browser.

Every request has a 10-second timeout and is retried twice on a dropped
connection, a timeout, a 429 or a 5xx, so one lost request is not an alarm. The
run's summary is a table: model, run, age, limit, files checked, status.

**Where alerts go.** Any problem fails the run and opens the issue *Production
monitor: forecast data problem* (label `monitor`), with the failing rows and a
link to the run; GitHub notifies you of it as of any issue in a repository you
watch (web, and email if your notification settings send it). While it is open,
a run comments only when the set of problems changes (a model joining or
leaving, a new kind of fault), not every two hours; the first clean run comments
and closes it. Separately, GitHub emails a scheduled workflow's failures to the
user who last edited its `cron` line, so whoever last touched `monitor.yml`'s
schedule gets a mail per failing run as well. The job's token can write issues
and read the repository, nothing else.

**Cost.** One job on `ubuntu-latest` with its own `python3`, a sparse checkout
of the five files it reads and no installs: well under a minute, billed as one.
Twelve runs a day is about 360 of the 2,000 free Actions minutes a month.

Run it by hand with `npm run -s monitor` (or
`python3 scripts/release/monitor.py check --base https://data.wingfoil.ie/ --site …`);
its tests are `npm run -s test:monitor`, and CI runs them in the ingest job.

## One-time setup

Nothing here is needed for CI or the nightly; they work as soon as the workflows
are on main. A release and a promote need the two environments; the site
deployment needs Cloudflare. Until the Cloudflare variables exist, a release
stages and tests the images and says, in a notice, that no site was deployed, and
a promote moves the image tags only.

1. **Environments** (*Settings → Environments*): create `staging` and
   `production`. Neither needs protection rules: the gate is that production
   only moves when someone dispatches a promote. Required reviewers on a private
   repository need a paid plan (the API refuses them on the free one); if the
   repository goes public they are free, and adding yourself to `production`
   makes each promote wait for your click too.
2. **Packages**: after the first nightly, open each of the two packages
   (*Your profile → Packages*), set them **public**, and check *Manage Actions
   access* lists this repository with write access. Public packages are what let
   anyone self-hosting pull without a token.
3. **Cloudflare Pages** (when the site goes live): create a Pages project with
   direct uploads (no Git connection: the workflow uploads the tested build), its
   production branch `main`. Then set, under *Settings → Secrets and variables →
   Actions*:

   | Name | Kind | Example |
   | --- | --- | --- |
   | `CLOUDFLARE_API_TOKEN` | secret | a token with *Cloudflare Pages: Edit*, and for the API what "The API" below lists |
   | `CLOUDFLARE_ACCOUNT_ID` | variable | the account's ID |
   | `CLOUDFLARE_PAGES_PROJECT` | variable | `wingfoil` |
   | `STAGING_SITE_URL` | variable | `https://staging.wingfoil.pages.dev` |
   | `STAGING_FORECAST_BASE_URL` | variable | `https://data.wingfoil.ie/` (production's data, read-only) |
   | `PRODUCTION_SITE_URL` | variable | `https://wingfoil.ie` |
   | `PRODUCTION_FORECAST_BASE_URL` | variable | `https://data.wingfoil.ie/` |
   | `MONITOR_SITE_URL` | variable | `https://wingfoil.ie`, once the first promote has deployed it |

   Add the staging site's origin to the data bucket's CORS rule
   (`force5/deploy/r2-cors.example.json`), or the staging smoke test fails on
   CORS exactly as a visitor would.

### The API

Accounts and everything riders add (the community, the marketplace, comments,
lost and found, events, activities) need the API. All of them share one, which a
promote deploys to Cloudflare from these repository settings:

| Name | Kind | Example |
| --- | --- | --- |
| `VITE_MARKET_API_URL` | variable | `https://api.wingfoil.ie`, on a domain in the same Cloudflare account; the watch app has this address built in |
| `CLERK_SECRET_KEY` | secret | `sk_live_...` |
| `SITE_STAFF` | secret | the team's Clerk user ids, `user_...`, separated by commas |

The site's own emails (the sign-in code and one welcome, `site/api/mail.ts`)
are off until these are done, in this order. Until then Clerk sends the codes
in its own plain email:

1. In Cloudflare, *Email Service*, *Email Sending*, onboard the site's domain.
   It adds its own records under `cf-bounce` and leaves the others alone.
2. In the Clerk dashboard, *Webhooks*, add an endpoint at
   `https://api.wingfoil.ie/api/hooks/clerk` for `user.created` and
   `email.created`, and save its signing secret as the repository secret
   `CLERK_WEBHOOK_SIGNING_SECRET`. A promote carries it, and the emails are on
   trial: whoever `SITE_STAFF` names gets both when they sign in with a code,
   beside Clerk's own, and nobody else gets either.
3. Set the variable `FEATURE_MAIL` to `1` and promote again: everyone who joins
   gets the welcome.
4. Switch off *Delivered by Clerk* on Clerk's *Verification code* template, and
   the site sends the codes too, to everyone. Switching it on again hands them
   back at once, with no release.

`CLOUDFLARE_API_TOKEN` has to be allowed to edit Workers Scripts, Workers R2
Storage and the zone's Workers Routes, beside Pages: Cloudflare's *Edit
Cloudflare Workers* token template with *Cloudflare Pages: Edit* added. The
promote makes the picture bucket (`wingfoil-pictures`), the database and the
address itself. While `VITE_MARKET_API_URL` is unset there is no API, and a
promote says so in a notice; with it set and anything else missing, the promote
stops before the site changes.

The app's alerts and Gust are parts of the API too, off until their variables
are `1`: `FEATURE_ALERTS` (with the `ALERTS_ADMIN_TOKEN` secret), and
`FEATURE_GUST` (with the `ANTHROPIC_API_KEY` secret and the
`COMPANION_MONTHLY_BUDGET_USD` variable).

### Opening wingfoiler.co.uk

The site has a second name for riders in the UK (`site/shared/brand.ts`): the
same build, deployment, data and API, with the name, the logo and the words for
where it is chosen by the address. On staging, `?brand=uk` shows it. *Actions → UK preview → Run workflow* builds
the whole of it from main, with Britain's spots (`VITE_FEATURE_BRITAIN`) and a
forecast fetched there and then for all of them, and puts it at `uk.` on the
Pages project's own address. It touches neither staging, production nor the
data they read, and its forecast ages until it is run again. To open the site:

1. **The address**: add `wingfoiler.co.uk` (and `www.`) as custom domains of
   the same Pages project. Until step 3 its pages are kept out of search.
2. **What it may read**: add `https://wingfoiler.co.uk` to the data bucket's
   CORS rule (`force5/deploy/r2-cors.example.json`), and set the repository
   variable `PRODUCTION_SITE_URL_UK` to it, so that the API answers it too.
3. **Search**: set `VITE_SITE_UK` to `1`. From the next release each page names
   its twin on the other address (`hreflang`) and keeps itself as its canonical,
   so the two are read as one site for two countries, not as copies. Set it with
   `PRODUCTION_SITE_URL_UK`, so that one release carries both.
4. **Britain's spots**, on both addresses: the forecast jobs already fetch them
   (`FORCE5_SPOTS_FILE` in `force5/Dockerfile`) and copy their satellite pictures
   to the data host (`scripts/satellite/README.md`). Set `VITE_FEATURE_BRITAIN` to `1`.
5. **Signing in**, once accounts are open there: Clerk shares one sign-in
   between two domains only as a paid "satellite domain". It is not set up. Until
   it is, Sign in on wingfoiler.co.uk leads to the same page of wingfoil.ie and
   opens it there (`shared/web/signedIn.ts`).

### Switching on the community and the marketplace

Both are built and off. They share the API and one set of accounts, so all but
the last step is done once for the two:

1. **The API**, as above.
2. **The team**: `SITE_STAFF` names it. Reports go to the staff bell, and a
   reported listing to the Reports tab and by email to `VITE_CONTACT_EMAIL`, so
   set it before anyone else is let in. An id is on the person's page in the
   Clerk dashboard, once they have signed in.
3. **The site**: these repository *variables* (they end up in the public
   JavaScript, so they are not secrets), read by the nightly's site build:

   | Name | Example |
   | --- | --- |
   | `VITE_CLERK_PUBLISHABLE_KEY` | `pk_live_...` |
   | `VITE_MARKET_API_URL` | `https://api.wingfoil.ie` |
   | `VITE_FEATURE_COMMUNITY` | `1` |
   | `VITE_FEATURE_MARKET` | `1` |
   | `VITE_FEATURE_COMMENTS` | `1`, for the comments on spots and everything else that takes them |
   | `VITE_FEATURE_LOST_FOUND` | `1`, for lost and found |
   | `VITE_FEATURE_EVENTS` | `1`, for events on the map |
   | `VITE_FEATURE_SESSIONS` | `1`, for riders' activities, profiles and leaderboards |
   | `VITE_FEATURE_POINTS` | `1`, for what riders earn for helping: ratings, upvotes, levels and their pages |
   | `VITE_SITE_OWNER` | the name of who runs the site, for /privacy and /terms |
   | `VITE_CONTACT_EMAIL` | `hello@example.com`, for /privacy and /support |

   The last two are worth setting before any section is on: the pages say only
   "one person, in Ireland" without them. They are never written in the
   repository. A build with a section on fails if the key, the address, the
   name or the email is missing. The next nightly
   carries the change, and it reaches riders by a release and a promote like any
   other. The same variables switch the sections on in the API, which the same
   promote deploys. To switch one off, unset its variable and ship another.

Staging and production run the same build, so both name the one API, and it
answers production's site only: on staging the sections show, and nobody can
sign in.

The workflows use GitHub-hosted runners only, including `ubuntu-24.04-arm` for
the forecast image's arm64 build: a public repository must never run
pull-request code on the self-hosted Mac.
