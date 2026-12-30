/**
 * Deleting an account. The person's row is emptied and renamed first, which
 * signs them out of everything (signOutForgotten), then each section lets go
 * of what it kept, and last the identity provider deletes the sign-in itself.
 * Every step can be run again, so a delete that failed half way is finished by
 * asking again.
 *
 * What they wrote in threads and reviews stays, as a former member's: taking
 * it out would leave the replies to it answering nothing.
 */
import type { Context, MiddlewareHandler } from "hono";
import type { AuthVariables } from "../../market/api/src/auth.js";
import type { UsersRepo } from "./repo.js";
import type { RidersRepo } from "./riders.js";
import type { People } from "./users.js";

type Env = { Variables: AuthVariables };

export interface ForgetDeps {
  people: People;
  riders: Pick<RidersRepo, "forget">;
  /** Each section's part. Answers the storage keys of the photos it let go. */
  sections: ((userId: string) => Promise<string[]>)[];
  deletePhoto(key: string): Promise<void>;
}

/** DELETE /me. */
export function forgetHandler(deps: ForgetDeps) {
  const { people, riders, sections, deletePhoto } = deps;
  return async (c: Context<Env>) => {
    const userId = c.var.userId!;
    const removeIdentity = people.removeIdentity;
    // Said before anything is touched: half an account is worse than none.
    if (!removeIdentity)
      return c.json(
        {
          error: "not_configured",
          message: "Accounts cannot be deleted here yet.",
        },
        503,
      );
    await people.users.forgetUser(userId);
    await riders.forget(userId);
    for (const forget of sections) {
      const keys = await forget(userId);
      const gone = await Promise.allSettled(keys.map((k) => deletePhoto(k)));
      gone.forEach((result, i) => {
        // The row that named it is gone, so this line is what is left to go by.
        if (result.status === "rejected")
          console.error(
            `site: a deleted account's photo is still stored: ${keys[i]}`,
          );
      });
    }
    try {
      await removeIdentity(userId);
    } catch (err) {
      console.error(`site: the sign-in of ${userId} was not deleted`, err);
      return c.json(
        {
          error: "identity",
          message:
            "Everything here is deleted, but your sign-in is not yet. Try again in a moment.",
        },
        502,
      );
    }
    return c.body(null, 204);
  };
}

/**
 * A session outlives its account by up to a minute, on any device. Until it
 * runs out its owner is nobody, so nothing writes to an emptied row. The one
 * thing they may still do is finish deleting. Put it straight after
 * optionalAuth.
 */
export function signOutForgotten(users: UsersRepo): MiddlewareHandler<Env> {
  return async (c, next) => {
    const finishing = c.req.method === "DELETE" && c.req.path === "/api/me";
    if (c.var.userId && !finishing && (await users.isForgotten(c.var.userId)))
      c.set("userId", null);
    await next();
  };
}
