/**
 * The name and the picture of whoever is signed in, for the top of every page
 * (ui/AccountFace.tsx) and the site menu. Kept on the device, so it is drawn
 * with the page rather than once the sign-in has loaded; RiderSync reads it
 * again from the account, and forgets it where nobody is signed in.
 */
import { useSyncExternalStore } from "react";
import type { User } from "../../site/shared/types";
import { useAccount } from "./account";
import { signedInHint } from "./signedIn";
import { faceOf } from "../../site/shared/face";

export interface Face {
  /** Null until the account has said what they are called. */
  name: string | null;
  src: string | null;
  /** Their picture, without a photo (site/shared/face.ts). */
  face?: number;
}

export const FACE_KEY = "wingfoil:face";
const NOBODY: Face = { name: null, src: null };

let face: Face | null | undefined;
const listeners = new Set<() => void>();

function read(): Face | null {
  try {
    const { name, src, face } = JSON.parse(
      globalThis.localStorage?.getItem(FACE_KEY) ?? "null",
    ) as Partial<Face>;
    return typeof name === "string"
      ? {
          name,
          src: typeof src === "string" ? src : null,
          ...(typeof face === "number" && { face }),
        }
      : null;
  } catch {
    return null;
  }
}

/** Keeps a member's own row's face as the account answers it, and gives the row back. */
export function keepFace<
  T extends Pick<User, "id" | "displayName" | "avatarUrl">,
>(user: T): T {
  set({ name: user.displayName, src: user.avatarUrl, face: faceOf(user) });
  return user;
}

export const forgetFace = () => set(null);

function set(next: Face | null) {
  face = next;
  try {
    if (next) globalThis.localStorage?.setItem(FACE_KEY, JSON.stringify(next));
    else globalThis.localStorage?.removeItem(FACE_KEY);
  } catch {
    // Storage blocked: it is read again on the next page.
  }
  for (const listener of [...listeners]) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Who is signed in, or null for nobody. */
export function useFace(): Face | null {
  const auth = useAccount();
  const kept = useSyncExternalStore(
    subscribe,
    () => (face === undefined ? (face = read()) : face),
    () => null,
  );
  if (auth?.loaded) return auth.signedIn ? (kept ?? NOBODY) : null;
  return signedInHint() ? (kept ?? NOBODY) : null;
}
