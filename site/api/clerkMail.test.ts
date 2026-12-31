import { createHmac } from "node:crypto";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createClerkMailRouter } from "./clerkMail";
import { codeLetter, welcomeLetter, type Letter } from "./mail";

const KEY = "a-secret-for-the-tests-only";
const SITE = "https://site.test";

const joined = {
  type: "user.created",
  data: {
    id: "user_1",
    primary_email_address_id: "idn_2",
    email_addresses: [
      { id: "idn_1", email_address: "old@example.com" },
      { id: "idn_2", email_address: "rider@example.com" },
    ],
  },
};
const mail = (data: object) => ({
  type: "email.created",
  data: {
    slug: "verification_code",
    to_email_address: "rider@example.com",
    user_id: null,
    subject: "123456 is your code",
    body: "<p>Theirs</p>",
    body_plain: "Theirs",
    data: { otp_code: "123456" },
    delivered_by_clerk: false,
    ...data,
  },
});

async function hook(
  event: object,
  {
    key = KEY,
    fail = false,
    trialFor = null as string[] | null,
    community = true,
  } = {},
) {
  const sent: { to: string; letter: Letter }[] = [];
  const app = createClerkMailRouter({
    signingSecret: `whsec_${Buffer.from(KEY).toString("base64")}`,
    siteUrl: SITE,
    trialFor,
    community,
    send: async (to, letter) => {
      if (fail) throw new Error("no post today");
      sent.push({ to, letter });
    },
  });
  app.onError((_, c) => c.text("", 500));
  const body = JSON.stringify(event);
  const at = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", key)
    .update(`msg_1.${at}.${body}`)
    .digest("base64");
  const response = await app.request("/", {
    method: "POST",
    body,
    headers: {
      "svix-id": "msg_1",
      "svix-timestamp": String(at),
      "svix-signature": `v1,${signature}`,
    },
  });
  return { status: response.status, sent };
}

describe("what Clerk tells the site", () => {
  it("welcomes someone who has joined, at their primary address", async () => {
    const { status, sent } = await hook(joined);
    expect(status).toBe(200);
    expect(sent).toEqual([
      { to: "rider@example.com", letter: welcomeLetter(SITE) },
    ]);
  });

  it("sends the code, and knows who has been before", async () => {
    const fresh = await hook(mail({}));
    expect(fresh.sent[0].letter).toEqual(
      codeLetter(SITE, { code: "123456", returning: false }),
    );
    const back = await hook(mail({ user_id: "user_1" }));
    expect(back.sent[0].letter.text).toMatch(/^Welcome back\n/);
  });

  it("leaves alone what Clerk has sent", async () => {
    const { status, sent } = await hook(mail({ delivered_by_clerk: true }));
    expect(status).toBe(200);
    expect(sent).toEqual([]);
  });

  it("is only for the team while on trial, but never keeps a code back", async () => {
    const trialFor = ["user_staff"];
    const byClerk = { delivered_by_clerk: true };
    const team = await hook(mail({ ...byClerk, user_id: "user_staff" }), {
      trialFor,
    });
    expect(team.sent.map(({ letter }) => letter.subject)).toEqual([
      "123456 is your wingfoil.ie code",
      "Welcome to wingfoil.ie",
    ]);
    for (const event of [
      joined,
      mail(byClerk),
      mail({ ...byClerk, user_id: "user_1" }),
    ])
      expect((await hook(event, { trialFor })).sent).toEqual([]);
    expect((await hook(mail({}), { trialFor })).sent).toHaveLength(1);
  });

  it("passes on any other email as Clerk wrote it", async () => {
    const theirs = {
      subject: "123456 is your code",
      html: "<p>Theirs</p>",
      text: "Theirs",
    };
    const other = await hook(mail({ slug: "new_device_sign_in" }));
    expect(other.sent[0].letter).toEqual(theirs);
    const codeless = await hook(mail({ data: {} }));
    expect(codeless.sent[0].letter).toEqual(theirs);
  });

  it("takes nothing that Clerk did not sign", async () => {
    const { status, sent } = await hook(joined, { key: "somebody else's" });
    expect(status).toBe(400);
    expect(sent).toEqual([]);
  });

  it("fails when the email does, so that Clerk tries again", async () => {
    expect((await hook(joined, { fail: true })).status).toBe(500);
  });
});

describe("the letters", () => {
  const letters = [
    welcomeLetter(SITE),
    codeLetter(SITE, { code: "123456", returning: false }),
  ];

  it("name only pictures the site has", () => {
    for (const { html } of letters) {
      const pictures = [...html.matchAll(/src="https:\/\/site\.test(.+?)"/g)];
      expect(pictures.length).toBeGreaterThan(0);
      for (const [, path] of pictures)
        expect(existsSync(`public${path}`), path).toBe(true);
    }
  });

  it("leave the forum out while it is switched off", async () => {
    const { sent } = await hook(joined, { community: false });
    for (const words of [sent[0].letter.html, sent[0].letter.text]) {
      expect(words).not.toContain("/community");
      expect(words).toContain("/lost-and-found");
    }
    expect(letters[0].text).toContain(`${SITE}/community`);
  });

  it("say the same in plain text", () => {
    expect(letters[0].text).toContain(`${SITE}/lost-and-found`);
    expect(letters[1].text).toContain("123456");
  });

  it("keep markup in a code from being markup", () => {
    const { html } = codeLetter(SITE, { code: "<b>", returning: true });
    expect(html).not.toContain("<b>");
  });
});
