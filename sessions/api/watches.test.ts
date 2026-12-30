import { describe, expect, it } from "vitest";
import { createApp } from "../../market/api/src/app";
import { devVerifier } from "../../market/api/src/auth";
import { memoryRepo } from "../../market/api/src/repo-memory";
import type { Storage } from "../../market/api/src/storage";
import { memoryRepo as memoryCommunityRepo } from "../../community/api/repo-memory";
import { devIdentity } from "../../site/api/identity";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import { metresBetween } from "../shared/track";
import type { LinkedWatch, RiderSessions, SessionTrack } from "../shared/types";
import {
  CHARACTERS,
  type RideAnswer,
  type RidePart,
  type WatchCode,
} from "../shared/watch";
import { memorySessionsRepo } from "./repo-memory";

const NOW = Date.parse("2026-12-30T18:00:00Z");
const RIDE = Date.parse("2026-12-30T13:00:00Z") / 1000;
const BEACH = { lat: 53.355, lon: -6.13 };

/** Half an hour out from the beach and back, as the watch writes it down. */
function parts(of = 3, seconds = 1800): RidePart[] {
  const at = (i: number) => {
    const out = Math.min(i, seconds - i);
    return [
      Math.round((BEACH.lat - out * 0.00003) * 1e6),
      Math.round((BEACH.lon + out * 0.00008) * 1e6),
    ];
  };
  const two = (n: number) =>
    CHARACTERS[(n + 2048) >> 6] + CHARACTERS[(n + 2048) & 63];
  const each = seconds / of;
  return Array.from({ length: of }, (_, part) => {
    const from = part * each;
    let rest = "";
    for (let i = from + 1; i < from + each; i++) {
      const [a, b] = [at(i - 1), at(i)];
      rest += CHARACTERS[1] + two(b[0] - a[0]) + two(b[1] - a[1]);
    }
    const [lat, lon] = at(from);
    return { ride: RIDE, part, of, stretches: [[from, lat, lon, rest]] };
  });
}

function harness() {
  const users = memoryUsersRepo();
  let t = NOW;
  const now = () => new Date(t);
  const app = createApp({
    repo: memoryRepo(users),
    community: memoryCommunityRepo(users),
    sessions: {
      repo: memorySessionsRepo(users, now),
      limiter: { take: () => {} },
      now,
    },
    people: { users, identity: devIdentity() },
    storage: {} as Storage,
    verify: devVerifier(),
    storagePrefix: "market",
    corsOrigins: "*",
    authMode: "dev",
  });
  const call = (
    method: string,
    path: string,
    by: { user?: string; secret?: string } = {},
    body?: unknown,
  ) =>
    app.request(`/api/sessions${path}`, {
      method,
      headers: {
        ...(by.user ? { Authorization: `Bearer dev:${by.user}` } : {}),
        ...(by.secret ? { "Watch-Secret": by.secret } : {}),
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const read = async <T>(...args: Parameters<typeof call>) => {
    const res = await call(...args);
    expect(res.status).toBe(200);
    return (await res.json()) as T;
  };
  return {
    call,
    read,
    users,
    later: (ms: number) => void (t += ms),
    ask: () => read<WatchCode>("POST", "/watches"),
    async linked(user: string) {
      const { code, secret } = await read<WatchCode>("POST", "/watches");
      expect(
        (await call("POST", "/watches/link", { user }, { code })).status,
      ).toBe(204);
      return secret;
    },
    send: (secret: string, part: RidePart) =>
      read<RideAnswer>("POST", "/watches/rides", { secret }, part),
    mine: async (user: string) =>
      (await read<RiderSessions>("GET", "/mine", { user })).sessions,
  };
}

describe("linking a watch", () => {
  it("is done by typing the code it shows, once", async () => {
    const t = harness();
    const { code, secret } = await t.ask();
    expect(code).toMatch(/^[2-9A-HJKMNP-TV-Z]{6}$/);
    const linked = () => t.read("GET", "/watches/linked", { secret });
    expect(await linked()).toEqual({ linked: false });
    const typed = {
      code: `${code.slice(0, 3)} ${code.slice(3)}`.toLowerCase(),
    };
    const link = (user?: string) =>
      t.call("POST", "/watches/link", { user }, typed);
    expect((await link()).status).toBe(401);
    expect((await link("aoife")).status).toBe(204);
    expect(await linked()).toEqual({ linked: true });
    expect((await link("cian")).status).toBe(404);
  });

  it("is too late after a quarter of an hour", async () => {
    const t = harness();
    const { code } = await t.ask();
    t.later(15 * 60 * 1000);
    expect(
      (await t.call("POST", "/watches/link", { user: "aoife" }, { code }))
        .status,
    ).toBe(404);
  });

  it("is undone by its rider alone, and the watch is told", async () => {
    const t = harness();
    const secret = await t.linked("aoife");
    const list = (user: string) =>
      t.read<LinkedWatch[]>("GET", "/watches", { user });
    const [watch] = await list("aoife");
    expect(watch.linked).toBe("2026-12-30");
    expect(await list("cian")).toEqual([]);
    await t.call("DELETE", `/watches/${watch.id}`, { user: "cian" });
    expect(await list("aoife")).toHaveLength(1);
    await t.call("DELETE", `/watches/${watch.id}`, { user: "aoife" });
    expect(await list("aoife")).toEqual([]);
    const [part] = parts();
    for (const res of [
      await t.call("GET", "/watches/linked", { secret }),
      await t.call("POST", "/watches/rides", { secret }, part),
    ])
      expect(res.status).toBe(401);
  });
});

describe("a ride from a watch", () => {
  it("is saved once all of it is in, private, without its ends", async () => {
    const t = harness();
    const secret = await t.linked("aoife");
    const [a, b, c] = parts();
    expect(await t.send(secret, a)).toEqual({ next: 1, saved: false });
    expect(await t.send(secret, b)).toEqual({ next: 2, saved: false });
    expect(await t.mine("aoife")).toEqual([]);
    expect(await t.send(secret, c)).toEqual({ next: null, saved: true });

    const [session] = await t.mine("aoife");
    expect(session).toMatchObject({
      day: "2026-12-30",
      minutes: 30,
      published: false,
      until: null,
    });
    // 6.3 m a second.
    expect(session.km).toBeCloseTo(11.3, 0);
    expect(session.topKnots).toBeCloseTo(12.2, 0);
    const { lines } = await t.read<SessionTrack>(
      "GET",
      `/${session.id}/track`,
      { user: "aoife" },
    );
    for (const [lon, lat] of lines.flatMap((line) => line.points))
      expect(
        metresBetween({ ...BEACH, time: 0 }, { lat, lon, time: 0 }),
      ).toBeGreaterThan(200);
  });

  it("is asked for again from the start when its parts were lost, and saved once", async () => {
    const t = harness();
    const secret = await t.linked("aoife");
    const all = parts();
    await t.send(secret, all[0]);
    t.later(2 * 3600 * 1000);
    expect(await t.send(secret, all[1])).toEqual({ next: 0, saved: false });
    expect(await t.send(secret, all[0])).toEqual({ next: 2, saved: false });
    expect((await t.send(secret, all[2])).saved).toBe(true);
    // The answer never reached the watch, which sends the last part again.
    expect(await t.send(secret, all[2])).toEqual({ next: 0, saved: false });
    await t.send(secret, all[0]);
    expect(await t.send(secret, all[1])).toEqual({ next: null, saved: true });
    expect(await t.mine("aoife")).toHaveLength(1);
  });

  it("is let go of when nothing is left of it, or it was no ride", async () => {
    const t = harness();
    const secret = await t.linked("aoife");
    const [short] = parts(1, 20);
    expect(await t.send(secret, short)).toEqual({ next: null, saved: false });
    expect(await t.mine("aoife")).toEqual([]);
  });

  it("is refused before the code is typed, when it is not one, and from a suspended rider", async () => {
    const t = harness();
    const [part] = parts();
    const { secret } = await t.ask();
    const send = (by: string, body: unknown) =>
      t.call("POST", "/watches/rides", { secret: by }, body);
    expect((await send(secret, part)).status).toBe(401);
    expect((await send("nobody", part)).status).toBe(401);
    const linked = await t.linked("aoife");
    for (const bad of [
      { ...part, part: 3 },
      { ...part, stretches: [[0, 53e6, -6e6, "abc"]] },
      { ...part, stretches: [[0, 53e6, -6e6, "ab!de"]] },
      { ...part, ride: RIDE + 3 * 24 * 3600 },
    ])
      expect((await send(linked, bad)).status).toBe(400);
    await t.users.setSuspendedUntil(
      "dev_aoife",
      new Date("2099-01-01T00:00:00Z"),
    );
    expect((await send(linked, part)).status).toBe(403);
  });
});
