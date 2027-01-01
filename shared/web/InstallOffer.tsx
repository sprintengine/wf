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
  EllipsisVertical,
  ExternalLink,
  Menu,
  Share,
  SquarePlus,
  X,
} from "lucide-react";
import {
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from "react";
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
    step: "flex items-center gap-3.5 text-prose leading-snug font-semibold text-ink",
    sign: "grid size-9 shrink-0 place-items-center rounded-control bg-well",
  },
});

interface Step {
  does: string;
  sign: ReactNode;
}

const ICON = { size: 18, strokeWidth: 1.75, "aria-hidden": true } as const;

const SHARE: Step = { does: "Tap Share", sign: <Share {...ICON} /> };
const ADD: Step = {
  does: "Tap Add to Home Screen",
  sign: <SquarePlus {...ICON} />,
};

/** What to tap, in order: a few words each, beside the sign to look for. */
const STEPS: Record<InstallWay, readonly Step[]> = {
  "safari-menu": [
    { does: "Tap the three lines by the address", sign: <Menu {...ICON} /> },
    SHARE,
    ADD,
  ],
  "safari-dots": [
    { does: "Tap the three dots by the address", sign: <Ellipsis {...ICON} /> },
    SHARE,
    ADD,
  ],
  "safari-share": [SHARE, ADD],
  "ios-chrome": [SHARE, ADD],
  "ios-other": [
    { does: "Open your browser’s menu", sign: <Menu {...ICON} /> },
    SHARE,
    ADD,
  ],
  android: [
    {
      does: "Open your browser’s menu",
      sign: <EllipsisVertical {...ICON} />,
    },
    {
      does: "Tap Install or Add to Home screen",
      sign: <SquarePlus {...ICON} />,
    },
  ],
  "in-app": [
    {
      does: `Open ${BRAND.host} in your browser`,
      sign: <ExternalLink {...ICON} />,
    },
    { does: "Open our menu", sign: <Menu {...ICON} /> },
    { does: "Tap Install app", sign: <SquarePlus {...ICON} /> },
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
        {STEPS[way].map(({ does, sign }) => (
          <li key={does} className={s.step()}>
            <span className={s.sign()}>{sign}</span>
            {does}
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
