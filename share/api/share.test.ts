import { describe, expect, it } from "vitest";
import type { MapEvent } from "../../events/shared/types";
import type { Report } from "../../lostfound/shared/types";
import type { SharedAward, SharedSession } from "../../sessions/shared/types";
import { FIXTURE_NOW, fixtureSource } from "../../mcp/api/testing";
import { isPicturePath, pictureResponse, shareHead } from "./share";

const NOW = FIXTURE_NOW - 12 * 3600000;
const TODAY = "2026-09-16";
const EVENT: MapEvent = {
  id: "0123456789abcdef",
  kind: "lesson",
  title: "Lessons for $1 & up",
  spotId: "dollymount",
  spotName: "Dollymount",
  day: "2027-01-09",
  from: "11:00",
  to: "14:00",
  by: "Halo",
  details: "Bring a wetsuit.\n\nWe have wings.",
  photoUrl: null,
  photos: [],
  going: 0,
  iAmGoing: false,
  mine: false,
};
/** A find whose details are kept back, as the API gives it to anyone. */
const REPORT: Report = {
  id: "0123456789abcdeg",
  kind: "found",
  item: "wing",
  spotId: "dollymount",
  spotName: "Dollymount",
  from: "2026-09-14",
  to: "2026-09-14",
  hidden: true,
  details: null,
  photoUrl: null,
  createdAt: "2026-09-14T12:00:00Z",
  mine: false,
  answered: false,
};

const ACTIVITY: SharedSession = {
  id: "0123456789abcdeh",
  day: "2026-09-15",
  km: 14.93,
  minutes: 40,
  topKnots: 20.8,
  jibes: 0,
  spotId: "dollymount",
  spotName: "Dollymount",
  until: "2026-09-16T12:00:00Z",
  published: false,
  sketch: "",
  name: "aoife",
  rider: null,
  at: [-6.12, 53.35],
  mine: false,
};
const AWARD: SharedAward = {
  id: "0123456789abcdei",
  board: "distance",
  period: "2026-08",
  value: 318.46,
  name: "aoife",
  face: 3,
};
const TRACK = {
  lines: [
    {
      band: 2,
      points: [
        [-6.12, 53.35],
        [-6.11, 53.34],
      ],
    },
  ],
};

function deps(answers: Record<string, unknown> = {}) {
  const asked: { url: string; init?: RequestInit }[] = [];
  return {
    asked,
    source: fixtureSource(),
    api: "https://api.test",
    now: () => NOW,
    fetch: (async (url: string, init?: RequestInit) => {
      asked.push({ url, init });
      const body = answers[new URL(url).pathname];
      return body
        ? Response.json(body)
        : new Response("Not found", { status: 404 });
    }) as typeof fetch,
  };
}
const at = (path: string) => new URL(path, "https://staging.test");

describe("what a chat is told of a link", () => {
  it("is the day's wind, for a day at a spot", async () => {
    const head = await shareHead(at(`/spot/dollymount?day=${TODAY}`), deps());
    expect(head).toMatchObject({
      title: "Dollymount, Wednesday 16 September | wingfoil.ie",
      url: `https://wingfoil.ie/spot/dollymount?day=${TODAY}`,
      image: `https://staging.test/share/spot/dollymount.png?day=${TODAY}`,
    });
    expect(head?.description).toMatch(/^Wind \d+( to \d+)? kn [NESW]+/);
  });

  it("is the spot's own words with its week, for a spot or a day gone by", async () => {
    for (const path of [
      "/spot/dollymount",
      "/spot/dollymount?day=2026-09-15",
      "/spot/dollymount?day=2027-09-15",
      "/spot/dollymount?day=soon",
    ])
      expect(await shareHead(at(path), deps())).toEqual({
        image: "https://staging.test/share/spot/dollymount.png",
      });
    expect(await shareHead(at("/spot/nowhere"), deps())).toBeNull();
    expect(await shareHead(at("/stars"), deps())).toBeNull();
  });

  it("is the event, with its picture where it has one", async () => {
    const path = `/api/events/${EVENT.id}`;
    const link = at(`/event/${EVENT.id}`);
    expect(await shareHead(link, deps({ [path]: EVENT }))).toEqual({
      title: "Lessons for $1 & up",
      description:
        "Saturday 9 January 2027, 11:00 to 14:00, Dollymount. Bring a wetsuit. We have wings.",
      url: `https://wingfoil.ie/event/${EVENT.id}`,
      image: `https://staging.test/share/event/${EVENT.id}.png`,
    });
    const photoUrl = "https://img.test/a.webp";
    expect(
      await shareHead(link, deps({ [path]: { ...EVENT, photoUrl } })),
    ).toMatchObject({ image: photoUrl });
    expect(await shareHead(link, deps())).toBeNull();
    expect(await shareHead(link, { ...deps(), api: null })).toBeNull();
  });

  it("has the wind in an event's own hours, once its day has a forecast", async () => {
    const path = `/api/events/${EVENT.id}`;
    const link = at(`/event/${EVENT.id}`);
    const said = async (event: MapEvent) =>
      (await shareHead(link, deps({ [path]: event })))?.description;
    expect(await said({ ...EVENT, day: TODAY })).toMatch(
      /^Wednesday 16 September, 11:00 to 14:00, Dollymount\. Wind \d+( to \d+)? kn [NESW]+.*\. Bring a wetsuit/,
    );
    // Over, or in the dark: when and where alone.
    for (const event of [
      { ...EVENT, day: "2026-09-15" },
      { ...EVENT, day: TODAY, from: "22:00", to: "23:00" },
    ])
      expect(await said(event)).not.toContain("Wind");
  });

  it("is an activity while it is on the map, and nothing of any other", async () => {
    const link = at(`/activity/${ACTIVITY.id}`);
    const onMap = deps({ "/api/sessions": { sessions: [ACTIVITY] } });
    expect(await shareHead(link, onMap)).toEqual({
      title: "aoife’s activity at Dollymount",
      description: "Tuesday 15 September. 14.9 km, 40 min, top 20.8 kn.",
      url: `https://wingfoil.ie/activity/${ACTIVITY.id}`,
      image: `https://staging.test/share/activity/${ACTIVITY.id}.png`,
    });
    expect(onMap.asked[0].init).not.toHaveProperty("headers");
    expect(onMap.asked[0].init).not.toHaveProperty("credentials");

    const offMap = deps({
      "/api/sessions": { sessions: [] },
      [`/api/sessions/${ACTIVITY.id}/track`]: TRACK,
    });
    expect(await shareHead(link, offMap)).toBeNull();
    const picture = at(`/share/activity/${ACTIVITY.id}.png`);
    expect((await pictureResponse(picture, offMap)).status).toBe(404);
    // Taken off between the one answer and the other.
    expect((await pictureResponse(picture, onMap)).status).toBe(404);
  });

  it("is an award, for as long as its rider has it", async () => {
    const link = at(`/award/${AWARD.id}`);
    const won = deps({ [`/api/sessions/awards/${AWARD.id}`]: AWARD });
    expect(await shareHead(link, won)).toMatchObject({
      title: expect.stringContaining("aoife"),
      description: expect.stringMatching(/^August 2026\. 318(\.5)? km\.$/),
      url: `https://wingfoil.ie/award/${AWARD.id}`,
      image: `https://staging.test/share/award/${AWARD.id}.png`,
    });
    expect(won.asked[0].init).not.toHaveProperty("headers");
    expect(await shareHead(link, deps())).toBeNull();
  });

  it("asks for a lost thing as nobody, and says nothing that is kept back", async () => {
    const reading = deps({ [`/api/lost-found/${REPORT.id}`]: REPORT });
    const link = at(`/lost-and-found/${REPORT.id}`);
    expect(await shareHead(link, reading)).toEqual({
      title: "Wing found at Dollymount",
      description: "Dollymount, 14 September",
      url: `https://wingfoil.ie/lost-and-found/${REPORT.id}`,
      image: `https://staging.test/share/lost-found/${REPORT.id}.png`,
    });
    expect(reading.asked[0].init).not.toHaveProperty("headers");
    expect(reading.asked[0].init).not.toHaveProperty("credentials");
  });
});

describe("the pictures", () => {
  it("are PNGs, or a 404 where there is nothing to draw", async () => {
    const all = deps({
      [`/api/events/${EVENT.id}`]: EVENT,
      [`/api/lost-found/${REPORT.id}`]: REPORT,
      "/api/sessions": { sessions: [ACTIVITY] },
      [`/api/sessions/${ACTIVITY.id}/track`]: TRACK,
      [`/api/sessions/awards/${AWARD.id}`]: AWARD,
    });
    for (const [path, status] of [
      [`/share/spot/dollymount.png?day=${TODAY}`, 200],
      ["/share/spot/dollymount.png", 200],
      [`/share/event/${EVENT.id}.png`, 200],
      [`/share/lost-found/${REPORT.id}.png`, 200],
      [`/share/activity/${ACTIVITY.id}.png`, 200],
      [`/share/award/${AWARD.id}.png`, 200],
      ["/share/award/gone.png", 404],
      ["/share/spot/nowhere.png", 404],
      ["/share/spot/%E0%A4%A.png", 404],
      ["/share/event/gone.png", 404],
    ] as const) {
      const answer = await pictureResponse(at(path), all);
      expect(answer.status, path).toBe(status);
      if (status === 200)
        expect(answer.headers.get("Content-Type")).toBe("image/png");
    }
  });

  it("are kept a while, but for an activity's and an award's, which can go at any time", async () => {
    const all = deps({
      "/api/sessions": { sessions: [ACTIVITY] },
      [`/api/sessions/${ACTIVITY.id}/track`]: TRACK,
      [`/api/sessions/awards/${AWARD.id}`]: AWARD,
    });
    const kept = async (path: string) =>
      (await pictureResponse(at(path), all)).headers.get("Cache-Control");
    expect(await kept("/share/spot/dollymount.png")).toContain("max-age");
    expect(await kept(`/share/activity/${ACTIVITY.id}.png`)).toBe("no-store");
    expect(await kept(`/share/award/${AWARD.id}.png`)).toBe("no-store");
  });

  it("have no address in common with the source beside them", () => {
    expect(isPicturePath("/share/shared/links.ts")).toBe(false);
    expect(isPicturePath("/share/spot/keel.png")).toBe(true);
  });
});
