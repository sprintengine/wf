/**
 * A page whose code is a bundle of its own, drawn as soon as that is here and
 * as its outline (ui/PageOutline.tsx) until then.
 *
 * Not `React.lazy`: a lazy component suspends even when its code is already
 * here, and React holds back what replaces a fallback for up to 300 ms.
 */
import { useEffect, useState, type ComponentType } from "react";
import { PageOutline } from "../ui/PageOutline";

export interface LatePage<P extends object> {
  /** Asks for the code, before the page is opened or as it is. */
  load: () => Promise<unknown>;
  Page: ComponentType<P>;
}

let travelled = false;
/** Said as a page is opened in place of another, without loading the site. */
export const hasTravelled = () => void (travelled = true);

/**
 * A page opened in a tab that outlived a release asks for a file the release
 * replaced. Loading the address brings the new site, as the link would have
 * before pages were drawn in place. An address that was itself just loaded has
 * no more to gain from it, and is left to say that it failed.
 */
function reloadOnce(): boolean {
  if (!travelled) return false;
  window.location.reload();
  return true;
}

export function latePage<P extends object = { at: string }>(
  ask: () => Promise<{ default: ComponentType<P> }>,
): LatePage<P> {
  let Ready: ComponentType<P> | null = null;
  let asked: Promise<unknown> | null = null;
  const load = () =>
    (asked ??= ask().then(
      (bundle) => {
        Ready = bundle.default;
      },
      (reason: unknown) => {
        asked = null;
        throw reason;
      },
    ));
  function Page(props: P) {
    const [, drawn] = useState(0);
    const [failed, setFailed] = useState<{ reason: unknown } | null>(null);
    useEffect(() => {
      if (Ready) return;
      let here = true;
      load().then(
        () => here && drawn(1),
        (reason: unknown) => {
          if (here && !reloadOnce()) setFailed({ reason });
        },
      );
      return () => {
        here = false;
      };
    }, []);
    if (failed) throw failed.reason;
    return Ready ? <Ready {...props} /> : <PageOutline />;
  }
  return { load, Page };
}
