# The live tests

```sh
npm run test:live
npx playwright test -c playwright.live.config.ts leaving   # one file, on the last build
```

The whole site as Cloudflare runs it, on one computer, used by many members at
once. It takes about a minute, builds what it needs, and touches nothing outside
the machine.

## What is real

- The site's production build, served by its Pages Worker at
  `https://wingfoil.test`.
- The API Worker at `https://api.wingfoil.test`, built from the same source
  and settings as a release, with its limits on.
- The database, the picture store and the timer that sends alerts, in
  Cloudflare's own runtime (miniflare): an open-source program from npm that
  runs here, with no account, no key and nothing asked of Cloudflare. They are kept on disk, so a test can
  restart everything (`world.restart()`) and see what lasted.
- Members' browsers: Chromium, one for each member, some of them phones.

## What stands in

`e2e/live/outside.ts` answers for what is not ours: the sign-in service (its
keys, tokens and events signed with them), the service that takes the site's
emails, phone notifications, and the map of the coast. What is emailed is in
`world.outside.emails`, and `emailIsDown` has none of it taken. An address it does not know fails the test.

Not covered, and worth a look on the live site after a change to them: the
sign-in service's own screens, an email arriving and how a mail program draws
it, a notification arriving on a phone, a watch on a
wrist, and Gust's answers.

## What is checked

- `crowd.spec.ts`: thirty members over a weekend. Events, who is going, photos,
  comments, threads, replies, reactions, the bell, search, the market, lost and
  found, rides, leaderboards and friends, then the same after a restart and two days on.
- `leaving.spec.ts`: what members take back, a deleted account, what the team
  takes down, deleted words that must be read nowhere again, forged sign-ins, a linked watch, alerts.
- `mentions.spec.ts`: what an @ in a comment links to, for each reader, and what
  it says once the thing is deleted or its owner has left.
- `awards.spec.ts`: a month and a year that are won, from the timer that picks
  the winners to the badge, its link and its picture, and what takes one away.
- `emails.spec.ts`: every email, what sets it off and where its links lead. The
  welcome and the sign-in code; a first ad published, its seller contacted, and
  the report of it that the team settles; a webcam video and the points for it.
- `friends.spec.ts`: two riders who find each other by email and by link, and
  what each sees of the other on an event, a spot and the leaderboards.
- `notifications.spec.ts`: a reply, and an event at a favourite spot, told to a
  phone: turned on in Settings, sealed by the API, opened as the browser would
  (`phone.ts`) and shown by the site's own worker. Comments there, which are
  never sent, and a favourite that is the same on a phone and a laptop.
- `journeys.spec.ts`: the main journeys in real browsers, a video sent from a
  phone among them.

After every test that passes, `soundness` in `fixtures.ts` looks the world over:
the database agrees with itself, every picture it names is in the store and no
other is, and neither Worker logged an error.

## Adding to it

Each test has a world of its own, so nothing has to be cleaned up and tests run
beside each other. `crowd.member("aoife")` is a member over HTTP and
`as("aoife")` the same member in a browser. `world.daysPass(2)` makes everything
stored two days older. A picture sent and left unused goes in `abandoned`.
