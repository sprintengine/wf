import type { Assistant } from "./install";

/**
 * Each app's mark, its maker's own file, unaltered. A mark its maker draws in
 * one colour only is drawn through its shape in the ink, black on light and
 * white on dark, as each maker asks; the others are drawn as they are.
 */
export const LOGO: Record<
  Assistant | "claude-code",
  { file: string; mono?: boolean; wide?: boolean }
> = {
  claude: { file: "claude.svg" },
  "claude-code": { file: "claude-code.svg" },
  chatgpt: { file: "openai-blossom.svg", mono: true, wide: true },
  grok: { file: "grok-logomark.svg", mono: true },
  perplexity: { file: "perplexity-symbol.svg", mono: true },
  lechat: { file: "mistral-icon.svg" },
};

/** Not under /ai/: public/_redirects hands every /ai/* to the app. */
export const logoSrc = (app: keyof typeof LOGO) => `/logos/${LOGO[app].file}`;
