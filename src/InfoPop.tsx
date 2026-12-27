import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useFadeOut } from "../ui/Backdrop";
import { Dialog } from "../ui/Dialog";
import { InfoButton, type InfoButtonProps } from "../ui/InfoButton";

/**
 * The small print, behind an "i": sources, caveats and what a figure means,
 * in a dialog over the dimmed page, titled with the button's own name. It
 * used to open as a box beside the button, which landed on the chart or the
 * forecast it was explaining; a dialog covers both alike and then goes. Its
 * content is only drawn while it is open, and in the body, so it inherits
 * none of the dock's or the panel's lettering.
 */
export function InfoPop({
  label,
  children,
  wide = false,
  tone,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
  /** `ink` over the map. */
  tone?: InfoButtonProps["tone"];
}) {
  const [open, setOpen] = useState(false);
  // Kept while it fades out, once closed.
  const shown = useFadeOut(open);
  return (
    <>
      <InfoButton
        label={label}
        tone={tone}
        open={open}
        onOpen={() => setOpen(true)}
      />
      {shown &&
        createPortal(
          <Dialog
            open={open}
            title={label}
            size={wide ? "wide" : "md"}
            className="info-pop"
            onClose={() => setOpen(false)}
          >
            {children}
          </Dialog>,
          document.body,
        )}
    </>
  );
}
