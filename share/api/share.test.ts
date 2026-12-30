import { describe, expect, it } from "vitest";
import type { MapEvent } from "../../events/shared/types";
import type { Report } from "../../lostfound/shared/types";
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
    });
    for (const [path, status] of [
      [`/share/spot/dollymount.png?day=${TODAY}`, 200],
      ["/share/spot/dollymount.png", 200],
      [`/share/event/${EVENT.id}.png`, 200],
      [`/share/lost-found/${REPORT.id}.png`, 200],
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

  it("have no address in common with the source beside them", () => {
    expect(isPicturePath("/share/shared/links.ts")).toBe(false);
    expect(isPicturePath("/share/spot/keel.png")).toBe(true);
  });
});
