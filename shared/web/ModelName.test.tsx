import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BLEND_MODEL, STARS_MODELS } from "../../force5/src/lead";
import { WAVE_SOURCE_PREFERENCE } from "../../force5/src/waves";
import { ChoiceName, ModelGlyph } from "./ModelName";

const svg = (id: string) => renderToStaticMarkup(<ModelGlyph id={id} />);

describe("a forecast's mark", () => {
  it.each([
    ["wind", [...STARS_MODELS, BLEND_MODEL]],
    ["wave", WAVE_SOURCE_PREFERENCE],
  ])("tells every %s forecast from the others", (_, ids) => {
    const plain = svg("no-such-model");
    expect(new Set([plain, ...ids.map(svg)]).size).toBe(ids.length + 1);
  });

  it("is hidden from a screen reader, beside the name in words", () => {
    const markup = renderToStaticMarkup(<ChoiceName id="harmonie-only" />);
    expect(markup).toContain('aria-hidden="true"');
    expect(markup.replace(/<[^>]+>/g, "")).toBe("HARMONIE");
  });
});
