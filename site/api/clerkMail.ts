/**
 * POST /api/hooks/clerk: what Clerk, which runs sign-in, tells the site, and
 * the email each thing is answered with.
 *
 * - `user.created`: someone has joined, and gets the welcome.
 * - `email.created`: Clerk has an email to go out. It sends it itself unless
 *   the template's "Delivered by Clerk" is off in its dashboard; then it is
 *   the site's to send. A sign-in code goes in the site's own letter, anything
 *   else as Clerk wrote it, so no email is lost.
 *
 * Only what Clerk signed is acted on. A letter that did not go answers 500,
 * and Clerk tries again.
 */
import { verifyWebhook, type WebhookEvent } from "@clerk/backend/webhooks";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { codeLetter, welcomeLetter, type Letter, type Mailer } from "./mail.js";

export interface ClerkMailDeps {
  /** The endpoint's signing secret, `whsec_...`. */
  signingSecret: string;
  /** The website's address, without a slash at the end. */
  siteUrl: string;
  /**
   * While the emails are on trial, the Clerk ids of the team: each of them gets
   * both letters when they sign in with a code, beside Clerk's own email, and
   * nobody else is welcomed. Null once they are for everyone.
   */
  trialFor?: string[] | null;
  /** Whether the forum is on; off, the welcome does not send anyone to it. */
  community?: boolean;
  send: Mailer;
}

const LIMIT = 256 * 1024;

interface Post {
  to: string;
  letter: Letter;
}

/** What an event asks to be sent. */
export function postFor(
  event: WebhookEvent,
  site: string,
  trialFor: string[] | null = null,
  community = true,
): Post[] {
  if (event.type === "user.created") {
    const { email_addresses: all, primary_email_address_id: primary } =
      event.data;
    const to = (all.find(({ id }) => id === primary) ?? all[0])?.email_address;
    return to && !trialFor
      ? [{ to, letter: welcomeLetter(site, community) }]
      : [];
  }
  if (event.type === "email.created") {
    const { to_email_address: to, user_id: user, ...mail } = event.data;
    if (!to) return [];
    const code: unknown = mail.data?.otp_code;
    const own =
      mail.slug === "verification_code" && typeof code === "string" && code
        ? codeLetter(site, { code, returning: Boolean(user) })
        : null;
    if (mail.delivered_by_clerk)
      return own && user && trialFor?.includes(user)
        ? [own, welcomeLetter(site, community)].map((letter) => ({
            to,
            letter,
          }))
        : [];
    const theirs = {
      subject: mail.subject || "wingfoil.ie",
      html: mail.body ?? "",
      text: mail.body_plain ?? "",
    };
    return [{ to, letter: own ?? theirs }];
  }
  return [];
}

export function createClerkMailRouter(deps: ClerkMailDeps) {
  const r = new Hono();
  r.post("/", bodyLimit({ maxSize: LIMIT }), async (c) => {
    let event: WebhookEvent;
    try {
      event = await verifyWebhook(c.req.raw, {
        signingSecret: deps.signingSecret,
      });
    } catch {
      return c.json(
        { error: "bad_signature", message: "That was not signed by Clerk." },
        400,
      );
    }
    const post = postFor(event, deps.siteUrl, deps.trialFor, deps.community);
    for (const { to, letter } of post) await deps.send(to, letter);
    return c.json({ sent: post.length });
  });
  return r;
}
