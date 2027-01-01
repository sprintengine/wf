/**
 * What the live specs stand on: a world of their own, and its members. When a
 * test is over its world is looked over (`soundness`), whatever the test was
 * about: no Worker may have failed, the database has to agree with itself, and
 * the bucket has to hold the pictures and videos the database names and no
 * others.
 */
import {
  test as base,
  expect,
  type Page,
  type Request,
} from "@playwright/test";
import type { DatabaseSync } from "node:sqlite";
import { photo } from "../market/photos";
import { tokenFor } from "./outside";
import { API, SITE, World, textColumns } from "./world";

export const DEV_USER_KEY = "wingfoil:dev-user";
const KEY =
  /^(market|community|events|lost-found|videos)\/[\w-]+\/\w+\.(png|jpg|webp|mp4)$/;

export type Section = "market" | "community" | "events" | "lost-found";

export class Member {
  constructor(
    private readonly crowd: Crowd,
    readonly name: string,
  ) {}

  /** A request that has to be answered with `status`. */
  async ask<T = any>(
    status: number,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const reply = await this.crowd.world.call<T>(this.name, method, path, body);
    expect(
      reply.status,
      `${this.name} ${method} ${path}: ${JSON.stringify(reply.body)?.slice(0, 300)}`,
    ).toBe(status);
    return reply.body;
  }
  get = <T = any>(path: string) => this.ask<T>(200, "GET", path);

  /** Sends a picture as the page does: a slot, then the bytes to it. */
  async upload(section: Section, frame = 0): Promise<string> {
    const bytes = photo(frame);
    const slot = await this.ask(200, "POST", `/${section}/uploads`, {
      contentType: "image/png",
      byteLength: bytes.length,
    });
    const put = await this.crowd.world.fetch(slot.uploadUrl, {
      method: slot.method,
      headers: { Origin: SITE, ...slot.headers },
      body: bytes,
    });
    expect(put.status, `${this.name}'s picture for ${section}`).toBe(204);
    return slot.key;
  }

  thread = (channel: string, title: string, body: string, more = {}) =>
    this.ask(201, "POST", `/community/channels/${channel}/threads`, {
      title,
      body,
      ...more,
    });
  reply = (threadId: string, body: string, more = {}) =>
    this.ask(201, "POST", `/community/threads/${threadId}/messages`, {
      body,
      ...more,
    });
  comment = (on: string, body: string) =>
    this.ask(201, "POST", `/comments/${on}`, { body });
}

export class Crowd {
  constructor(readonly world: World) {}
  private readonly known = new Map<string, Member>();

  member(name: string): Member {
    let member = this.known.get(name);
    if (!member) this.known.set(name, (member = new Member(this, name)));
    return member;
  }
  /** A reader who is not signed in. */
  async read<T = any>(path: string, status = 200): Promise<T> {
    const reply = await this.world.call<T>(null, "GET", path);
    expect(reply.status, `GET ${path}`).toBe(status);
    return reply.body;
  }
}

/** A day from today in Ireland, YYYY-MM-DD. */
export const irishDay = (ahead = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin" }).format(
    Date.now() + ahead * 24 * 3600_000,
  );

/** Every picture the database names. */
export function namedPictures(db: DatabaseSync): string[] {
  return textColumns(db)
    .filter(({ column }) => /key$/.test(column))
    .flatMap(({ table, column }) =>
      (
        db.prepare(`select "${column}" as v from "${table}"`).all() as {
          v: string | null;
        }[]
      ).flatMap(({ v }) => (v && KEY.test(v) ? v : [])),
    )
    .sort();
}

/** Every place in the database that says any of these words. */
export function mentionsOf(db: DatabaseSync, words: string[]): string[] {
  return textColumns(db).flatMap(({ table, column }) =>
    (
      db.prepare(`select "${column}" as v from "${table}"`).all() as {
        v: string | null;
      }[]
    ).flatMap(({ v }) =>
      words
        .filter((word) => v?.toLowerCase().includes(word.toLowerCase()))
        .map((word) => `${table}.${column} says ${word}`),
    ),
  );
}

async function soundness(world: World, abandoned: readonly string[]) {
  const kept = await world.pictures();
  const db = await world.inspect((db) => ({
    integrity: db.prepare("pragma integrity_check").all(),
    broken: db.prepare("pragma foreign_key_check").all(),
    named: namedPictures(db),
  }));
  expect(db.integrity.map((row) => Object.values(row)[0])).toEqual(["ok"]);
  expect(db.broken, "rows that point at nothing").toEqual([]);
  expect(
    db.named.filter((key) => !kept.includes(key)),
    "pictures that are shown and are not there",
  ).toEqual([]);
  expect(
    kept.filter((key) => !db.named.includes(key) && !abandoned.includes(key)),
    "pictures nothing shows any more, still in the bucket",
  ).toEqual([]);
  expect(world.complaints, "what the Workers logged as errors").toEqual([]);
  expect(world.outside.refused, "addresses nothing here answers").toEqual([]);
}

export const test = base.extend<
  {
    crowd: Crowd;
    world: World;
    /** Pictures sent and never used: nothing on the site has a name for them. */
    abandoned: string[];
    /** A browser of their own, signed in as this member, or as nobody. */
    as: (name: string | null, phone?: boolean) => Promise<Page>;
  },
  { port: number }
>({
  port: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use, info) => use(8900 + info.parallelIndex),
    { scope: "worker" },
  ],
  // The site's two addresses, and the map's, are this machine's; no others are.
  // A proxy the machine goes out through has never heard of them.
  launchOptions: [
    async ({ port }, use) =>
      use({
        args: [
          "--no-proxy-server",
          "--ignore-certificate-errors",
          `--host-resolver-rules=MAP *:443 127.0.0.1:${port}`,
        ],
        env: Object.fromEntries(
          Object.entries(process.env).filter(
            (entry): entry is [string, string] =>
              entry[1] !== undefined && !/_proxy$/i.test(entry[0]),
          ),
        ),
      }),
    { scope: "worker" },
  ],
  // eslint-disable-next-line no-empty-pattern
  abandoned: async ({}, use) => use([]),
  world: async ({ port, abandoned }, use, info) => {
    const world = await World.start(port);
    await use(world);
    try {
      if (info.status === info.expectedStatus)
        await soundness(world, abandoned);
    } finally {
      await world.stop();
    }
  },
  crowd: async ({ world }, use) => use(new Crowd(world)),
  as: async ({ browser, world }, use) => {
    const troubles: string[] = [];
    const opened: { close(): Promise<void> }[] = [];
    await use(async (name, phone = false) => {
      const context = await browser.newContext({
        baseURL: SITE,
        ignoreHTTPSErrors: true,
        viewport: phone
          ? { width: 390, height: 844 }
          : { width: 1440, height: 1000 },
        isMobile: phone,
        hasTouch: phone,
      });
      opened.push(context);
      if (name !== null)
        // The build has no Clerk in it, whose sign-in is Clerk's own page. Its
        // stand-in's token is changed here for one signed as Clerk signs them.
        await context.addInitScript(
          ([key, who, token]) => {
            localStorage.setItem(key, who);
            const send = window.fetch.bind(window);
            window.fetch = (input, init) => {
              const headers = new Headers(init?.headers);
              if (headers.get("Authorization") !== `Bearer dev:${who}`)
                return send(input, init);
              headers.set("Authorization", `Bearer ${token}`);
              return send(input, { ...init, headers });
            };
          },
          [DEV_USER_KEY, name, tokenFor(name, SITE)] as const,
        );
      const page = await context.newPage();
      const who = name ?? "a reader";
      page.on("pageerror", (e) => troubles.push(`${who}: ${e.message}`));
      page.on("response", (r) => {
        if (r.status() >= 500 && [API, SITE].includes(new URL(r.url()).origin))
          troubles.push(`${who}: ${r.status()} from ${r.url()}`);
      });
      // Something they did that was refused, or never arrived: the page may say
      // so where a test is not looking.
      const answered = new Set<Request>();
      page.on("response", (r) => {
        answered.add(r.request());
        const { origin, pathname } = new URL(r.url());
        const method = r.request().method();
        if (r.status() >= 400 && r.status() < 500 && method !== "GET")
          if (origin === API)
            troubles.push(`${who}: ${r.status()} for ${method} ${pathname}`);
      });
      page.on("requestfailed", (r) => {
        const { origin, pathname } = new URL(r.url());
        // Chromium calls an answer whose body the page leaves unread aborted.
        if (origin === API && r.method() !== "GET" && !answered.has(r))
          troubles.push(
            `${who}: ${r.method()} ${pathname}, ${r.failure()?.errorText}`,
          );
      });
      page.on("console", (m) => {
        if (/CORS policy/.test(m.text())) troubles.push(`${who}: ${m.text()}`);
      });
      return page;
    });
    for (const context of opened) await context.close();
    expect(troubles, "what went wrong in the browsers").toEqual([]);
    void world;
  },
});
export { expect, type Page };
