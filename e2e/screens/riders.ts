import type { APIRequestContext } from "@playwright/test";
import { AOIFE, CIAN, STAFF } from "../community/people";
import { expect } from "../market/fixtures";
import { photo } from "../market/photos";

/**
 * Riders, and what they do on the site: events, lost and found, comments and
 * their sessions. Their names and words are as long as the site lets them be,
 * beside short ones, since the long ones are what a layout breaks on.
 */
const NAMES: Record<string, string> = {
  [AOIFE]: "Aoife Ní Mhaoldomhnaigh-Fitzgerald",
  [CIAN]: "Cian",
  [STAFF]: "Sorcha",
  oisin: "Oisín the Wind Chaser of Rosses Point",
  niamh: "Niamh",
  tadhg: "Tadhg_with_one_very_long_nickname_here",
  grainne: "Gráinne O’Shaughnessy",
};
const DAY = 86400000;
const ago = (days: number) =>
  new Date(Date.now() - days * DAY).toISOString().slice(0, 10);

/** Reaches off Dollymount, further out each time: a route as a watch has it. */
const lines = (seed: number) =>
  Array.from({ length: 8 }, (_, leg) => ({
    band: leg % 3,
    points: Array.from({ length: 12 }, (_, i) => {
      const along = leg % 2 ? 11 - i : i;
      return [
        -6.14 + along * 0.0022 + seed * 0.0004,
        53.352 + leg * 0.0011 + Math.sin(i / 3 + seed) * 0.0006,
      ];
    }),
  }));

export async function makeRiders(request: APIRequestContext) {
  const send = async (
    who: string,
    method: "post" | "put",
    path: string,
    data?: unknown,
  ) => {
    const reply = await request[method](path, {
      headers: { Authorization: `Bearer dev:${who}` },
      data: data ?? {},
    });
    expect(reply.ok(), `${who} ${method} ${path}: ${await reply.text()}`).toBe(
      true,
    );
    return reply.status() === 204 ? null : reply.json();
  };
  for (const [who, displayName] of Object.entries(NAMES)) {
    await send(who, "put", "/api/me", { displayName, county: "Dublin" });
  }

  /* ---- events, on the sample forecast's own days ---- */
  const upload = async (who: string, where: string, frame: number) => {
    const body = photo(frame);
    const grant = await send(who, "post", `/api/${where}/uploads`, {
      contentType: "image/png",
      byteLength: body.byteLength,
    });
    await request.put(grant.uploadUrl, {
      headers: { "Content-Type": "image/png" },
      data: body,
    });
    return grant.key as string;
  };
  const day = "2026-09-13";
  const event = await send(CIAN, "post", "/api/events", {
    kind: "lesson",
    title: "Women’s downwinder and beginners’ demo day at Dollymount",
    spotId: "dollymount",
    day,
    from: "12:00",
    to: "16:30",
    by: "The North Bull Island Wing Foiling Club",
    details:
      "Meet at the causeway end. Boards, wings and wetsuits are there to borrow; bring a towel and something warm.\nhttps://example.com/a-link-that-goes-on-and-on-without-a-single-space-in-it",
    photoKey: await upload(CIAN, "events", 0),
  });
  for (const who of ["oisin", "niamh", "tadhg"])
    await send(who, "put", `/api/events/${event.id}/going`);
  for (const [title, spotId, kind] of [
    ["Beach clean", "dollymount", "cleanup"],
    ["Autumn race", "brandon", "race"],
  ])
    await send("niamh", "post", "/api/events", {
      kind,
      title,
      spotId,
      day,
      from: "13:00",
      to: "15:00",
      by: null,
      details: "",
      photoKey: null,
    });

  /* ---- lost and found ---- */
  const found = await send(AOIFE, "post", "/api/lost-found", {
    kind: "found",
    item: "electronics",
    spotId: "dollymount",
    from: ago(2),
    to: ago(2),
    hidden: true,
    details:
      "A watch with a cracked strap, on the rocks by the second shelter. It is still recording.",
    photoKey: await upload(AOIFE, "lost-found", 1),
  });
  for (const [who, message] of [
    ["oisin", "Black, a blue strap that is cracked near the buckle."],
    ["niamh", "Is it silver?"],
  ])
    await send(who, "post", `/api/lost-found/${found.id}/answers`, {
      message,
      email: `${who}@example.com`,
    });
  await send("tadhg", "post", "/api/lost-found", {
    kind: "lost",
    item: "electronics",
    spotId: "dollymount",
    from: ago(6),
    to: ago(1),
    hidden: false,
    details: "My watch came off somewhere on the way in.",
    photoKey: null,
  });
  await send("grainne", "post", "/api/lost-found", {
    kind: "lost",
    item: "clothing",
    spotId: "brandon",
    from: ago(40),
    to: ago(9),
    hidden: false,
    details:
      "A 5/4 wetsuit, medium-tall, left over the wall at the car park. There is a name inside the collar and a repair on the left knee.",
    photoKey: await upload("grainne", "lost-found", 2),
  });

  /* ---- comments on a spot ---- */
  for (const [who, body] of [
    ["niamh", "Lovely today."],
    [
      "oisin",
      "The slip is covered in weed at the bottom, so wear boots. Parking is tight after eleven at a weekend, and the gate at the far end is shut at sunset.\n\nhttps://example.com/another-link-with-no-space-in-it-that-has-to-break-somewhere-or-it-runs-out",
    ],
    [AOIFE, "Thanks both."],
  ])
    await send(who, "post", "/api/comments/spots/brandon", { body });

  /* ---- sessions ---- */
  let shared = "";
  const riders = [AOIFE, "oisin", CIAN, "tadhg", "niamh", "grainne"];
  for (const [r, who] of riders.entries())
    for (let n = 0; n < (who === AOIFE ? 14 : 2); n++) {
      const onMap = n === 0 && r < 3;
      const saved = await send(who, "post", "/api/sessions", {
        day: ago(n * 13 + r),
        km: 18.4 + ((n * 7 + r * 3) % 20),
        minutes: 95 + n * 4,
        topKnots: 19.3 + ((n * 5 + r) % 9),
        jibes: (n * 11 + r * 4) % 40,
        published: n % 4 !== 3,
        onMap,
        lines: lines(n + r * 3),
      });
      if (onMap && !shared) shared = saved.id;
    }

  /* ---- the months that are over, won, and news to Oisín alone ---- */
  await send("oisin", "post", "/api/sessions", {
    day: ago(45),
    km: 9,
    minutes: 50,
    topKnots: 31.2,
    jibes: 3,
    published: true,
    onMap: false,
    lines: lines(40),
  });
  await send(AOIFE, "post", `/api/e2e/awards?from=${ago(210).slice(0, 7)}`);
  for (const who of Object.keys(NAMES).filter((who) => who !== "oisin"))
    await send(who, "post", "/api/sessions/awards/seen");
  const mine = await request.get("/api/sessions/mine", {
    headers: { Authorization: `Bearer dev:${AOIFE}` },
  });
  const award = (await mine.json()).awards[0].id as string;

  /* ---- friends ---- */
  for (const [who, friend] of [
    [AOIFE, "oisin"],
    ["oisin", AOIFE],
    [AOIFE, "niamh"],
    [AOIFE, "tadhg"],
    [CIAN, AOIFE],
    ["grainne", AOIFE],
  ])
    await send(who, "put", `/api/friends/riders/${friend}`);
  return {
    event: event.id as string,
    report: found.id as string,
    shared,
    award,
  };
}
