/** What a push service and a browser make of a message: read back as each would. */
import { describe, expect, it } from "vitest";
import {
  fromBase64Url,
  isPushEndpoint,
  makePushKey,
  publicKeyOf,
  sealed,
  toBase64Url,
  webPush,
} from "./push";

const text = (words: string) => new TextEncoder().encode(words);
const P256 = { name: "ECDH", namedCurve: "P-256" };

async function browser() {
  const pair = await crypto.subtle.generateKey(P256, true, ["deriveBits"]);
  const own = new Uint8Array(
    await crypto.subtle.exportKey("raw", pair.publicKey),
  );
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const hkdf = async (
    secret: BufferSource,
    salt: BufferSource,
    info: BufferSource,
    bytes: number,
  ) =>
    crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt, info },
      await crypto.subtle.importKey("raw", secret, "HKDF", false, [
        "deriveBits",
      ]),
      bytes * 8,
    );
  return {
    keys: { p256dh: toBase64Url(own), auth: toBase64Url(auth) },
    /** RFC 8291, from the receiving end. */
    async open(body: Uint8Array<ArrayBuffer>) {
      const salt = body.slice(0, 16);
      const theirs = body.slice(21, 21 + body[20]);
      const shared = await crypto.subtle.deriveBits(
        {
          name: "ECDH",
          public: await crypto.subtle.importKey("raw", theirs, P256, false, []),
        },
        pair.privateKey,
        256,
      );
      const info = new Uint8Array([
        ...text("WebPush: info\0"),
        ...own,
        ...theirs,
      ]);
      const secret = await hkdf(shared, auth, info, 32);
      const key = await hkdf(
        secret,
        salt,
        text("Content-Encoding: aes128gcm\0"),
        16,
      );
      const iv = await hkdf(
        secret,
        salt,
        text("Content-Encoding: nonce\0"),
        12,
      );
      const plain = new Uint8Array(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv },
          await crypto.subtle.importKey("raw", key, "AES-GCM", false, [
            "decrypt",
          ]),
          body.slice(21 + body[20]),
        ),
      );
      expect(plain.at(-1)).toBe(2);
      return new TextDecoder().decode(plain.slice(0, -1));
    },
  };
}

const MESSAGE = { id: "n1", title: "Oisín replied", body: "Yes", href: "/" };

describe("web push", () => {
  it("is read by the browser it is for", async () => {
    const one = await browser();
    expect(await one.open(await sealed(one.keys, "Gaoth aneas"))).toBe(
      "Gaoth aneas",
    );
    const other = await browser();
    await expect(
      other.open(await sealed(one.keys, "Gaoth aneas")),
    ).rejects.toThrow();
  });

  it("is signed with the site's key, for that push service alone", async () => {
    const jwk = await makePushKey();
    const { keys, open } = await browser();
    let sent: { url: string; init: RequestInit } | undefined;
    const send = webPush({
      subject: "https://example.com",
      now: () => new Date("2027-01-01T12:00:00Z"),
      fetch: async (url, init) => {
        sent = { url: String(url), init: init! };
        return new Response(null, { status: 201 });
      },
    });
    const endpoint = "https://fcm.googleapis.com/fcm/send/abc";
    expect(await send(jwk, { endpoint, keys }, MESSAGE)).toBe("sent");
    expect(sent!.url).toBe(endpoint);
    const headers = sent!.init.headers as Record<string, string>;
    const [, token, key] = /^vapid t=(\S+), k=(\S+)$/.exec(
      headers.Authorization,
    )!;
    expect(key).toBe(publicKeyOf(jwk));
    const [head, claims, signature] = token.split(".");
    const read = (part: string) =>
      JSON.parse(new TextDecoder().decode(fromBase64Url(part)));
    expect(read(claims)).toEqual({
      aud: "https://fcm.googleapis.com",
      exp: Date.parse("2027-01-02T00:00:00Z") / 1000,
      sub: "https://example.com",
    });
    expect(
      await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        await crypto.subtle.importKey(
          "raw",
          fromBase64Url(key),
          { name: "ECDSA", namedCurve: "P-256" },
          false,
          ["verify"],
        ),
        fromBase64Url(signature),
        text(`${head}.${claims}`),
      ),
    ).toBe(true);
    expect(
      JSON.parse(await open(sent!.init.body as Uint8Array<ArrayBuffer>)),
    ).toEqual(MESSAGE);
  });

  it("says when a browser has gone, and when a service did not answer", async () => {
    const jwk = await makePushKey();
    const { keys } = await browser();
    const target = { endpoint: "https://web.push.apple.com/abc", keys };
    const answering = (fetch: typeof globalThis.fetch) =>
      webPush({ subject: "https://example.com", fetch })(jwk, target, MESSAGE);
    expect(
      await answering(async () => new Response(null, { status: 410 })),
    ).toBe("gone");
    expect(
      await answering(async () => {
        throw new TypeError("offline");
      }),
    ).toBe("failed");
  });

  it("goes to the browsers' own push services and nowhere else", () => {
    for (const host of [
      "fcm.googleapis.com",
      "updates.push.services.mozilla.com",
      "web.push.apple.com",
      "wns2-par02p.notify.windows.com",
    ])
      expect(isPushEndpoint(`https://${host}/x`), host).toBe(true);
    for (const url of [
      "http://fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
      "https://fcm.googleapis.com.example.com/x",
      "https://evilpush.apple.com/x",
      "https://localhost/x",
      "nothing",
    ])
      expect(isPushEndpoint(url), url).toBe(false);
  });
});
