/**
 * A browser that can be told of things with the site shut, as far as a test can
 * have one: nothing here reaches a browser maker's push service, so the browser
 * is given an address at one (`subscribe`) and a key pair made here, and what
 * the API sends that address is opened as the browser would and handed to the
 * site's own worker (public/sw.js), which shows it.
 */
import {
  createDecipheriv,
  createECDH,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import type { Page } from "@playwright/test";
import type { PushMessage } from "../../notifications/shared/types";
import { SITE } from "./world";

export class Phone {
  private readonly own = createECDH("prime256v1");
  private readonly auth = randomBytes(16);
  readonly endpoint: string;
  readonly keys: { p256dh: string; auth: string };

  constructor(name: string) {
    this.endpoint = `https://fcm.googleapis.com/fcm/send/${name}`;
    this.keys = {
      p256dh: this.own.generateKeys("base64url"),
      auth: this.auth.toString("base64url"),
    };
  }

  /** RFC 8291, from the receiving end. Throws for what is not for this phone. */
  open(body: Buffer): PushMessage {
    const salt = body.subarray(0, 16);
    const theirs = body.subarray(21, 21 + body[20]);
    const sealed = body.subarray(21 + body[20]);
    const derive = (
      secret: Buffer,
      salted: Buffer,
      info: (string | Buffer)[],
      length: number,
    ) =>
      Buffer.from(
        hkdfSync(
          "sha256",
          secret,
          salted,
          Buffer.concat(info.map((part) => Buffer.from(part as string))),
          length,
        ),
      );
    const secret = derive(
      this.own.computeSecret(theirs),
      this.auth,
      ["WebPush: info\0", this.own.getPublicKey(), theirs],
      32,
    );
    const key = derive(secret, salt, ["Content-Encoding: aes128gcm\0"], 16);
    const nonce = derive(secret, salt, ["Content-Encoding: nonce\0"], 12);
    const cipher = createDecipheriv("aes-128-gcm", key, nonce);
    cipher.setAuthTag(sealed.subarray(-16));
    const plain = Buffer.concat([
      cipher.update(sealed.subarray(0, -16)),
      cipher.final(),
    ]);
    // After the message is a 2, which says that it is the last of it.
    return JSON.parse(plain.subarray(0, -1).toString()) as PushMessage;
  }

  /** Before the page opens: its reader says yes, and it has this address. */
  async subscribe(page: Page) {
    await page.context().grantPermissions(["notifications"], { origin: SITE });
    await page.addInitScript(
      ({ endpoint, keys }) => {
        const KEY = "live:push";
        const subscription = {
          endpoint,
          toJSON: () => ({ endpoint, keys }),
          unsubscribe: async () => {
            localStorage.removeItem(KEY);
            return true;
          },
        } as unknown as PushSubscription;
        PushManager.prototype.getSubscription = async () =>
          localStorage.getItem(KEY) ? subscription : null;
        PushManager.prototype.subscribe = async () => {
          localStorage.setItem(KEY, "1");
          return subscription;
        };
      },
      { endpoint: this.endpoint, keys: this.keys },
    );
  }

  /** Hands a message to the site's worker in this browser, as the browser does. */
  async deliver(page: Page, message: PushMessage) {
    const cdp = await page.context().newCDPSession(page);
    const registration = new Promise<string>((done) =>
      cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
        const [one] = registrations.filter((r) => !r.isDeleted);
        if (one) done(one.registrationId);
      }),
    );
    await cdp.send("ServiceWorker.enable");
    await cdp.send("ServiceWorker.deliverPushMessage", {
      origin: SITE,
      registrationId: await registration,
      data: JSON.stringify(message),
    });
    await cdp.detach();
  }
}

/** What this browser is showing its reader, outside of any page. */
export const shownOn = (page: Page) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return (await registration.getNotifications()).map(
      ({ title, body, data }) => ({
        title,
        body,
        href: (data as { href: string }).href,
      }),
    );
  });
