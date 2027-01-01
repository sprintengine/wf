/**
 * The nickname a person chose with the identity provider, asked once, when
 * their `users` row is first made. After that the row is theirs to edit and
 * the provider is not consulted again.
 *
 * Only a nickname: the row is public. A real name or a photo that came with a
 * Google or an Apple sign-in was given to sign in with, not to be shown to
 * everyone, so neither is ever read here.
 */
import { createClerkClient } from "@clerk/backend";
import type { UsersRepo } from "./repo.js";

export interface Identity {
  /** A username they typed themselves, or null. Never their real name. */
  name: string | null;
}

export type IdentityLookup = (userId: string) => Promise<Identity>;

/** Deletes the account at the identity provider: its email, name and sessions. */
export type IdentityRemoval = (userId: string) => Promise<void>;

const UNKNOWN: Identity = { name: null };

/**
 * A lookup that fails must not fail the request that needed the row: the
 * person gets a made-up nickname (users.ts), and can change it.
 */
export function clerkIdentity(secretKey: string | null): IdentityLookup {
  // With only CLERK_JWT_KEY set, tokens verify offline and there is no key to ask with.
  if (!secretKey) return async () => UNKNOWN;
  const clerk = createClerkClient({ secretKey });
  return async (userId) => {
    try {
      const user = await clerk.users.getUser(userId);
      return { name: user.username ?? null };
    } catch (err) {
      console.warn(
        `site: identity lookup failed for ${userId}:`,
        err instanceof Error ? err.message : err,
      );
      return UNKNOWN;
    }
  };
}

/** Null where there is no key to ask with: such an API cannot delete an account whole. */
export function clerkRemoval(secretKey: string | null): IdentityRemoval | null {
  if (!secretKey) return null;
  const clerk = createClerkClient({ secretKey });
  return async (userId) => {
    try {
      await clerk.users.deleteUser(userId);
    } catch (err) {
      // Already gone: an earlier try got this far.
      if ((err as { status?: number }).status !== 404) throw err;
    }
  };
}

/** The id of whoever has this address, lower case and whole, or null. */
export type EmailLookup = (email: string) => Promise<string | null>;

/**
 * Asked of the provider each time: the site keeps no copy of anybody's email.
 * An address nobody has shown to be theirs finds nobody.
 */
export function clerkByEmail(secretKey: string | null): EmailLookup {
  if (!secretKey) return async () => null;
  const clerk = createClerkClient({ secretKey });
  return async (email) => {
    const { data } = await clerk.users.getUserList({ emailAddress: [email] });
    const owner = data.find((user) =>
      user.emailAddresses.some(
        (a) =>
          a.emailAddress.toLowerCase() === email &&
          a.verification?.status === "verified",
      ),
    );
    return owner?.id ?? null;
  };
}

/** Development only: "aoife@example.com" is "dev_aoife", once she has signed in. */
export const devByEmail =
  (users: Pick<UsersRepo, "getUser">): EmailLookup =>
  async (email) => {
    const name = /^([^@]+)@example\.com$/.exec(email)?.[1];
    return name ? ((await users.getUser(`dev_${name}`))?.id ?? null) : null;
  };

/** Development only: "dev_aoife" is called "aoife", the name the token carried. */
export function devIdentity(): IdentityLookup {
  return async (userId) => ({
    name: userId.replace(/^dev_/, ""),
  });
}
