/**
 * The button beside "Open the forecast": it copies a prompt that connects the
 * rider's own bot to the site's MCP server (ai/web/install.ts `botPrompt`),
 * under the marks of the bots that take one.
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

const ASK = "Copy prompt for your bot";
const SAYS = {
  copied: "Copied. Paste it to your bot",
  failed: "Couldn’t copy. Try again",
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
        className="ld-btn is-line ld-bot"
        onClick={() => void copy()}
      >
        <span className="ld-bots" aria-hidden="true">
          {ASSISTANTS.map((bot) => (
            <i key={bot}>
              {LOGO[bot].mono ? (
                <b
                  className={LOGO[bot].wide ? "is-wide" : undefined}
                  style={{ maskImage: `url(${logoSrc(bot)})` }}
                />
              ) : (
                <img src={logoSrc(bot)} alt="" />
              )}
            </i>
          ))}
        </span>
        {said ? SAYS[said] : ASK}
      </Button>
      <span className="sr-only" role="status">
        {said ? SAYS[said] : ""}
      </span>
    </>
  );
}
