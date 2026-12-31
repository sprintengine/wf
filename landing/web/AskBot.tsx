/**
 * The button beside "Open the forecast": it copies a prompt that connects the
 * rider's own bot to the site's MCP server (ai/web/install.ts `botPrompt`). It
 * shows the marks of the bots that take one, under a pointer what it is for,
 * and once pressed what it did.
 */
import { useEffect, useState } from "react";
import { ASSISTANTS, botPrompt, mcpUrl } from "../../ai/web/install";
import { LOGO, logoSrc } from "../../ai/web/logos";
import { API_ROOT } from "../../shared/web/http";
import { Button } from "../../ui";

/** Copies `text`, also where the browser keeps the clipboard's own call shut. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.append(field);
    field.select();
    const done = document.execCommand("copy");
    field.remove();
    return done;
  }
}

const ASK = "Prompt for bots";
const SAYS = {
  copied: "Prompt copied",
  failed: "Couldn’t copy",
};

export function AskBot() {
  const [said, setSaid] = useState<keyof typeof SAYS | null>(null);
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(null), 5000);
    return () => clearTimeout(timer);
  }, [said]);
  const copy = async () => {
    const prompt = botPrompt(mcpUrl(API_ROOT, window.location.origin));
    setSaid((await copyText(prompt)) ? "copied" : "failed");
  };
  return (
    <>
      <Button
        variant="quiet"
        className="ld-btn ld-bot"
        aria-label="Copy prompt for bots"
        onClick={() => void copy()}
      >
        <span className="ld-bots" data-said={said !== null || undefined}>
          {ASSISTANTS.map((bot) =>
            LOGO[bot].mono ? (
              <b
                key={bot}
                className={LOGO[bot].wide ? "is-wide" : undefined}
                style={{ maskImage: `url(${logoSrc(bot)})` }}
              />
            ) : (
              <img key={bot} src={logoSrc(bot)} alt="" />
            ),
          )}
        </span>
        {said ? (
          <span className="ld-said">{SAYS[said]}</span>
        ) : (
          <span className="ld-said is-ask">{ASK}</span>
        )}
      </Button>
      <span className="sr-only" role="status">
        {said ? SAYS[said] : ""}
      </span>
    </>
  );
}
