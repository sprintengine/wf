/**
 * Installing the site as an app (shared/web/install.ts), drawn: the offer on
 * the Spot finder and on a spot's page, and the sheet that says how on a phone
 * whose browser will not ask.
 *
 * Anything else that needs the site installed (notifications on an iPhone)
 * presses the same `useInstall().install` and draws its `dialog`.
 */
import {
  Ellipsis,
  Menu,
  Share,
  SquarePlus,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState, useSyncExternalStore, type ReactElement } from "react";
import { BRAND } from "../../site/shared/brand.js";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Dialog } from "../../ui/Dialog";
import { tv } from "../../ui/tv";
import {
  answerOffer,
  askToInstall,
  installState,
  isIosWay,
  onInstallChange,
  type InstallWay,
} from "./install";

const styles = tv({
  slots: {
    offer: "flex items-center gap-3 py-2.5 pr-1 pl-3",
    icon: "size-10 shrink-0 rounded-control",
    words: "m-0 min-w-0 flex-1 text-prose leading-tight font-semibold",
    steps: "m-0 grid list-none gap-4 p-0",
    step: "flex items-start gap-3.5 text-prose text-ink",
    number:
      "grid size-9 shrink-0 place-items-center rounded-full bg-well font-semibold tabular-nums",
    does: "min-w-0 flex-1 leading-9",
    press: "whitespace-nowrap",
    sign: "mr-1.5 inline-grid size-8 place-items-center rounded-control bg-well align-middle",
    name: "font-bold",
  },
});

/** A button to look for: its sign as the browser draws it, its name in bold. */
function Press({ sign: Sign, name }: { sign?: LucideIcon; name?: string }) {
  const s = styles();
  return (
    <span className={s.press()}>
      {Sign && (
        <span className={s.sign()}>
          <Sign {...ICON} />
        </span>
      )}
      {name && <strong className={s.name()}>{name}</strong>}
    </span>
  );
}

const ICON = { size: 18, strokeWidth: 1.75, "aria-hidden": true } as const;

const SHARE = (
  <>
    Tap <Press sign={Share} name="Share" />
  </>
);
const ADD = (
  <>
    Tap <Press sign={SquarePlus} name="Add to Home Screen" />
  </>
);
const BROWSER_MENU = <>Open your browser’s menu</>;

/** What to tap, in order: a few words each, the button among them. */
const STEPS: Record<InstallWay, readonly ReactElement[]> = {
  "safari-menu": [
    <>
      Tap <Press sign={Menu} /> <span className="sr-only">the menu</span> near
      the address bar
    </>,
    SHARE,
    ADD,
  ],
  "safari-dots": [
    <>
      Tap <Press sign={Ellipsis} /> <span className="sr-only">the menu</span>{" "}
      near the address bar
    </>,
    SHARE,
    ADD,
  ],
  "safari-share": [SHARE, ADD],
  "ios-chrome": [SHARE, ADD],
  "ios-other": [BROWSER_MENU, SHARE, ADD],
  android: [
    BROWSER_MENU,
    <>
      Tap <Press name="Install" /> or <Press name="Add to Home screen" />
    </>,
  ],
  "in-app": [
    <>
      Open <Press name={BRAND.host} /> in your browser
    </>,
    <>
      Tap <Press sign={Menu} /> <span className="sr-only">our menu</span> at the
      top
    </>,
    <>
      Tap <Press name="Install app" />
    </>,
  ],
};

/** How to install the site on this phone. */
export function InstallDialog({
  way,
  open,
  onClose,
}: {
  way: InstallWay;
  open: boolean;
  onClose: () => void;
}) {
  const s = styles();
  return (
    <Dialog open={open} title="Install app" onClose={onClose}>
      <ol className={s.steps()}>
        {STEPS[way].map((step, i) => (
          <li key={i} className={s.step()}>
            <span className={s.number()}>{i + 1}</span>
            <span className={s.does()}>{step}</span>
          </li>
        ))}
      </ol>
    </Dialog>
  );
}

/**
 * Installing, for anything that offers it: `way` is null where there is
 * nothing to offer, `install` is the press, and `dialog` is to be drawn
 * outside whatever closes on that press.
 */
export function useInstall(): {
  way: InstallWay | null;
  offered: boolean;
  install: () => void;
  dialog: ReactElement | null;
} {
  const { way, offered } = useSyncExternalStore(
    onInstallChange,
    installState,
    installState,
  );
  const [open, setOpen] = useState(false);
  return {
    way,
    offered,
    install: () =>
      void askToInstall().then((asked) => {
        if (asked) answerOffer();
        else setOpen(true);
      }),
    dialog: way && (
      <InstallDialog
        way={way}
        open={open}
        onClose={() => {
          setOpen(false);
          answerOffer();
        }}
      />
    ),
  };
}

/** The offer, once: closed or followed, it does not come back. */
export function InstallOffer({
  kind,
  className,
}: {
  /** `float` over the map, `soft` on a page. */
  kind?: "soft" | "float";
  className?: string;
}) {
  const { way, offered, install, dialog } = useInstall();
  const s = styles();
  return (
    <>
      {offered && (
        <Card
          kind={kind}
          pad="none"
          className={s.offer({ className })}
          role="region"
          aria-label="Install app"
          data-install-offer
          data-map-wall={kind === "float" || undefined}
        >
          <img
            className={s.icon()}
            src={`${BRAND.icons}icon-192.png`}
            width={40}
            height={40}
            alt=""
          />
          <p className={s.words()}>Get the app</p>
          {/* An iPhone's rider installs it; the button can only say how. */}
          <Button onClick={install}>
            {isIosWay(way) ? "See how" : "Install"}
          </Button>
          <Button
            variant="quiet"
            icon
            aria-label="Don’t install"
            onClick={answerOffer}
          >
            <X {...ICON} />
          </Button>
        </Card>
      )}
      {dialog}
    </>
  );
}
