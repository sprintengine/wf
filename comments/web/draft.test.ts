import { describe, expect, it } from "vitest";
import type { Mentionable } from "../shared/types";
import {
  EMPTY,
  edited,
  lookingFor,
  withPicked,
  written,
  type Draft,
} from "./draft";

const RIDE: Mentionable = {
  kind: "activities",
  id: "r1",
  name: "Dollymount, Fri 12 Sept",
};
const SPOT: Mentionable = { kind: "spots", id: "brandon", name: "Brandon Bay" };

/** Types at the caret, as the box would say it. */
const type = (draft: Draft, at: number, words: string) =>
  edited(
    draft,
    draft.text.slice(0, at) + words + draft.text.slice(at),
    at + words.length,
  ).draft;
const start = type(EMPTY, 0, "See @dol");
const picked = withPicked(start, 4, 8, RIDE).draft;

describe("a comment being written", () => {
  it("finishes what was looked for, and sends its mark", () => {
    expect(picked.text).toBe("See @Dollymount, Fri 12 Sept ");
    expect(written(picked)).toBe("See <@activities:r1> ");
  });

  it("keeps a name through changes round it", () => {
    const before = type(picked, 0, "Hi. ");
    const after = type(before, before.text.length, "and @bra");
    const both = withPicked(
      after,
      after.text.length - 4,
      after.text.length,
      SPOT,
    ).draft;
    expect(written(both)).toBe(
      "Hi. See <@activities:r1> and <@spots:brandon> ",
    );
    // The same letter as the one it goes before.
    expect(written(type(picked, 4, "@"))).toBe("See @<@activities:r1> ");
  });

  it("takes a name out whole with a backspace, and keeps the one after it", () => {
    const two = withPicked(
      type(picked, picked.text.length, "@"),
      picked.text.length,
      picked.text.length + 1,
      SPOT,
    ).draft;
    const end = two.picked[0].end;
    const cut = edited(
      two,
      two.text.slice(0, end - 1) + two.text.slice(end),
      end - 1,
    );
    expect(cut.caret).toBe(4);
    expect(cut.draft.text).toBe("See  @Brandon Bay ");
    expect(written(cut.draft)).toBe("See  <@spots:brandon> ");
  });

  it("lets go of a name that was changed, and leaves its words", () => {
    expect(written(type(picked, 8, "x"))).toBe(
      "See @Dolxlymount, Fri 12 Sept ",
    );
    expect(written(edited(picked, "", 0).draft)).toBe("");
  });

  it("knows when something is looked for", () => {
    const at = (text: string) => lookingFor({ text, picked: [] }, text.length);
    expect(at("@")).toEqual({ start: 0, query: "" });
    expect(at("At @beach cl")).toEqual({ start: 3, query: "beach cl" });
    expect(at("me@example")).toBeNull();
    expect(at("@ 5 pm")).toBeNull();
    expect(at("@one\ntwo")).toBeNull();
    // Not inside, or after, one that is picked.
    expect(lookingFor(picked, 10)).toBeNull();
    expect(lookingFor(picked, picked.text.length)).toBeNull();
  });
});
