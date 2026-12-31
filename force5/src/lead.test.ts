import { describe, expect, it } from "vitest";
import {
  BLEND_MODEL,
  DEFAULT_STARS_FROM,
  STARS_CHOICES,
  leadModels,
  FALLBACK_MODEL,
  STARS_MODELS,
  chosenModel,
  choiceName,
  choiceNote,
  choiceOf,
  DEFAULT_MODEL,
  HARMONIE_ALONE,
  handovers,
  isDefaultChoice,
  leadFor,
  leadOrder,
  leadText,
  modelName,
  parseStarsChoice,
  pickModel,
  starsFromAt,
  withModel,
} from "./lead";

describe("the one model the stars come from", () => {
  it("is HARMONIE, then ECMWF, by default", () => {
    expect(DEFAULT_STARS_FROM).toEqual({ model: "harmonie", then: "ecmwf" });
    expect(starsFromAt(undefined)).toEqual(DEFAULT_STARS_FROM);
    expect(chosenModel(undefined)).toBe("harmonie");
    expect(leadText(DEFAULT_STARS_FROM)).toBe("HARMONIE, then ECMWF");
  });

  it("offers every published deterministic wind model, and no ensemble", () => {
    expect(STARS_MODELS).toEqual(["harmonie", "icon-eu", "ecmwf", "gfs"]);
    expect(modelName("icon-eu")).toBe("ICON-EU");
  });

  it("hands every model over to ECMWF past its run, and ECMWF to nobody", () => {
    expect(FALLBACK_MODEL).toBe("ecmwf");
    for (const model of STARS_MODELS)
      expect(starsFromAt({ model })).toEqual({ model, then: "ecmwf" });
    expect(leadOrder(leadFor("gfs"))).toEqual(["gfs", "ecmwf"]);
    expect(leadOrder(leadFor("ecmwf"))).toEqual(["ecmwf"]);
    expect(leadText(leadFor("ecmwf"))).toBe("ECMWF");
  });

  it("has the Met Office's UKV before ECMWF where HARMONIE has nothing, for Force 5 alone", () => {
    const has = (models: string[]) => (m: string) => models.includes(m);
    // Ireland: UKV publishes nothing there, and HARMONIE comes first anyway.
    expect(pickModel(DEFAULT_STARS_FROM, has(["harmonie", "ecmwf"]))).toBe(
      "harmonie",
    );
    expect(pickModel(DEFAULT_STARS_FROM, has(["ecmwf"]))).toBe("ecmwf");
    // Britain, and past the end of UKV's run.
    expect(pickModel(DEFAULT_STARS_FROM, has(["ukv", "ecmwf"]))).toBe("ukv");
    for (const choice of ["icon-eu", "gfs", "ecmwf", "harmonie-only"])
      expect(leadOrder(leadFor(choice))).not.toContain("ukv");
    // It is no choice, and nobody is told of it as one.
    expect(STARS_CHOICES).not.toContain("ukv");
    expect(leadText(DEFAULT_STARS_FROM)).not.toMatch("UKV");
  });

  it("rates an hour from the chosen model where it has it, else ECMWF alone", () => {
    const from = leadFor("gfs");
    expect(pickModel(from, (m) => m === "gfs" || m === "ecmwf")).toBe("gfs");
    expect(pickModel(from, (m) => m === "ecmwf" || m === "harmonie")).toBe(
      "ecmwf",
    );
    // Neither reaches the hour: no other model stands in.
    expect(pickModel(from, (m) => m === "harmonie" || m === "icon-eu")).toBe(
      null,
    );
  });

  it("finds each handover along a row of hours, across the hours none rates", () => {
    expect(
      handovers(["harmonie", "harmonie", null, "ecmwf", "ecmwf", null]),
    ).toEqual([{ at: 3, from: "harmonie", to: "ecmwf" }]);
    expect(handovers(["gfs", "gfs"])).toEqual([]);
  });
});

describe("Force 5 and HARMONIE", () => {
  it("offers Force 5 first and HARMONIE on its own beside it", () => {
    expect(STARS_CHOICES.map(choiceName)).toEqual([
      "Force 5",
      "HARMONIE",
      "ICON-EU",
      "ECMWF",
      "GFS",
      "Blend",
    ]);
    expect(choiceName(chosenModel(undefined))).toBe("Force 5");
    expect(modelName("harmonie")).toBe("HARMONIE");
  });

  it("says what each is made of", () => {
    expect(choiceNote(DEFAULT_MODEL)).toBe(
      "Our version: HARMONIE for the first 2½ days, then ECMWF.",
    );
    expect(choiceNote(HARMONIE_ALONE)).toContain("stops after 2½ days");
    // At a British place, what it is there.
    expect(choiceNote(DEFAULT_MODEL, true)).toBe(
      "Our version: the Met Office’s UKV for the first 2 days, then ECMWF.",
    );
    expect(choiceNote(HARMONIE_ALONE, true)).toContain("Ireland only");
    expect(choiceNote("gfs", true)).toBe(choiceNote("gfs"));
  });

  it("hands HARMONIE on its own over to nothing", () => {
    const alone = withModel(HARMONIE_ALONE);
    expect(alone).toEqual({ model: HARMONIE_ALONE });
    const from = starsFromAt(alone);
    expect(leadOrder(from)).toEqual(["harmonie"]);
    expect(leadText(from)).toBe("HARMONIE");
    expect(pickModel(from, (m) => m === "ecmwf")).toBeNull();
    expect(isDefaultChoice(alone)).toBe(false);
  });

  it("keeps a stored harmonie as the default it was", () => {
    expect(parseStarsChoice({ model: "harmonie" })).toBeUndefined();
  });

  it("finds the choice from its models again", () => {
    for (const id of STARS_CHOICES) expect(choiceOf(leadFor(id))).toBe(id);
  });
});

describe("the blend as a choice", () => {
  it("is offered after the models, and hands over to nothing", () => {
    expect(STARS_CHOICES.at(-1)).toBe(BLEND_MODEL);
    expect(modelName(BLEND_MODEL)).toBe("Blend");
    expect(starsFromAt({ model: "blend" })).toEqual({
      model: "blend",
      then: "blend",
    });
    expect(leadText(starsFromAt({ model: "blend" }))).toBe("Blend");
    // Worked out from every model it blends.
    expect(leadModels(starsFromAt({ model: "blend" }))).toEqual(STARS_MODELS);
    expect(leadModels(DEFAULT_STARS_FROM)).toEqual([
      "harmonie",
      "ukv",
      "ecmwf",
    ]);
  });

  it("is kept as a rider's choice", () => {
    expect(parseStarsChoice({ model: "blend" })).toEqual({ model: "blend" });
    expect(withModel("blend")).toEqual({ model: "blend" });
  });
});

describe("a stored choice", () => {
  it("is nothing at all while it is the default", () => {
    expect(parseStarsChoice(undefined)).toBeUndefined();
    expect(
      parseStarsChoice({ model: "harmonie", then: "ecmwf" }),
    ).toBeUndefined();
    expect(isDefaultChoice(undefined)).toBe(true);
    expect(withModel("harmonie")).toBeUndefined();
  });

  it("keeps an old choice's model, and drops what it said for after the run and for spots of its own", () => {
    expect(
      parseStarsChoice({
        model: "gfs",
        then: "harmonie",
        spots: { portrane: "icon-eu" },
      }),
    ).toEqual({ model: "gfs" });
    // An old choice of HARMONIE with its own fallback and spots is the default now.
    expect(
      parseStarsChoice({
        model: "harmonie",
        then: "gfs",
        spots: { portrane: "gfs" },
      }),
    ).toBeUndefined();
  });

  it("drops a model that is not one to pick", () => {
    expect(parseStarsChoice({ model: "gefs", then: "gfs" })).toBeUndefined();
    expect(parseStarsChoice({ model: "../x" })).toBeUndefined();
    expect(parseStarsChoice("gfs")).toBeUndefined();
    expect(withModel("icon-eu")).toEqual({ model: "icon-eu" });
    expect(isDefaultChoice({ model: "icon-eu" })).toBe(false);
  });
});
