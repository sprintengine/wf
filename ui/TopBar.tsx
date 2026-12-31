/**
 * The one top bar, on every page that has a head: the finder, the chart, a
 * spot's page, Our model, explained, the spot index, Use with AI. The wordmark
 * at the left (it goes home), then at the right one outlined button for the
 * other view (Chart, or Spots on the chart; on what was pressed on the map, the
 * way back to it), light or dark, the search, and
 * the site menu at the far right, with the face of whoever is signed in. The
 * search is beside the menu on every page, over a map too (src/App.tsx). 64px tall, 56 on a phone, with one
 * hairline under it and nothing heavier. On a phone the search folds into a
 * round button, light or dark moves into the menu, and there is no Chart.
 *
 *   <TopBar
 *     search={<SpotSearch onPick={…} />}
 *     view={{ to: "chart", href: CHART_HREF }}
 *     menu={<SiteMenu current="finder" />}
 *   />
 */
import { ArrowLeft, List, Map as MapIcon } from "lucide-react";
import type { MouseEvent, ReactNode, Ref } from "react";
import { Button } from "./Button";
import { ThemeButton } from "./ThemeButton";
import { RING, tv } from "./tv";
import { Wordmark } from "./Wordmark";
import { BRAND } from "../site/shared/brand";

export const topBarStyles = tv({
  slots: {
    base: [
      "relative z-header flex h-16 shrink-0 items-center gap-2.5 border-0 border-b border-line bg-ground px-safe-6 font-body text-ink",
      "max-wide:h-14 max-wide:gap-2 max-wide:px-safe-4",
    ],
    brand: ["shrink-0 rounded-control text-ink no-underline", RING],
    search: "min-w-0",
    gap: "flex-1",
    actions: "flex items-center gap-2 max-wide:gap-1",
    view: "max-wide:px-3.5",
    // On a phone with a section's own actions beside it, the button to the
    // other view keeps its glyph and its name for a screen reader only.
    viewWord: "",
    theme: "max-wide:hidden",
  },
  variants: {
    crowded: {
      true: {
        view: "max-wide:w-control-md max-wide:px-0",
        viewWord: "max-wide:sr-only",
      },
    },
  },
});

export interface TopBarView {
  /** The other view: the full chart, the list of spots, or back to the map. */
  to: "chart" | "spots" | "map";
  href: string;
  /** In place of following the link, where the page can open it itself. */
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}

export interface TopBarProps {
  /** Where the wordmark goes: home, the Spot finder. */
  home?: string;
  /** In place of following the wordmark's link. */
  onHome?: (event: MouseEvent<HTMLAnchorElement>) => void;
  /** The search (ui/SpotSearch.tsx). */
  search?: ReactNode;
  /** A section's own few actions (the marketplace's Sell, the community's
   * bell), before the button to the other view. */
  actions?: ReactNode;
  /** The button to the other view. */
  view?: TopBarView;
  /** Light or dark, on a computer; on a phone Settings carries it. */
  theme?: boolean;
  /** The site menu (force5/src/SiteMenu.tsx), at the far right. */
  menu: ReactNode;
  className?: string;
  ref?: Ref<HTMLElement>;
}

const VIEWS = {
  chart: { word: "Chart", title: "The full chart", Glyph: MapIcon },
  spots: { word: "Spots", title: "The list of spots", Glyph: List },
  map: { word: "Map", title: "Back to the map", Glyph: ArrowLeft },
} as const;

/** Following a link the page would rather open itself, but not into a new tab. */
const plainClick = (event: MouseEvent) =>
  !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) &&
  event.button === 0;

export function TopBar({
  home = "/",
  onHome,
  search,
  actions,
  view,
  theme = true,
  menu,
  className,
  ref,
}: TopBarProps) {
  const s = topBarStyles({ crowded: !!actions });
  const shown = view && VIEWS[view.to];
  return (
    <header className={s.base({ className })} ref={ref} data-top-bar>
      <a
        href={home}
        className={s.brand()}
        aria-label={`${BRAND.name}, the Spot finder`}
        onClick={
          onHome
            ? (event) => {
                if (!plainClick(event)) return;
                event.preventDefault();
                onHome(event);
              }
            : undefined
        }
      >
        <Wordmark />
      </a>
      <span className={s.gap()} />
      {actions && <div className={s.actions()}>{actions}</div>}
      {view && shown && (
        <Button
          href={view.href}
          className={s.view({
            // No full chart on a phone: its map is the finder's.
            className: view.to === "chart" ? "max-wide:hidden" : undefined,
          })}
          title={shown.title}
          aria-label={view.to === "map" ? shown.title : undefined}
          onClick={
            view.onClick
              ? (event: MouseEvent<HTMLAnchorElement>) => {
                  if (!plainClick(event)) return;
                  event.preventDefault();
                  view.onClick?.(event);
                }
              : undefined
          }
          data-view-switch={view.to}
        >
          <shown.Glyph size={18} strokeWidth={1.75} aria-hidden="true" />
          <span className={s.viewWord() || undefined}>{shown.word}</span>
        </Button>
      )}
      {theme && <ThemeButton className={s.theme()} />}
      {search && <div className={s.search()}>{search}</div>}
      {menu}
    </header>
  );
}
