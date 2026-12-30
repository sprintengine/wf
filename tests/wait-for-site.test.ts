import { describe, expect, it } from "vitest";
import {
  entryScript,
  missingFrom,
  waitForSite,
} from "../scripts/release/wait-for-site.mjs";

const page = (script: string) =>
  `<script>1</script><script type="module" crossorigin src="${script}"></script>`;
const NEW = "/assets/index-new.js";
const ASSETS = [NEW, "/assets/App-new.js"];

/** A site that serves these paths, and its 404 page for the rest. */
function site(script: string, served: string[]) {
  return (async (url: URL) => {
    if (url.pathname === "/") return new Response(page(script));
    return served.includes(url.pathname)
      ? new Response("", { headers: { "content-type": "text/javascript" } })
      : new Response("", { status: 404 });
  }) as unknown as typeof fetch;
}
const look = (ask: typeof fetch) =>
  missingFrom({
    url: "https://staging.example.com/",
    entry: NEW,
    assets: ASSETS,
    fetch: ask,
  });

describe("waiting for a deployed site", () => {
  it("reads the script a page starts with", () => {
    expect(entryScript(page(NEW))).toBe(NEW);
    expect(entryScript("<p>Deployment Not Found</p>")).toBeNull();
  });

  it("finds nothing missing from a site served whole", async () => {
    expect(await look(site(NEW, ASSETS))).toEqual([]);
  });

  it("names a script the new page is ahead of", async () => {
    expect(await look(site(NEW, [NEW]))).toEqual([
      "/assets/App-new.js answered 404",
    ]);
  });

  it("knows the old page from the new one", async () => {
    const problems = await look(site("/assets/index-old.js", ASSETS));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("index-old.js");
  });

  it("does not take a page for a script, or a dropped request for a pass", async () => {
    const html = (async () =>
      new Response(page(NEW), {
        headers: { "content-type": "text/html" },
      })) as unknown as typeof fetch;
    expect(await look(html)).toHaveLength(ASSETS.length);
    const down = (async () => {
      throw new Error("reset");
    }) as unknown as typeof fetch;
    expect(await look(down)).toHaveLength(ASSETS.length + 1);
  });

  const run = (rounds: string[][], deadlineMs = 60_000) => {
    let clock = 0;
    let asked = 0;
    const done = waitForSite({
      look: async () => rounds[Math.min(asked++, rounds.length - 1)],
      now: () => clock,
      sleep: async (ms: number) => {
        clock += ms;
      },
      log: () => {},
      deadlineMs,
    });
    return done.then(() => asked);
  };

  it("wants two whole rounds in a row", async () => {
    expect(await run([[], ["a"], [], []])).toBe(4);
  });

  it("fails when the site never becomes whole", async () => {
    await expect(run([["a"]])).rejects.toThrow("Not served whole after 60 s");
  });
});
