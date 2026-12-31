import { describe, expect, it } from "vitest";
import { FACES, FORMER_MEMBER, faceOf, faceOfName } from "./face";

describe("the face a member without a photo has", () => {
  it("is the account's, whatever its name becomes", () => {
    const id = "user_2abCdEfGh";
    expect(faceOf({ id, displayName: "Rider 4821" })).toBe(
      faceOf({ id, displayName: "Aoife" }),
    );
  });

  it("deals every face out", () => {
    const dealt = Array.from({ length: 5000 }, (_, i) =>
      faceOf({ id: `user_${i}`, displayName: "Aoife" }),
    );
    expect(new Set(dealt).size).toBe(FACES);
    expect(Math.max(...dealt)).toBe(FACES - 1);
  });

  it("is one and the same for everyone who has left", () => {
    expect(faceOf({ id: "a", displayName: FORMER_MEMBER })).toBe(
      faceOf({ id: "b", displayName: FORMER_MEMBER }),
    );
  });

  it("is a name's own, however it is spaced or cased, where there is no more to go by", () => {
    expect(faceOfName(" Cian ")).toBe(faceOfName("cian"));
  });
});
