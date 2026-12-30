import { afterEach, describe, expect, it, vi } from "vitest";

const read = async (name: string, email: string) => {
  vi.resetModules();
  vi.stubEnv("VITE_SITE_OWNER", name);
  vi.stubEnv("VITE_CONTACT_EMAIL", email);
  return import("./owner");
};

describe("who runs the site", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is named from the build, with how to reach them", async () => {
    const owner = await read("Aoife Kelly", " dev@example.com ");
    expect(owner.RUN_BY).toContain("run by Aoife Kelly, in Ireland");
    expect(owner.CONTACT_EMAIL).toBe("dev@example.com");
  });

  it("is said in general words where the build does not say", async () => {
    const owner = await read("", "");
    expect(owner.RUN_BY).toContain("run by one person, in Ireland");
    expect(owner.CONTACT_EMAIL).toBeNull();
  });
});
