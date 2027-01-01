/**
 * The phone that the landing page draws, with a page of the site on its
 * screen, under the status bar.
 */
import type { ComponentProps } from "react";

export function Phone({
  children,
  ...rest
}: Omit<ComponentProps<"div">, "className">) {
  return (
    <div className="ld-phone" role="img" {...rest}>
      <span className="ld-key l1" />
      <span className="ld-key l2" />
      <span className="ld-key l3" />
      <span className="ld-key r1" />
      <span className="ld-key r2" />
      <div className="ld-screen">
        <div className="ld-screen-in">
          <div className="ld-glass">
            <div className="ld-status">
              <span>9:41</span>
              <svg viewBox="0 0 68 13" fill="currentColor" aria-hidden="true">
                <rect x="0" y="8" width="3" height="5" rx="1" />
                <rect x="5" y="5.5" width="3" height="7.5" rx="1" />
                <rect x="10" y="3" width="3" height="10" rx="1" />
                <rect x="15" y="0" width="3" height="13" rx="1" />
                <path d="M32 3.2a9 9 0 0 1 6.4 2.6l1.1-1.2a10.7 10.7 0 0 0-15 0l1.1 1.2A9 9 0 0 1 32 3.2Zm0 3.7c1.5 0 2.9.6 3.9 1.6l1.1-1.2a7.2 7.2 0 0 0-10 0l1.1 1.2c1-1 2.4-1.6 3.9-1.6Zm0 3.6c.6 0 1.1.2 1.5.6L32 12.900l-1.5-1.800c.4-.4.9-.6 1.5-.6Z" />
                <rect
                  x="45"
                  y="0.5"
                  width="20"
                  height="12"
                  rx="3.5"
                  fill="none"
                  stroke="currentColor"
                  opacity="0.5"
                />
                <rect x="46.5" y="2" width="17" height="9" rx="2" />
                <rect
                  x="66"
                  y="4.5"
                  width="1.5"
                  height="4"
                  rx="0.7"
                  opacity="0.5"
                />
              </svg>
            </div>
            <div className="ld-island" />
            <div className="ld-shots" data-screen>
              {children}
            </div>
            <div className="ld-home" />
          </div>
        </div>
      </div>
    </div>
  );
}
