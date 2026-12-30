/**
 * The marketplace shell: auth, routing, the top bar, and the page for the URL.
 * `src/main.tsx` lazy-loads this for any path under /market, so the map
 * bundle never pays for it and vice versa.
 */
import { useEffect } from "react";
import { MarketAuthProvider } from "./auth";
import { tv } from "../../ui/tv";
import { MarketHeader, NotFound } from "./components";
import BrowsePage from "./pages/BrowsePage";
import ListingPage from "./pages/ListingPage";
import MePage from "./pages/MePage";
import SellPage from "./pages/SellPage";
import SellerPage from "./pages/SellerPage";
import { matchRoute, useLocation } from "./router";

export const shellStyles = tv({
  slots: {
    root: "flex min-h-dvh flex-col bg-ground font-body text-prose text-ink antialiased",
    // The whole width, in the top bar's own gutters, as a spot's page is: the
    // page starts under the wordmark and ends under the menu. Neither gutter goes under a notch, and the
    // foot clears a home bar: `px-safe-*` and `pb-safe-*` take the device's
    // own inset where it is the larger. The page has no footer, as no other
    // page of the site has one: the top bar and the menu are the ways on.
    page: "flex w-full flex-1 flex-col px-safe-6 pb-safe-12 max-wide:px-safe-4",
    main: "flex min-w-0 flex-1 flex-col gap-8 pt-8 max-wide:gap-6 max-wide:pt-5",
  },
  variants: {
    // A form is read down a column, not across a page: it stops well short of
    // the page's width and sits in the middle of what is left.
    narrow: { true: { main: "mx-auto w-full max-w-form" } },
  },
});

export default function MarketApp() {
  return (
    <MarketAuthProvider>
      <Shell />
    </MarketAuthProvider>
  );
}

function Shell() {
  const { pathname } = useLocation();
  const route = matchRoute(pathname);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  // One filled action per view: the header's Sell is it, except on the pages
  // that bring a primary of their own (contact the seller, publish, sign in).
  const accentSell = route.page === "browse" || route.page === "seller";
  const narrow = route.page === "sell" || route.page === "edit";
  const styles = shellStyles({ narrow });

  return (
    <div className={styles.root()}>
      <MarketHeader accentSell={accentSell} />
      <div className={styles.page()}>
        <main id="market-main" className={styles.main()}>
          <Page route={route} />
        </main>
      </div>
    </div>
  );
}

function Page({ route }: { route: ReturnType<typeof matchRoute> }) {
  switch (route.page) {
    case "browse":
      return <BrowsePage />;
    case "listing":
      return <ListingPage id={route.id} />;
    // Keyed, so leaving one listing's edit form for a new listing (or another
    // listing's) starts a fresh form rather than reusing the last one's fields.
    case "sell":
      return <SellPage key="new" />;
    case "edit":
      return <SellPage key={`edit:${route.id}`} editId={route.id} />;
    case "me":
      return <MePage tab={route.tab} />;
    case "seller":
      return <SellerPage id={route.id} />;
    default:
      return <NotFound />;
  }
}
