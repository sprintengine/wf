/**
 * Web push: a message to a browser that asked for them, by way of its maker's
 * push service, which cannot read it. Signed for as RFC 8292 has it and
 * encrypted as RFC 8291 does, with what Node and a Worker both have.
 */
import type { webcrypto } from "node:crypto";
import type { PushMessage, PushTarget } from "../shared/types.js";

type CryptoKeyPair = webcrypto.CryptoKeyPair;
type JsonWebKey = webcrypto.JsonWebKey;
type Bytes = Uint8Array<ArrayBuffer>;
const text = (words: string) => new TextEncoder().encode(words) as Bytes;

export const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
export const fromBase64Url = (words: string): Bytes =>
  Uint8Array.from(atob(words.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  );
const joined = (...parts: Uint8Array[]): Bytes => {
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

const P256 = { namedCurve: "P-256" } as const;
const DAY = 24 * 3600;

/** A new key for the site, as text to keep. */
export async function makePushKey(): Promise<string> {
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDSA", ...P256 },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const { kty, crv, x, y, d } = (await crypto.subtle.exportKey(
    "jwk",
    pair.privateKey,
  )) as JsonWebKey;
  return JSON.stringify({ kty, crv, x, y, d });
}

/** The half of it browsers are given. */
export function publicKeyOf(jwk: string): string {
  const { x, y } = JSON.parse(jwk) as { x: string; y: string };
  return toBase64Url(
    joined(Uint8Array.of(4), fromBase64Url(x), fromBase64Url(y)),
  );
}

/**
 * The browsers' own push services. A browser says where its messages go, so
 * without this anybody could have the API write to an address they choose.
 */
const SERVICES =
  /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
export function isPushEndpoint(endpoint: string): boolean {
  try {
    const { protocol, hostname, port, username } = new URL(endpoint);
    return (
      protocol === "https:" &&
      port === "" &&
      username === "" &&
      SERVICES.test(hostname)
    );
  } catch {
    return false;
  }
}

async function signature(
  jwk: string,
  endpoint: string,
  subject: string,
  now: Date,
) {
  const key = await crypto.subtle.importKey(
    "jwk",
    JSON.parse(jwk) as JsonWebKey,
    { name: "ECDSA", ...P256 },
    false,
    ["sign"],
  );
  const part = (value: unknown) => toBase64Url(text(JSON.stringify(value)));
  const said = `${part({ typ: "JWT", alg: "ES256" })}.${part({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now.getTime() / 1000) + DAY / 2,
    sub: subject,
  })}`;
  const signed = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    text(said),
  );
  return `vapid t=${said}.${toBase64Url(new Uint8Array(signed))}, k=${publicKeyOf(jwk)}`;
}

const derived = async (
  secret: Bytes,
  salt: Bytes,
  info: Bytes,
  length: number,
): Promise<Bytes> =>
  new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt, info },
      await crypto.subtle.importKey("raw", secret, "HKDF", false, [
        "deriveBits",
      ]),
      length * 8,
    ),
  );

/** The message, for the one browser with these keys: RFC 8291, in one record. */
export async function sealed(
  keys: PushTarget["keys"],
  message: string,
): Promise<Bytes> {
  const theirs = fromBase64Url(keys.p256dh);
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDH", ...P256 },
    true,
    ["deriveBits"],
  )) as CryptoKeyPair;
  const ours = new Uint8Array(
    (await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer,
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "ECDH",
        public: await crypto.subtle.importKey(
          "raw",
          theirs,
          { name: "ECDH", ...P256 },
          false,
          [],
        ),
      },
      pair.privateKey,
      256,
    ),
  );
  const secret = await derived(
    shared,
    fromBase64Url(keys.auth),
    joined(text("WebPush: info\0"), theirs, ours),
    32,
  );
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derived(
    secret,
    salt,
    text("Content-Encoding: aes128gcm\0"),
    16,
  );
  const nonce = await derived(
    secret,
    salt,
    text("Content-Encoding: nonce\0"),
    12,
  );
  const body = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce },
    await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]),
    // 2 says it is the last record.
    joined(text(message), Uint8Array.of(2)),
  );
  return joined(
    salt,
    // A record of 4096 bytes, and the length of the key after it.
    Uint8Array.of(0, 0, 16, 0, ours.length),
    ours,
    new Uint8Array(body),
  );
}

export type Pushed = "sent" | "gone" | "failed";
/** Sends one message to one browser. */
export type PushSender = (
  jwk: string,
  target: PushTarget,
  message: PushMessage,
) => Promise<Pushed>;

export function webPush({
  subject,
  fetch: get = (...args) => fetch(...args),
  now = () => new Date(),
}: {
  /** Who a push service can ask about it: the site's address. */
  subject: string;
  fetch?: typeof fetch;
  now?: () => Date;
}): PushSender {
  return async (jwk, target, message) => {
    try {
      const response = await get(target.endpoint, {
        method: "POST",
        headers: {
          Authorization: await signature(jwk, target.endpoint, subject, now()),
          "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream",
          // A phone that is off for longer has it on the site.
          TTL: String(DAY),
          Urgency: "normal",
        },
        body: await sealed(target.keys, JSON.stringify(message)),
        signal: AbortSignal.timeout(20_000),
      });
      if (response.status === 404 || response.status === 410) return "gone";
      if (!response.ok)
        console.error(
          `notifications: ${new URL(target.endpoint).hostname} answered ${response.status}`,
        );
      return response.ok ? "sent" : "failed";
    } catch (error) {
      console.error("notifications: a push was not sent", error);
      return "failed";
    }
  };
}
