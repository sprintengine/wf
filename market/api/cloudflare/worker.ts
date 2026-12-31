/**
 * The API in production: one Worker at the API's address, and behind it one
 * Durable Object with the whole API and its database in it (../src). There is
 * one of that object, so its limits and its half-sent rides are counted in one
 * place, and it and its data are kept in the EU.
 *
 * The Worker answers for the pictures and the videos itself, out of an R2 bucket
 * nothing else can read, so a page of them never waits on the database. Every fifteen
 * minutes it has the object look at the alerts.
 *
 * Settings are ../src/env.ts's, written by scripts/release/api.mjs when the
 * release train deploys this. scripts/release/api-smoke.mjs runs it as
 * Cloudflare does.
 */
import { DurableObject, type DurableObjectState } from "cloudflare:workers";
import { Hono } from "hono";
import { deployedSource, httpSource } from "../../../mcp/api/httpSource.js";
import {
  createVideoFiles,
  createVideoFilesRouter,
  FILES_PATH,
  type PartStore,
} from "../../../videos/api/files.js";
import type { Mailer } from "../../../site/api/mail.js";
import { siteCors } from "../src/app.js";
import { CLIENT_IP_HEADER } from "../src/clientIp.js";
import { connect } from "../src/db.js";
import { loadConfig, type Config } from "../src/env.js";
import { createServer } from "../src/server.js";
import {
  createStorage,
  createUploadsRouter,
  UPLOADS_PATH,
  type FileStore,
} from "../src/storage.js";

interface Bucket {
  put(
    key: string,
    body: Uint8Array,
    options: { httpMetadata: { contentType: string } },
  ): Promise<unknown>;
  get(
    key: string,
  ): Promise<{ body: ReadableStream<Uint8Array>; size: number } | null>;
  delete(key: string): Promise<void>;
  createMultipartUpload(
    key: string,
    options: { httpMetadata: { contentType: string } },
  ): Promise<{ uploadId: string }>;
  resumeMultipartUpload(
    key: string,
    uploadId: string,
  ): {
    uploadPart(n: number, body: Uint8Array): Promise<{ etag: string }>;
    complete(parts: { partNumber: number; etag: string }[]): Promise<unknown>;
  };
}
interface Site {
  fetch(request: Request): Promise<Response>;
  evaluate(): Promise<void>;
}
interface Sites {
  jurisdiction(where: "eu"): Sites;
  idFromName(name: string): unknown;
  get(id: unknown): Site;
}
interface EmailSender {
  send(message: {
    to: string;
    from: { email: string; name: string };
    replyTo?: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<unknown>;
}
interface Env {
  SITE: Sites;
  PHOTOS: Bucket;
  /** Cloudflare's Email Service, once the site sends its own emails. */
  EMAIL?: EmailSender;
  /** The website, for the files of the forecast that are its own. */
  SITE_URL?: string;
  /** Where the object must stay: "eu" in production, and nowhere to say so on one computer. */
  JURISDICTION?: "eu";
}

const configOf = (env: Env) =>
  loadConfig(env as unknown as Record<string, string | undefined>);

const bucketFiles = (bucket: Bucket): FileStore => ({
  async write(key, body, contentType) {
    await bucket.put(key, body, { httpMetadata: { contentType } });
  },
  read: async (key) => (await bucket.get(key))?.body ?? null,
  delete: (key) => bucket.delete(key),
});

/** An upload left unfinished is dropped by the bucket after a week. */
const bucketParts = (bucket: Bucket): PartStore => ({
  begin: async (key, contentType) =>
    (await bucket.createMultipartUpload(key, { httpMetadata: { contentType } }))
      .uploadId,
  part: async (key, uploadId, n, body) =>
    (await bucket.resumeMultipartUpload(key, uploadId).uploadPart(n, body))
      .etag,
  async finish(key, uploadId, tags) {
    await bucket
      .resumeMultipartUpload(key, uploadId)
      .complete(tags.map((etag, i) => ({ partNumber: i + 1, etag })));
  },
  open: (key) => bucket.get(key),
});

/** From hello@ at the website's own name, which Cloudflare signs for. */
function mailerOf(
  sender: EmailSender,
  mail: Config["mail"],
): Mailer | undefined {
  if (!mail) return undefined;
  const { hostname } = new URL(mail.siteUrl);
  return async (to, letter) => {
    await sender.send({
      to,
      from: { email: `hello@${hostname}`, name: hostname },
      ...(mail.replyTo ? { replyTo: mail.replyTo } : {}),
      ...letter,
    });
  };
}

export class SiteApi extends DurableObject<Env> {
  private readonly server: ReturnType<typeof createServer>;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const config = configOf(env);
    const { sql } = ctx.storage;
    this.server = ctx.blockConcurrencyWhile(() =>
      createServer(config, {
        db: connect({
          all: (query, params) => sql.exec(query, ...params).toArray(),
          script: (text) => void sql.exec(text),
          transaction: (work) => ctx.storage.transaction(work),
          close: () => {},
        }),
        storage: createStorage(bucketFiles(env.PHOTOS), config),
        videos: createVideoFiles(bucketParts(env.PHOTOS), config),
        send: env.EMAIL && mailerOf(env.EMAIL, config.mail),
        forecast:
          config.forecastBaseUrl && env.SITE_URL
            ? deployedSource(
                httpSource(config.forecastBaseUrl),
                httpSource(env.SITE_URL),
              )
            : undefined,
      }),
    );
  }

  async fetch(request: Request) {
    return (await this.server).app.fetch(request);
  }

  async evaluate() {
    await (await this.server).evaluate();
  }
}

/** The one object there is. */
const siteOf = ({ SITE, JURISDICTION }: Env) => {
  const sites = JURISDICTION ? SITE.jurisdiction(JURISDICTION) : SITE;
  return sites.get(sites.idFromName("site"));
};

let files: Hono | undefined;
function filesOf(env: Env) {
  if (!files) {
    const config = configOf(env);
    files = new Hono();
    files.use(siteCors(config.corsOrigins));
    files.route(
      UPLOADS_PATH,
      createUploadsRouter(
        createStorage(bucketFiles(env.PHOTOS), config).uploads,
      ),
    );
    files.route(
      FILES_PATH,
      createVideoFilesRouter(createVideoFiles(bucketParts(env.PHOTOS), config)),
    );
  }
  return files;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (
      pathname.startsWith(`${UPLOADS_PATH}/`) ||
      pathname === FILES_PATH ||
      pathname.startsWith(`${FILES_PATH}/`)
    )
      return filesOf(env).fetch(request);
    // The website answers these at its own address (mcp/pages/worker.ts).
    if (!pathname.startsWith("/api/") || /^\/api\/(mcp|watch)\b/.test(pathname))
      return Response.json(
        { error: "not_found", message: "No such route." },
        { status: 404 },
      );
    const headers = new Headers(request.headers);
    headers.set(
      CLIENT_IP_HEADER,
      request.headers.get("cf-connecting-ip") ?? "unknown",
    );
    return siteOf(env).fetch(new Request(request, { headers }));
  },

  async scheduled(_event: unknown, env: Env): Promise<void> {
    await siteOf(env).evaluate();
  },
};
