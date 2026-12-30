import { OPENFREEMAP } from "../../force5/src/chartStyle";
import { AOIFE, CIAN, STAFF } from "../community/people";
import { memberOver, type ThreadRef } from "../community/fixtures";
import { BUYER, expect, makeBaseline } from "../market/fixtures";
import { test as setup } from "@playwright/test";
import { makeRiders } from "./riders";
import { saveWorld } from "./world";

/** The marketplace and the community as a rider would find them: in use. */
setup("make the world the screens show", async ({ request, browser }) => {
  setup.setTimeout(120000);
  const market = await makeBaseline(request);

  const aoife = memberOver(request, AOIFE);
  const cian = memberOver(request, CIAN);
  const fionn = memberOver(request, BUYER);
  // A report goes to whoever is staff when it is made, so she is one by then.
  await memberOver(request, STAFF).arrive();

  await cian.startThread(
    "off-topic",
    "Wetsuit boots that last more than one winter?",
    "Mine are done after a season of slipways. What is everyone wearing?",
  );
  await fionn.startThread(
    "boards",
    "Volume for a first board",
    "Eighty kilos, a year of kitesurfing behind me. Is 95 litres enough?",
  );
  const locked = await aoife.startThread(
    "spots-and-conditions",
    "Parking at the north slip",
    "The gate is shut at six from this week, so bring the car round first.",
  );
  await cian.reply(locked, "Thanks, that saved me a walk.");

  // One member has said where they ride, and on what.
  const saved = await request.put("/api/me", {
    headers: { Authorization: `Bearer dev:${CIAN}` },
    data: {
      displayName: CIAN,
      county: "Dublin",
      bio: "Dollymount most evenings, Sandymount when it is west.",
      homeSpot: "dollymount",
      wings: "4 and 5 m",
      board: "90 litres",
      foil: "1300 front wing",
    },
  });
  expect(saved.status(), "a profile with a home spot").toBe(200);

  // The busy one, on a spot: posted whole, since `startThread` names no spot.
  const posted = await request.post(
    "/api/community/channels/spots-and-conditions/threads",
    {
      headers: { Authorization: `Bearer dev:${AOIFE}` },
      data: {
        title: "Dollymount on a north-easterly",
        body: "Is the causeway end rideable at low water? It looks shallow on the map, and I have a 90 cm mast.",
        spotId: "dollymount",
      },
    },
  );
  expect(posted.status(), "a thread on a spot").toBe(201);
  const { id, slug, title } = await posted.json();
  const thread: ThreadRef = {
    id,
    slug,
    title,
    path: `/community/t/${id}/${slug}`,
  };
  const shore = await cian.reply(
    thread,
    "Rideable, but mind the mussel beds on the way out.",
    "I would wait for an hour either side of low.",
    "<@dev_aoife> there is more room at the Bull Wall end if the wind has any east in it.",
  );
  await aoife.reply(thread, "Perfect, thank you. Saturday it is.");
  const answer = await request.post(
    `/api/community/threads/${thread.id}/messages`,
    {
      headers: { Authorization: `Bearer dev:${CIAN}` },
      data: { body: "See you there.", replyToId: shore },
    },
  );
  expect(answer.status(), "a reply to one message").toBe(201);
  await fionn.reply(
    thread,
    "I will be there from eleven if anyone wants company.",
  );

  const lock = await request.post(`/api/community/threads/${locked.id}/lock`, {
    headers: { Authorization: `Bearer dev:${STAFF}` },
    data: { reason: "The gate is open again." },
  });
  expect(lock.ok(), "the staff lock a thread").toBe(true);

  // Last: it gives the riders their long names, for the threads above too.
  const riders = await makeRiders(request);

  // Asked in a browser, since that is what has to reach it.
  const page = await browser.newPage();
  const basemap = await page
    .goto(`${OPENFREEMAP}/planet`, { timeout: 15000 })
    .then((reply) => reply?.ok() ?? false)
    .catch(() => false);
  await page.close();

  saveWorld({ market, thread, locked, basemap, ...riders });
});
