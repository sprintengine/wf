/**
 * The spot pages, loaded at their own address. A link from one spot to another
 * (a search, a place nearby, Back) draws the next one in its place, without
 * loading the site again. Any other link is left to the browser. Over the map,
 * src/PagesOverMap.tsx does the same.
 */
import React, { useEffect, useState } from "react";
import { spotIdFromPath } from "../force5/src/siteNav";
import { OPEN_EVENT } from "../shared/web/openPage";
import { followedLink } from "./PagesOverMap";

const SpotApp = React.lazy(() => import("../spot/web/SpotApp"));

const here = () => window.location.pathname + window.location.search;

export default function SpotPages() {
  const [at, setAt] = useState(here);
  useEffect(() => {
    /** From a spot to another page of a spot, and not a place on this one. */
    const takes = (url: URL) =>
      spotIdFromPath(window.location.pathname) !== null &&
      spotIdFromPath(url.pathname) !== null &&
      url.pathname + url.search !== here();
    const open = (url: URL) => {
      window.history.pushState(null, "", url);
      window.scrollTo(0, 0);
      setAt(here());
    };
    const click = (event: MouseEvent) => {
      const url = followedLink(event);
      if (!url || !takes(url)) return;
      event.preventDefault();
      open(url);
    };
    const asked = (event: Event) => {
      const url = new URL(
        (event as CustomEvent<string>).detail,
        window.location.href,
      );
      if (!takes(url)) return;
      event.preventDefault();
      open(url);
    };
    const pop = () => setAt(here());
    document.addEventListener("click", click);
    window.addEventListener(OPEN_EVENT, asked);
    window.addEventListener("popstate", pop);
    return () => {
      document.removeEventListener("click", click);
      window.removeEventListener(OPEN_EVENT, asked);
      window.removeEventListener("popstate", pop);
    };
  }, []);
  return <SpotApp key={at} />;
}
