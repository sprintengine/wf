/**
 * Installing the site as an app (shared/web/install.ts), drawn: the offer on
 * the Spot finder and on a spot's page, and the sheet that says how on a phone
 * whose browser will not ask.
 *
 * Anything else that needs the site installed (notifications on an iPhone)
 * presses the same `useInstall().install` and draws its `dialog`.
 */
import { EllipsisVertical, Share, SquarePlus, X } from "lucide-react";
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
import { favourites } from "./favourites";
import {
  answerOffer,
  askToInstall,
  installState,
  isIosWay,
  onInstallChange,
  type InstallWay,
} from "./install";
import { canSignIn, signedInHint } from "./signedIn";

const styles = tv({
  slots: {
    offer: "flex items-center gap-3 py-2.5 pr-1 pl-3",
    icon: "size-10 shrink-0 rounded-control",
    words: "m-0 min-w-0 flex-1 text-prose leading-tight font-semibold",
    steps: "m-0 grid list-none gap-4 p-0",
    step: "grid grid-cols-notice items-start gap-x-3.5",
    sign: "grid size-9 place-items-center rounded-control bg-well text-body font-semibold text-ink tabular-nums",
    does: "m-0 self-center text-prose leading-snug font-semibold text-ink",
    where: "m-0 mt-0.5 font-normal text-ink-2",
    note: "m-0 text-body leading-normal text-ink-muted",
  },
});

interface Step {
  does: string;
  where?: string;
  sign?: ReactNode;
}

const ICON = { size: 18, strokeWidth: 1.75, "aria-hidden": true } as const;

/** Where each browser on an iPhone or iPad keeps Share. */
const SHARE_AT: Partial<Record<InstallWay, string>> = {
  "safari-menu":
    "If you can’t see it, tap the menu button beside the address first.",
  "safari-dots":
    "If you can’t see it, tap the three dots beside the address first.",
  "safari-share": "It is in the bar with the address, or the one below.",
  "ios-chrome": "It is at the right of the address bar.",
  "ios-other": "It is in your browser’s menu.",
};

export function installSteps(way: InstallWay): readonly Step[] {
  if (way === "in-app")
    return [
      {
        does: "Open this page in your browser",
        where: `You are inside another app. Look in its menu, or go to ${BRAND.host} in your browser.`,
      },
      {
        does: "Tap Install app in our menu",
      },
    ];
  if (way === "android")
    return [
      {
        does: "Open your browser’s menu",
        where: "It is usually three dots or three lines.",
        sign: <EllipsisVertical {...ICON} />,
      },
      {
        does: "Tap Install or Add to Home screen",
        sign: <SquarePlus {...ICON} />,
      },
    ];
  return [
    { does: "Tap Share", where: SHARE_AT[way], sign: <Share {...ICON} /> },
    {
      does: "Tap Add to Home Screen",
      where: "You may have to scroll down, or tap View More.",
      sign: <SquarePlus {...ICON} />,
    },
    { does: "Tap Add" },
  ];
}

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
  // An iPhone's app keeps its own things, and starts with none of the
  // browser's: only an account brings them over.
  const leavesSpots =
    open &&
    isIosWay(way) &&
    canSignIn() &&
    !signedInHint() &&
    favourites().get().starred.length > 0;
  return (
    <Dialog open={open} title="Install app" onClose={onClose}>
      <ol className={s.steps()}>
        {installSteps(way).map((step, i) => (
          <li key={step.does} className={s.step()}>
            <span className={s.sign()} aria-hidden="true">
              {step.sign ?? i + 1}
            </span>
            <div className={s.does()}>
              {step.does}
              {step.where && <p className={s.where()}>{step.where}</p>}
            </div>
          </li>
        ))}
      </ol>
      {leavesSpots && (
        <p className={s.note()}>
          Your favourites are saved in this browser only. To see them in the app
          too, sign in here first, and then in the app.
        </p>
      )}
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
  const { offered, install, dialog } = useInstall();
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
          <Button onClick={install}>Install</Button>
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
