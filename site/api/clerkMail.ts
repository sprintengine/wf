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
  send: Mailer;
}

const LIMIT = 256 * 1024;

/** Who is to be sent what, or null when there is nothing to send. */
export function letterFor(
  event: WebhookEvent,
  site: string,
): { to: string; letter: Letter } | null {
  if (event.type === "user.created") {
    const { email_addresses: all, primary_email_address_id: primary } =
      event.data;
    const to = (all.find(({ id }) => id === primary) ?? all[0])?.email_address;
    return to ? { to, letter: welcomeLetter(site) } : null;
  }
  if (event.type === "email.created") {
    const mail = event.data;
    if (mail.delivered_by_clerk || !mail.to_email_address) return null;
    const code: unknown = mail.data?.otp_code;
    if (mail.slug === "verification_code" && typeof code === "string" && code)
      return {
        to: mail.to_email_address,
        letter: codeLetter(site, { code, returning: Boolean(mail.user_id) }),
      };
    return {
      to: mail.to_email_address,
      letter: {
        subject: mail.subject || "wingfoil.ie",
        html: mail.body ?? "",
        text: mail.body_plain ?? "",
      },
    };
  }
  return null;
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
    const due = letterFor(event, deps.siteUrl);
    if (due) await deps.send(due.to, due.letter);
    return c.json({ sent: Boolean(due) });
  });
  return r;
}
