/**
 * Met Éireann's warnings for the map: the `warnings` job's file
 * (force5/src/warnings.ts), read when the map opens and again every five
 * minutes while the tab is in view, as the forecast pointers are. Null until
 * it has been read, and whenever it cannot be: the map then shows no
 * warnings, and its link to Met Éireann's page, as before.
 */
import { useEffect, useState } from "react";
import { REVALIDATE_MS } from "../force5/src/revalidate";
import { UK_WARNINGS_PATH } from "../force5/src/ukWarnings";
import { FEATURES } from "../shared/web/features";
import { forecastUrl } from "../force5/src/urls";
import {
  WARNINGS_URL,
  readWarningsManifest,
  withBritain,
  type WarningsManifest,
} from "../force5/src/warnings";

async function read(
  url: string,
  signal?: AbortSignal,
): Promise<WarningsManifest | null> {
  try {
    const response = await fetch(url, {
      cache: "no-cache",
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(20000)])
        : AbortSignal.timeout(20000),
    });
    return response.ok ? readWarningsManifest(await response.json()) : null;
  } catch {
    return null;
  }
}

/** With Britain's places on the map, the Met Office's warnings too. */
export async function loadWarnings(
  signal?: AbortSignal,
  britain = FEATURES.britain,
): Promise<WarningsManifest | null> {
  const irish = read(forecastUrl(WARNINGS_URL), signal);
  if (!britain) return irish;
  return withBritain(
    await irish,
    await read(`${import.meta.env.BASE_URL}${UK_WARNINGS_PATH}`, signal),
  );
}

export function useWarnings(): WarningsManifest | null {
  const [manifest, setManifest] = useState<WarningsManifest | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      loadWarnings(abort.signal).then((next) => {
        if (abort.signal.aborted) return;
        // The same file again keeps the same object, so nothing re-rates.
        setManifest((was) =>
          next &&
          was &&
          was.generatedAt === next.generatedAt &&
          was.britain?.generatedAt === next.britain?.generatedAt
            ? was
            : next,
        );
      });
    };
    refresh();
    const timer = window.setInterval(refresh, REVALIDATE_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      abort.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return manifest;
}
