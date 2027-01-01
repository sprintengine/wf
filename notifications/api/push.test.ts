/** What a push service and a browser make of a message: read back as each would. */
import { describe, expect, it } from "vitest";
import { browser, text } from "../../e2e/live/browser";
import {
  fromBase64Url,
  isPushEndpoint,
  makePushKey,
  publicKeyOf,
  sealed,
  toBase64Url,
  webPush,
} from "./push";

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
