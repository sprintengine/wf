import { describe, expect, it } from "vitest";
import { cameFromSite } from "./BackButton";

const SITE = "https://site.test";

describe("whether the page before is the site's", () => {
  it("is over the map, or from another page of the site", () => {
    expect(cameFromSite({ overMap: 1 }, "", SITE, 2)).toBe(true);
    expect(cameFromSite({ fromSite: true }, "", SITE, 2)).toBe(true);
    expect(cameFromSite(null, `${SITE}/spot/brandon`, SITE, 2)).toBe(true);
  });
  it("is not from a shared link, another site or a new tab", () => {
    expect(cameFromSite(null, "", SITE, 2)).toBe(false);
    expect(cameFromSite(null, "https://chat.test/", SITE, 5)).toBe(false);
    expect(cameFromSite(null, `${SITE}/spot/brandon`, SITE, 1)).toBe(false);
  });
});
