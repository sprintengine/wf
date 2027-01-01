/**
 * Everything the site talks to that is not the site: who signs people in, who
 * delivers a notification, and whose coast the chart is drawn on. Each answers
 * here as the real one does, so the Workers run with the code and the settings
 * of production and nothing they send leaves the machine. Any other address is
 * refused, and named (`refused`), so a new dependency is noticed.
 */
import {
  createHmac,
  createPrivateKey,
  createPublicKey,
  createSign,
  generateKeyPairSync,
  verify,
} from "node:crypto";
import { PbfWriter } from "pbf";
import type { ExpoMessage } from "../../alerts/api/push";

export interface Answer {
  status: number;
  type?: string;
  body?: string | Uint8Array;
}
const json = (value: unknown, status = 200): Answer => ({
  status,
  type: "application/json",
  body: JSON.stringify(value),
});

const base64url = (text: string) => Buffer.from(text).toString("base64url");
const KEY = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const KEY_ID = "ins_live";

/** The people Clerk knows: their id there, and the nickname each chose. */
export const userIdOf = (name: string) => `dev_${name}`;

/** A session's token, as Clerk signs one for the site at `site`. */
export function tokenFor(
  name: string,
  site: string,
  { signedBy = KEY.privateKey, lasts = 3600 } = {},
): string {
  const now = Math.floor(Date.now() / 1000);
  const head = base64url(
    JSON.stringify({ alg: "RS256", typ: "JWT", kid: KEY_ID }),
  );
  const claims = base64url(
    JSON.stringify({
      azp: site,
      iss: "https://clerk.wingfoil.test",
      sub: userIdOf(name),
      sid: `sess_${name}`,
      iat: now - 10,
      nbf: now - 10,
      exp: now + lasts,
    }),
  );
  const signature = createSign("RSA-SHA256")
    .update(`${head}.${claims}`)
    .sign(createPrivateKey(signedBy))
    .toString("base64url");
  return `${head}.${claims}.${signature}`;
}

/** What Clerk signs the events it sends with. */
export const WEBHOOK_KEY = `whsec_${Buffer.from("for-the-live-tests-only").toString("base64")}`;

export function clerkSigned(body: string, key: string): Record<string, string> {
  const at = String(Math.floor(Date.now() / 1000));
  const signature = createHmac(
    "sha256",
    Buffer.from(key.replace("whsec_", ""), "base64"),
  )
    .update(`msg_live.${at}.${body}`)
    .digest("base64");
  return {
    "Content-Type": "application/json",
    "svix-id": "msg_live",
    "svix-timestamp": at,
    "svix-signature": `v1,${signature}`,
  };
}

/**
 * What the whole browser asks its maker for by itself, whatever page it is on:
 * nothing of the site's, whose own use of any other Google address is refused.
 */
const BROWSERS_OWN =
  /^((accounts|www|update|clients\d*|android\.clients)\.google\.com|(content-autofill|optimizationguide-pa|safebrowsing|safebrowsingohttpgateway|update|passwordsleakcheck-pa)\.googleapis\.com)$/;

/** An email as the site hands it to Cloudflare. */
export interface Email {
  to: string;
  from: { email: string; name: string };
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
}

/** Dublin Bay, as far as this coast knows: water inside, land everywhere else. */
export const BAY = { west: -6.16, east: -5.9, south: 53.25, north: 53.42 };
const ZOOM = 12;
const EXTENT = 4096;

/** A vector tile with the bay in it, as OpenFreeMap's planet has the sea. */
function coastTile(z: number, x: number, y: number): Uint8Array {
  const tiles = 2 ** z;
  const across = (lon: number) =>
    Math.round((((lon + 180) / 360) * tiles - x) * EXTENT);
  const down = (lat: number) => {
    const rad = (lat * Math.PI) / 180;
    const at = ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * tiles;
    return Math.round((at - y) * EXTENT);
  };
  const within = (n: number) => Math.min(EXTENT, Math.max(0, n));
  const [left, right] = [within(across(BAY.west)), within(across(BAY.east))];
  const [top, bottom] = [within(down(BAY.north)), within(down(BAY.south))];
  const pbf = new PbfWriter();
  if (left >= right || top >= bottom) return pbf.finish();
  const zigzag = (n: number) => (n << 1) ^ (n >> 31);
  // One ring: move to a corner, a line round the other three, and close.
  const ring = [
    (1 << 3) | 1,
    zigzag(left),
    zigzag(top),
    (3 << 3) | 2,
    zigzag(right - left),
    0,
    0,
    zigzag(bottom - top),
    zigzag(left - right),
    0,
    (1 << 3) | 7,
  ];
  pbf.writeMessage(
    3,
    (_, layer) => {
      layer.writeVarintField(15, 2);
      layer.writeStringField(1, "water");
      layer.writeMessage(
        2,
        (_, feature) => {
          feature.writeVarintField(3, 3);
          feature.writePackedVarint(4, ring);
        },
        null,
      );
      layer.writeVarintField(5, EXTENT);
    },
    null,
  );
  return pbf.finish();
}

export class Outside {
  /** Every notification handed to Expo, in order. */
  readonly pushed: ExpoMessage[] = [];
  /** Every message handed to a browser's push service, sealed as it came. */
  readonly sealed: { endpoint: string; body: Buffer }[] = [];
  /** Browsers that have said no since: their service says they are gone. */
  readonly gone: string[] = [];
  /** Every email handed to Cloudflare, in order. */
  readonly emails: Email[] = [];
  /** Set to have no email taken, as happens. */
  emailIsDown = false;
  /** Every web push, sealed as its browser gets it, and where it was sent. */
  readonly webPushed: { endpoint: string; body: Uint8Array<ArrayBuffer> }[] =
    [];
  /** The browsers that are gone, by the address they gave. */
  readonly goneBrowsers = new Set<string>();
  /** The accounts Clerk was told to delete, by id. */
  readonly deleted: string[] = [];
  /** Addresses asked for that nobody here answers. */
  readonly refused: string[] = [];
  /** Set to have Clerk fail to delete an account, as it may. */
  clerkIsDown = false;

  answer(
    url: URL,
    method: string,
    bytes: Buffer,
    headers: { get(name: string): string | null },
  ): Answer {
    const body = bytes.toString();
    switch (url.hostname) {
      case "fcm.googleapis.com":
        return this.push(url.href, bytes, headers);
      case "api.clerk.com":
        return this.clerk(url, method);
      case "email.test":
        if (this.emailIsDown) return json({}, 500);
        this.emails.push(JSON.parse(body) as Email);
        return json({ messageId: `email-${this.emails.length}` });
      case "fcm.googleapis.com":
        return this.browsers(url.href, bytes, headers);
      case "exp.host":
        return this.expo(url.pathname, body);
      case "tiles.openfreemap.org":
        return this.coast(url.pathname);
    }
    if (BROWSERS_OWN.test(url.hostname)) return { status: 404 };
    this.refused.push(`${method} ${url.origin}${url.pathname}`);
    return json({ error: "Nothing outside answers this" }, 502);
  }

  private clerk({ pathname: path, searchParams }: URL, method: string): Answer {
    if (path === "/v1/jwks")
      return json({
        keys: [
          {
            ...createPublicKey(KEY.publicKey).export({ format: "jwk" }),
            kid: KEY_ID,
            alg: "RS256",
            use: "sig",
          },
        ],
      });
    // Everybody's address is their name at example.com, and shown to be theirs.
    if (path === "/v1/users" && method === "GET") {
      const email = searchParams.get("email_address") ?? "";
      const id = userIdOf(email.replace(/@example\.com$/, ""));
      return json(
        this.deleted.includes(id)
          ? []
          : [
              {
                id,
                object: "user",
                email_addresses: [
                  {
                    id: `idn_${id}`,
                    object: "email_address",
                    email_address: email,
                    verification: { status: "verified" },
                    linked_to: [],
                  },
                ],
              },
            ],
      );
    }
    const id = /^\/v1\/users\/([\w-]+)$/.exec(path)?.[1];
    if (id && this.clerkIsDown) return json({ errors: [] }, 500);
    if (!id || this.deleted.includes(id)) return json({ errors: [] }, 404);
    if (method === "DELETE") {
      this.deleted.push(id);
      return json({ id, object: "user", deleted: true });
    }
    // A real name comes with some sign-ins: the site must never show it.
    return json({
      id,
      object: "user",
      username: id.replace(/^dev_/, ""),
      first_name: "Realname",
      last_name: "Neverseen",
      email_addresses: [],
    });
  }

  /** Takes what is signed for, by the key it says, and for this service. */
  private push(
    endpoint: string,
    body: Buffer,
    headers: { get(name: string): string | null },
  ): Answer {
    if (this.gone.includes(endpoint)) return { status: 410 };
    const [, head, claims, signature, key] =
      /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(
        headers.get("Authorization") ?? "",
      ) ?? [];
    const point = Buffer.from(key ?? "", "base64url");
    const signed =
      point.length === 65 &&
      verify(
        "sha256",
        Buffer.from(`${head}.${claims}`),
        {
          key: createPublicKey({
            format: "jwk",
            key: {
              kty: "EC",
              crv: "P-256",
              x: point.subarray(1, 33).toString("base64url"),
              y: point.subarray(33).toString("base64url"),
            },
          }),
          dsaEncoding: "ieee-p1363",
        },
        Buffer.from(signature, "base64url"),
      );
    const { aud } = JSON.parse(
      Buffer.from(claims ?? "e30", "base64url").toString(),
    ) as { aud?: string };
    if (!signed || aud !== new URL(endpoint).origin) return { status: 403 };
    if (headers.get("Content-Encoding") !== "aes128gcm" || !headers.get("TTL"))
      return { status: 400 };
    this.sealed.push({ endpoint, body });
    return { status: 201 };
  }

  private expo(path: string, body: string): Answer {
    const sent = JSON.parse(body) as ExpoMessage[] | { ids: string[] };
    if (path.endsWith("/getReceipts"))
      return json({
        data: Object.fromEntries(
          (sent as { ids: string[] }).ids.map((id) => [id, { status: "ok" }]),
        ),
      });
    const messages = sent as ExpoMessage[];
    this.pushed.push(...messages);
    return json({
      data: messages.map((_, i) => ({ status: "ok", id: `ticket-${i}` })),
    });
  }

  private coast(path: string): Answer {
    if (path === "/planet")
      return json({
        tilejson: "3.0.0",
        tiles: ["https://tiles.openfreemap.org/planet/live/{z}/{x}/{y}.pbf"],
        minzoom: 0,
        maxzoom: 14,
        vector_layers: [],
      });
    const tile = /\/(\d+)\/(\d+)\/(\d+)\.pbf$/.exec(path)?.slice(1).map(Number);
    // The chart's own requests are for its letters and for zooms the API never asks.
    const bytes =
      tile?.[0] === ZOOM
        ? coastTile(tile[0], tile[1], tile[2])
        : new Uint8Array();
    return { status: 200, type: "application/x-protobuf", body: bytes };
  }
}
