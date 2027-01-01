/**
 * The one site menu, in every app.
 *
 * wingfoil.ie is three bundles on one origin and `src/main.tsx` chooses between
 * them from the pathname, so the menu's rows are plain `<a href>`: moving
 * between the map, the marketplace and the community is a page load by
 * construction, and a client router cannot do it. Inside each app its own
 * router still owns its own routes.
 *
 * The map imports this through `force5/src`; the marketplace and the community
 * import this file directly, so no bundle picks up another by importing a
 * barrel. It reads the kit file by file for the same reason.
 *
 * Drawn from ui/ and the theme, like the pages it sits in: ui/theme.css scans
 * this one file of force5/src (and none of the map's), so its classes resolve
 * in every bundle.
 *
 * The menu is a drawer from the right, where its button is at the far right
 * of the top bar on every page (ui/TopBar.tsx): a modal <dialog> over the
 * kit's backdrop, so the focus is trapped in it and the page behind is inert.
 * A quiet sheet: the wordmark, the rider's face and a close button at the
 * bar's height, the site's navigation in groups that space alone keeps apart, with one line
 * icon a row and no rules between them, the page you are on on a soft pill,
 * and at the foot small links to the privacy policy, the terms and support. Light, Dark or Auto is
 * the first part of Settings (src/SettingsPage.tsx). A finger can push it back
 * off to the right.
 *
 * Beside its button, on every page but the chart, is the face of whoever is signed in
 * (ui/AccountFace.tsx), the way to their account, or a figure that signs in.
 *
 * The navigation is one menu, in one order, wherever it is opened: the
 * forecast, what riders share, help, then your account and Settings last
 * (force5/src/siteNav.ts). The chart's layers are not in it: they are
 * its Layers sheet (src/LayersSheet.tsx), from the button beside the menu's.
 */
import { Menu, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Bell } from "../../ui/Bell";
import { AccountFace, AccountLink, useSignIn } from "../../ui/AccountFace";
import { useFadeOut } from "../../ui/Backdrop";
import { Button } from "../../ui/Button";
import { backdropPress, onBackdrop } from "../../ui/Dialog";
import { Pressable } from "../../ui/Pressable";
import { RING, tv } from "../../ui/tv";
import { Wordmark } from "../../ui/Wordmark";
import { ChartGlyph } from "../../shared/web/ChartGlyph";
import { FEATURES, type SiteFeatures } from "../../shared/web/features";
import { useInstall } from "../../shared/web/InstallOffer";
import {
  about,
  account,
  beacon,
  community,
  friends,
  installApp,
  lostFound,
  track,
  trophy,
  market,
  settings,
  spotFinder,
  starsFrom,
  tour,
  useWithAi,
  webcam,
  windMap,
  type GlyphDef,
} from "../../shared/web/glyphSet";
import {
  INFO_PAGES,
  FINDER_HREF,
  siteNavGroups,
  type SiteNavId,
  type SiteNavRow,
  type SitePageId,
} from "./siteNav";
import { BRAND } from "../../site/shared/brand.js";

/*
 * The one hook left on the menu, and it draws nothing: e2e/site-menu.spec.ts
 * finds the menu by it, to hide it and to ask whether a tap landed on it.
 */
const HOOK = "f5-site-menu";

/** Each row's glyph, beside its name in the drawer. */
const ROW_GLYPH: Record<SiteNavRow["id"], GlyphDef> = {
  chart: windMap,
  finder: spotFinder,
  account,
  settings,
  about,
  stars: starsFrom,
  tour,
  market,
  community,
  "lost-found": lostFound,
  sessions: track,
  friends,
  leaderboards: trophy,
  contributions: beacon,
  "add-webcam": webcam,
  ai: useWithAi,
};

/*
 * How a finger puts the drawer away. A press has to travel a few pixels to the
 * right, and more right than up or down, before it is a drag at all: a tap on a
 * row, or a scroll down a long list, is not one. Let go past CLOSE_AT pixels,
 * or flicked faster than FLICK pixels a millisecond, it shuts; otherwise it
 * springs back.
 */
export const DRAG = { SLOP: 8, CLOSE_AT: 70, FLICK: 0.5 } as const;

export const siteMenuStyles = tv({
  slots: {
    root: `${HOOK} pointer-events-auto relative inline-flex items-center gap-2 max-wide:gap-1`,
    /*
     * The drawer: the full height of the screen at the right edge, on the
     * ground, its corners facing the page rounded to a sheet's, one soft
     * shadow (and in dark a faint edge). Its list, the small links at its
     * end, scrolls under the head, and the vertical pan is left to the
     * browser so a sideways drag is the script's.
     */
    drawer: [
      "fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-90 max-w-11/12 open:flex open:flex-col",
      "overscroll-contain touch-pan-y",
      "rounded-l-dialog border-0 bg-ground p-0 shadow-sheet dark:ring-1 dark:ring-line",
      "pt-safe-0 pb-safe-0 font-body text-ink",
      "backdrop:scrim drawer-slide",
    ],
    // The wordmark, the face of whoever is signed in and the close button, at
    // the top bar's height. Space, not a rule, sets it off from the rows.
    head: "flex h-16 shrink-0 items-center justify-between gap-3 pr-3 pl-6 max-wide:h-14 max-wide:pl-5",
    brand: ["rounded-control text-ink no-underline", RING],
    account: "flex items-center gap-1",
    body: "flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pt-1",
    /*
     * A group of rows. No name is drawn over it: the space before it, far
     * wider than the space between its rows, is what sets it apart.
     */
    list: "m-0 mt-4 flex list-none flex-col gap-0.5 p-0 first:mt-0",
    /*
     * A row: a name with its line icon, the height of touch, on a soft pill
     * under the pointer. No rule between rows.
     */
    row: [
      "flex h-touch w-full items-center justify-start gap-3 rounded-control px-3",
      "font-body text-prose font-medium text-ink no-underline",
      "transition-colors duration-fast not-disabled:hover:bg-sunken",
      RING,
    ],
    glyph: "inline-flex size-5 shrink-0 items-center justify-center text-ink-2",
    // A quiet "Preview" at the end of a section's row that is not finished,
    // or "Coming soon" on one that cannot be opened yet.
    preview:
      "ml-auto rounded-full bg-sunken px-2 py-0.5 font-body text-label font-medium text-ink-muted",
    foot: "mt-auto shrink-0 px-3 pt-5 pb-5 max-wide:px-2",
    // Privacy, Terms and Support: small plain links in a line, each a
    // finger's height on a touch screen.
    links: "m-0 flex list-none flex-wrap gap-x-4 p-0",
    link: [
      "inline-flex items-center rounded-control font-body text-label font-medium text-ink-muted no-underline",
      "transition-colors duration-fast hover:text-ink pointer-coarse:min-h-touch",
      RING,
    ],
  },
  variants: {
    /*
     * The page you are on: on the soft pill and in semibold, so the state is
     * not said by colour alone. The machine-readable half is
     * `aria-current="page"`.
     */
    current: { true: { row: "bg-sunken font-semibold", glyph: "text-ink" } },
    // Named and not a link: quieter, and nothing under the pointer.
    soon: {
      true: {
        row: "text-ink-muted not-disabled:hover:bg-transparent",
        glyph: "text-ink-muted",
      },
    },
  },
});

/** A finger on the drawer: where it went down, and how it has moved since. */
interface Drag {
  id: number;
  x0: number;
  y0: number;
  dx: number;
  /** When it last moved, and how fast, in pixels a millisecond. */
  at: number;
  speed: number;
  /** Past the slop, and to the right: the drawer follows it. */
  active: boolean;
}

/**
 * Whether a drag let go here puts the drawer away: far enough, or a flick.
 * A flick has to have moved lately, so a drag held still before it is let go
 * springs back unless it is past the line.
 */
export function dragCloses(
  drag: { dx: number; speed: number; at: number },
  now: number,
): boolean {
  const flick = now - drag.at < 100 && drag.speed > DRAG.FLICK;
  return drag.dx > DRAG.CLOSE_AT || (flick && drag.dx > 2 * DRAG.SLOP);
}

/** A plain press: not one for a new tab or window, nor a middle click. */
const plainPress = (event: ReactMouseEvent) =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;

/**
 * The site's navigation, the same rows in the same order on every page, in
 * its groups (siteNavGroups). Each group is a list named for a screen reader; the eye sees only
 * the space between them. Each is a link with its line icon, and the page you are on is
 * marked. Only the sections switched on in this build are drawn: with the
 * marketplace off (shared/web/features.ts), nothing of it is; the community
 * off stays, as "Coming soon", and is no link. On, the community says "Preview".
 */
export function SiteNav({
  current,
  go = {},
  features = FEATURES,
  first,
  onFollow,
  onInstall,
}: {
  current: SitePageId | null;
  /**
   * The map's own way to a row, in place of the page load, where the page
   * has one: the chart and the spot finder are one bundle, and
   * About and the tour are theirs. A press for a new tab is still
   * the browser's.
   */
  go?: Partial<Record<SiteNavId, () => void>>;
  features?: Pick<SiteFeatures, "market" | "community"> &
    Partial<Omit<SiteFeatures, "gust">>;
  /** Handed the first row, for the drawer to focus as it opens. */
  first?: (el: HTMLAnchorElement | null) => void;
  /** Following a row: the drawer shuts. */
  onFollow?: () => void;
  /** Installing the site, on a phone where it is not installed yet. */
  onInstall?: () => void;
}) {
  const styles = siteMenuStyles();
  const row = ({ id, href, label, soon }: SiteNavRow, index: number) => {
    const here = id === current;
    const own = go[id as SiteNavId];
    const preview = id === "community";
    const s = siteMenuStyles({ current: here, soon });
    if (soon)
      return (
        <li key={id}>
          <span className={s.row()}>
            <span className={s.glyph()}>
              <ChartGlyph glyph={ROW_GLYPH[id]} />
            </span>
            {label}
            <span className={s.preview()}>Coming soon</span>
          </span>
        </li>
      );
    return (
      // On a phone the chart is here alone, for whoever wants it: the
      // finder's Map and List are the top bar's. Its tour is not.
      <li key={id} className={id === "tour" ? "max-wide:hidden" : undefined}>
        <a
          ref={index === 0 ? first : undefined}
          className={s.row()}
          href={href}
          aria-current={here ? "page" : undefined}
          // A mouse dragging a link drags the link itself, and the drawer
          // never hears the drag that would push it away.
          draggable={false}
          // Following a row closes the menu: the map, kept under the page the
          // row opens (src/PagesOverMap.tsx), comes back with its menu shut.
          // The page you are on is not opened again, only the menu shut.
          onClick={(event) => {
            if (plainPress(event) && (here || own)) {
              event.preventDefault();
              onFollow?.();
              if (!here) own?.();
              return;
            }
            onFollow?.();
          }}
        >
          <span className={s.glyph()}>
            <ChartGlyph glyph={ROW_GLYPH[id]} />
          </span>
          {label}
          {/* For the eye only, so the row's name stays the section's own. */}
          {preview && (
            <span className={s.preview()} aria-hidden="true">
              Preview
            </span>
          )}
        </a>
      </li>
    );
  };
  let index = 0;
  return (
    <nav aria-label="Site">
      {siteNavGroups(features).map((group) => (
        <ul key={group.name} className={styles.list()} aria-label={group.name}>
          {group.rows.map((entry) => row(entry, index++))}
          {group.name === "Help" && onInstall && (
            <li>
              <Pressable className={styles.row()} onClick={onInstall}>
                <span className={styles.glyph()}>
                  <ChartGlyph glyph={installApp} />
                </span>
                Install app
              </Pressable>
            </li>
          )}
        </ul>
      ))}
    </nav>
  );
}

export function SiteMenu({
  /**
   * The page this is, of the navigation's and the sections', or null for a
   * page that is neither (a spot's). Named by the caller rather than read from
   * the URL during render: each app already knows which one it is, and
   * deriving it here would make the menu depend on the location twice over.
   */
  current,
  /** The page's own way to a row of the navigation (`SiteNav`'s `go`). */
  go,
  /** Which sections are switched on: the build's, unless a test says. */
  features = FEATURES,
  /** The account beside the button. The chart has it in the menu alone. */
  accountBeside = true,
}: {
  current: SitePageId | null;
  go?: Partial<Record<SiteNavId, () => void>>;
  accountBeside?: boolean;
  features?: Pick<SiteFeatures, "market" | "community">;
}) {
  const [open, setOpen] = useState(false);
  // Kept the slide's length after it shuts, so it can slide out.
  const shown = useFadeOut(open);
  const drawerId = useId();
  const drawer = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const firstRow = useRef<HTMLElement | null>(null);
  /** The menu was opened from the keyboard (Enter or Space on the button). */
  const byKey = useRef(false);
  const drag = useRef<Drag | null>(null);
  // A drag ends in a click on whatever it let go over: that click is the
  // drag's, not a press of the row.
  const dragged = useRef(false);
  const [press] = useState(() => backdropPress(() => drawer.current));

  /*
   * Shut at once, here rather than in an effect: a tool's dialog opens in the
   * same breath, and must find this one closed and the focus on the trigger,
   * to give it back there when it shuts in turn.
   */
  const close = useCallback(() => {
    const el = drawer.current;
    if (el) {
      // Whatever a finger left on it goes, so it slides out from there.
      el.style.transition = "";
      el.style.transform = "";
      if (el.open) el.close();
    }
    drag.current = null;
    setOpen(false);
    trigger.current?.focus();
  }, []);

  useEffect(() => {
    const el = drawer.current;
    if (!open || !el) return;
    if (!el.open) el.showModal();
    // The browser focuses the close button, and rings it. Opened from the
    // keyboard, the first row takes the focus, ringed so the keys can see
    // where they are; opened with a mouse or a finger, the drawer holds it
    // itself, and nothing is ringed until a key is pressed.
    if (byKey.current) firstRow.current?.focus();
    else el.focus({ preventScroll: true });
    // The page under it holds still while it is open.
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // The map has a global Escape handler of its own, which closes the
      // search, the spot card or the sheet. Capturing on the document and
      // stopping there is what makes Escape with this menu open mean "close
      // this menu" and nothing else.
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      root.style.overflow = overflow;
    };
  }, [open, close]);

  // Unmounted while open (a page swapped under it), it lets the page go.
  useEffect(() => () => drawer.current?.close(), []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDialogElement>) => {
    press.down(event);
    dragged.current = false;
    if (event.button !== 0 || onBackdrop(drawer.current, event)) return;
    drag.current = {
      id: event.pointerId,
      x0: event.clientX,
      y0: event.clientY,
      dx: 0,
      at: event.timeStamp,
      speed: 0,
      active: false,
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDialogElement>) => {
    const d = drag.current;
    const el = drawer.current;
    if (!d || !el || event.pointerId !== d.id) return;
    const dx = event.clientX - d.x0;
    const dy = event.clientY - d.y0;
    if (!d.active) {
      if (Math.abs(dx) < DRAG.SLOP && Math.abs(dy) < DRAG.SLOP) return;
      // Down, up or to the left: a scroll or a slip, not a drag.
      if (dx < 0 || Math.abs(dy) >= Math.abs(dx)) {
        drag.current = null;
        return;
      }
      d.active = true;
      // Held on the drawer however far the finger strays. A pointer the
      // browser no longer knows (a scripted one) cannot be held, and the
      // drag goes on without.
      try {
        el.setPointerCapture(event.pointerId);
      } catch {
        // Nothing to hold.
      }
      el.style.transition = "none";
    }
    const next = Math.max(0, dx);
    const dt = event.timeStamp - d.at;
    // Events can come in the same millisecond; a finger never moves in none.
    d.speed = (next - d.dx) / Math.max(dt, 1);
    d.dx = next;
    d.at = event.timeStamp;
    el.style.transform = `translateX(${next}px)`;
  };

  const onPointerEnd = (event: ReactPointerEvent<HTMLDialogElement>) => {
    const d = drag.current;
    const el = drawer.current;
    if (!d || event.pointerId !== d.id) return;
    drag.current = null;
    if (!d.active || !el) return;
    dragged.current = true;
    if (event.type === "pointerup" && dragCloses(d, event.timeStamp)) close();
    else {
      // Back to where it was, at the drawer's own pace.
      el.style.transition = "";
      el.style.transform = "";
    }
  };

  const styles = siteMenuStyles();
  const account = useSignIn();
  const { way, install, dialog: installDialog } = useInstall();

  return (
    <div className={styles.root()}>
      {/* The community has a bell of its own, and the marketplace a button of
          its own that a phone's bar has no room for the bell beside. */}
      {accountBeside && current !== "community" && (
        <Bell
          className={current === "market" ? "max-wide:hidden" : undefined}
        />
      )}
      <AccountFace {...account} beside={accountBeside} />
      <Button
        ref={trigger}
        icon
        // The label stays put; `aria-expanded` is what says open or closed.
        aria-label="Site menu"
        aria-expanded={open}
        // The drawer only exists while it is open (or sliding out).
        aria-controls={open ? drawerId : undefined}
        onClick={(event) => {
          // A click the keyboard made counts none.
          byKey.current = event.detail === 0;
          setOpen(true);
        }}
      >
        <Menu size={18} strokeWidth={1.75} aria-hidden="true" />
      </Button>
      {shown && (
        <dialog
          ref={drawer}
          id={drawerId}
          // Focusable, to hold the focus as a mouse or a finger opens it.
          tabIndex={-1}
          aria-label="Site menu"
          className={styles.drawer()}
          onCancel={(event) => {
            // Escape, where the document's listener did not hear it first.
            // Closed by `open` going false, not by the browser, so the state
            // and the screen cannot disagree.
            event.preventDefault();
            close();
          }}
          onKeyDown={(event) => {
            // The page behind is inert, but a modal lets Tab out past its last
            // row to the browser's own chrome. Round the drawer instead.
            if (event.key !== "Tab") return;
            const rows = [
              ...event.currentTarget.querySelectorAll<HTMLElement>(
                "a[href], button:not(:disabled)",
              ),
            ];
            const edge = event.shiftKey ? rows[0] : rows[rows.length - 1];
            if (document.activeElement !== edge) return;
            event.preventDefault();
            (event.shiftKey ? rows[rows.length - 1] : rows[0])?.focus();
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onClickCapture={(event) => {
            if (!dragged.current) return;
            dragged.current = false;
            event.preventDefault();
            event.stopPropagation();
          }}
          onClick={(event) => {
            if (press.click(event)) close();
          }}
        >
          <div className={styles.head()}>
            <a
              href={FINDER_HREF}
              className={styles.brand()}
              aria-label={`${BRAND.name}, the Spot finder`}
              draggable={false}
              onClick={(event) => {
                if (plainPress(event) && go?.finder) {
                  event.preventDefault();
                  close();
                  go.finder();
                } else close();
              }}
            >
              <Wordmark />
            </a>
            <div className={styles.account()}>
              <AccountLink
                // The sign-in opens on the page, which a modal drawer covers.
                onSignIn={() => {
                  close();
                  account.signIn();
                }}
              />
              <Button
                variant="quiet"
                icon
                aria-label="Close menu"
                onClick={close}
              >
                <X size={18} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </div>
          </div>
          <div className={styles.body()}>
            <SiteNav
              current={current}
              go={go}
              features={features}
              first={(el) => {
                firstRow.current = el;
              }}
              onFollow={close}
              // Its sheet opens on the page, which a modal drawer covers.
              onInstall={
                way
                  ? () => {
                      close();
                      install();
                    }
                  : undefined
              }
            />
            <div className={styles.foot()}>
              <ul className={styles.links()} aria-label="About this site">
                {INFO_PAGES.map((page) => (
                  <li key={page.id}>
                    <a
                      className={styles.link()}
                      href={page.href}
                      draggable={false}
                      // Shut as a row does: the page opens over the map, and
                      // the way back finds the menu closed.
                      onClick={close}
                    >
                      {page.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </dialog>
      )}
      {installDialog}
    </div>
  );
}
