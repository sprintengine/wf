/**
 * The site as production has it, on this machine, for as long as one test
 * wants it: the Pages Worker over the built site, the API's Worker with its
 * Durable Object and SQLite, and the picture bucket, all in workerd, which is
 * what Cloudflare runs. Two addresses, as there are two in production, so the
 * browser holds one to the other's CORS. The settings are the release's own
 * (scripts/release/api.mjs), every section on.
 *
 * What it keeps is on disk, so it can be stopped and started again (`restart`)
 * and a day can go by (`daysPass`).
 */
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Miniflare, Response, type MiniflareOptions } from "miniflare";
import {
  BUCKET,
  settings,
  wranglerConfig,
} from "../../scripts/release/api.mjs";
import { Outside, WEBHOOK_KEY, clerkSigned, tokenFor } from "./outside";
import { userIdOf, type Answer } from "./outside";
import { STAFF } from "../community/people";

export const SITE = "https://wingfoil.test";
export const API = "https://api.wingfoil.test";
export const ANNOUNCER = "live-announcements-token";
/** So that there are months and a year to win, whenever this is run. */
export const AWARDS_FROM = `${new Date().getUTCFullYear() - 2}-01`;
/** Where the site's team is written to. */
export const TEAM = "team@example.com";

const DIST = ".e2e/dist";
const WORKER = "market/api/dist/api.js";

const SECTIONS = [
  "MARKET",
  "COMMUNITY",
  "COMMENTS",
  "LOST_FOUND",
  "EVENTS",
  "SESSIONS",
  "POINTS",
];

const production = settings({
  PRODUCTION_SITE_URL: SITE,
  VITE_MARKET_API_URL: API,
  PRODUCTION_FORECAST_BASE_URL: `${SITE}/`,
  FEATURE_ALERTS: "1",
  FEATURE_MAIL: "1",
  VITE_CONTACT_EMAIL: TEAM,
  ...Object.fromEntries(SECTIONS.map((s) => [`VITE_FEATURE_${s}`, "1"])),
});
const VARS: Record<string, string> = {
  ...production,
  // The runtime on one computer has nowhere else to keep things.
  JURISDICTION: "",
  CLERK_SECRET_KEY: "sk_test_live",
  CLERK_WEBHOOK_SIGNING_SECRET: WEBHOOK_KEY,
  SITE_STAFF: userIdOf(STAFF),
  ALERTS_ADMIN_TOKEN: ANNOUNCER,
  AWARDS_FROM,
};

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
  ".webmanifest": "application/manifest+json",
};

const { include } = JSON.parse(readFileSync("public/_routes.json", "utf8")) as {
  include: string[];
};
const matches = (path: string, rule: string) =>
  rule.endsWith("/*") ? path.startsWith(rule.slice(0, -1)) : path === rule;
const redirects = readFileSync("public/_redirects", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("/"))
  .map((line) => line.split(/\s+/)[0]);

/** A file of the built site as Pages answers for it, `_redirects` and all. */
function asset(path: string): Answer {
  const at = (name: string): Answer | null => {
    const file = join(DIST, name);
    if (!file.startsWith(DIST) || !existsSync(file) || !statSync(file).isFile())
      return null;
    return {
      status: 200,
      type: TYPES[extname(file)] ?? "application/octet-stream",
      body: readFileSync(file),
    };
  };
  const name = decodeURIComponent(path);
  return (
    at(name === "/" ? "index.html" : name) ??
    (redirects.some((rule) => matches(name, rule))
      ? at("index.html")
      : null) ?? {
      ...at("404.html")!,
      status: 404,
    }
  );
}

const reply = ({ status, type, body }: Answer) =>
  new Response(body, {
    status,
    headers: {
      ...(type ? { "Content-Type": type } : {}),
      "Access-Control-Allow-Origin": "*",
    },
  });

/** Sends each address to what answers it, as Cloudflare's own front does. */
const FRONT = `
const include = ${JSON.stringify(include)};
const matches = ${matches.toString()};
export default {
  fetch(request, env) {
    const { hostname, pathname } = new URL(request.url);
    if (hostname === "${new URL(API).hostname}") return env.API.fetch(request);
    if (hostname !== "${new URL(SITE).hostname}") return env.OUTSIDE.fetch(request);
    return include.some((rule) => matches(pathname, rule))
      ? env.PAGES.fetch(request)
      : env.ASSETS.fetch(request);
  },
};`;

/** Cloudflare's Email Service, as far as the API's Worker sees it. */
const POST_OFFICE = `
import { WorkerEntrypoint } from "cloudflare:workers";
export default {};
export class Email extends WorkerEntrypoint {
  async send(message) {
    const res = await this.env.OUTSIDE.fetch("https://email.test/send", {
      method: "POST",
      body: JSON.stringify(message),
    });
    if (!res.ok) throw new Error("The email was not taken: " + res.status);
    return res.json();
  }
}`;

const esm = (contents: string) => ({
  mainModule: "worker.js",
  modulesRoot: "/",
  modules: { "worker.js": { type: "esm" as const, contents } },
});

export interface Reply<T = any> {
  status: number;
  body: T;
}

export class World {
  readonly outside = new Outside();
  /** What the Workers wrote to their logs as errors. */
  readonly complaints: string[] = [];
  private mf!: Miniflare;
  private readonly state = mkdtempSync(join(tmpdir(), "live-"));

  private constructor(private readonly port: number) {}

  static async start(port = 0): Promise<World> {
    for (const file of [WORKER, join(DIST, "_worker.js")])
      if (!existsSync(file))
        throw new Error(`${file} is not built: run npm run test:live`);
    const world = new World(port);
    await world.open();
    return world;
  }

  private async open() {
    const outside = {
      type: "fetcher" as const,
      handler: async (request: Request) => {
        const url = new URL(request.url);
        if (url.origin === API)
          return this.mf.dispatchFetch(request.url, request as never);
        if (url.origin === SITE) return reply(asset(url.pathname));
        return reply(
          this.outside.answer(
            url,
            request.method,
            Buffer.from(await request.arrayBuffer()),
            request.headers,
          ),
        );
      },
    };
    const assets = {
      type: "fetcher" as const,
      handler: (request: Request) =>
        reply(asset(new URL(request.url).pathname)),
    };
    const { compatibility_date: compatibilityDate, compatibility_flags } =
      wranglerConfig(VARS, new URL(API).host);
    const options = {
      port: this.port,
      https: true,
      resourcePersistencePath: this.state,
      telemetry: { enabled: false },
      logRequests: false,
      unsafeTriggerHandlers: true,
      handleStructuredLogs: ({ level, message }: Record<string, unknown>) => {
        if (level === "error" || level === "warn")
          this.complaints.push(String(message));
      },
      workers: [
        {
          config: {
            name: "front",
            compatibilityDate,
            manifest: esm(FRONT),
            env: {
              API: { type: "worker", worker: "wingfoil-api" },
              PAGES: { type: "worker", worker: "pages" },
              ASSETS: assets,
              OUTSIDE: outside,
            },
          },
        },
        {
          config: {
            name: "wingfoil-api",
            compatibilityDate,
            compatibilityFlags: compatibility_flags,
            manifest: esm(readFileSync(WORKER, "utf8")),
            env: {
              ...Object.fromEntries(
                Object.entries(VARS).map(([name, value]) => [
                  name,
                  { type: "text", value },
                ]),
              ),
              SITE: {
                type: "durable-object",
                worker: "wingfoil-api",
                exportName: "SiteApi",
              },
              PHOTOS: { type: "r2", name: BUCKET },
              EMAIL: {
                type: "worker",
                worker: "post-office",
                exportName: "Email",
              },
            },
            exports: { SiteApi: { type: "durable-object", storage: "sqlite" } },
          },
          dev: { outboundService: outside },
        },
        {
          config: {
            name: "post-office",
            compatibilityDate,
            manifest: esm(POST_OFFICE),
            env: { OUTSIDE: outside },
          },
        },
        {
          config: {
            name: "pages",
            compatibilityDate,
            manifest: esm(readFileSync(join(DIST, "_worker.js"), "utf8")),
            env: { ASSETS: assets },
          },
          dev: { outboundService: outside },
        },
      ],
    };
    this.mf = new Miniflare(options as unknown as MiniflareOptions);
    await this.mf.ready;
  }

  /** Stops both Workers and starts them again on what they had written down. */
  async restart(between: () => void = () => {}) {
    await this.mf.dispose();
    between();
    await this.open();
  }

  async stop() {
    await this.mf.dispose();
    rmSync(this.state, { recursive: true, force: true });
  }

  /** The object's database, on disk. Only while it is stopped. */
  private onDisk<T>(work: (db: DatabaseSync) => T): T {
    const file = readdirSync(this.state, { recursive: true, encoding: "utf8" })
      .filter((name) => /SiteApi.*\.sqlite$/.test(name))
      .filter((name) => !name.endsWith("metadata.sqlite"));
    if (file.length !== 1)
      throw new Error(`One database was expected: ${file.join(", ")}`);
    const db = new DatabaseSync(join(this.state, file[0]));
    try {
      return work(db);
    } finally {
      db.close();
    }
  }

  /**
   * Lets days go by: rather than move the clock, everything written down is
   * made that much older, the moments and the days alike.
   */
  async daysPass(days: number) {
    await this.restart(() =>
      this.onDisk((db) => {
        for (const { table, column } of textColumns(db)) {
          const [t, c] = [`"${table}"`, `"${column}"`];
          db.exec(
            `update ${t} set ${c} = strftime('%Y-%m-%dT%H:%M:%fZ', ${c}, '-${days} days')
               where ${c} glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z';
             update ${t} set ${c} = date(${c}, '-${days} days')
               where ${c} glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`,
          );
        }
      }),
    );
  }

  /** Reads the database with the site stopped, and starts it again. */
  async inspect<T>(look: (db: DatabaseSync) => T): Promise<T> {
    let seen!: T;
    await this.restart(() => (seen = this.onDisk(look)));
    return seen;
  }

  /** Every picture in the bucket, by key. */
  async pictures(): Promise<string[]> {
    const bucket = await this.mf.getR2Bucket("PHOTOS", "wingfoil-api");
    const keys: string[] = [];
    for (let cursor: string | undefined; ;) {
      const page = await bucket.list({ cursor });
      keys.push(...page.objects.map((o) => o.key));
      if (!page.truncated) return keys.sort();
      cursor = page.cursor;
    }
  }

  /** What Cloudflare's clock does every fifteen minutes. */
  async quarterHour() {
    const worker = await this.mf.getWorker("wingfoil-api");
    await worker.scheduled({ cron: "*/15 * * * *" });
  }

  /** Something Clerk tells the API of, signed as Clerk signs it. */
  async clerkSays(event: object, key = WEBHOOK_KEY): Promise<number> {
    const body = JSON.stringify(event);
    const res = await this.fetch(`${API}/api/hooks/clerk`, {
      method: "POST",
      headers: clerkSigned(body, key),
      body,
    });
    await res.text();
    return res.status;
  }

  fetch(url: string, init?: Record<string, unknown>) {
    return this.mf.dispatchFetch(url, init as never);
  }

  /** One request to the API as `who`, or as nobody. */
  async call<T = any>(
    who: string | null,
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<Reply<T>> {
    const res = await this.fetch(`${API}/api${path}`, {
      method,
      headers: {
        Origin: SITE,
        ...(who ? { Authorization: `Bearer ${tokenFor(who, SITE)}` } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }
}

/** Every column that holds text, in the site's own tables. */
export function textColumns(db: DatabaseSync) {
  const tables = db
    .prepare(
      `select name from sqlite_schema where type = 'table'
         and name not like 'sqlite_%' and name not like '\\_cf%' escape '\\'
         and sql not like 'create virtual%' and name not like '%\\_fts%' escape '\\'`,
    )
    .all() as { name: string }[];
  return tables.flatMap(({ name: table }) =>
    (
      db.prepare(`select name, type from pragma_table_info(?)`).all(table) as {
        name: string;
        type: string;
      }[]
    )
      .filter((column) => /text/i.test(column.type))
      .map((column) => ({ table, column: column.name })),
  );
}
