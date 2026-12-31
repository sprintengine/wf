import { useEffect } from "react";

/** Keeps the screen on while `on`: a phone that sleeps stops filming, and sending. */
export function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    const lock = navigator.wakeLock.request("screen").catch(() => null);
    return () => void lock.then((held) => held?.release());
  }, [on]);
}
