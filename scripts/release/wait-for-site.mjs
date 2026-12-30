#!/usr/bin/env node
/**
 * Wait until a site just deployed to Pages is served whole.
 *
 *   wait-for-site.mjs DIR URL     DIR is the build that was deployed to URL
 *
 * `wrangler pages deploy` returns before every file of the new build is
 * answered: for a while the new index.html can name scripts that are still
 * 404, and the page that loads them stays blank. The smoke suite opened such
 * a page and failed a good build. So this asks for the page and for every
 * file under /assets/, and is done once two rounds in a row found the new
 * build whole. It says what was missing and for how long, and fails when the
 * site is still not whole at the deadline.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const ENTRY = /<script\b[^>]*\bsrc="([^"]*\/assets\/[^"]+\.js)"/;

/** The script index.html starts the app with: its name is a hash of the build. */
export function entryScript(html) {
  return ENTRY.exec(html)?.[1] ?? null;
}

/** What is wrong with an answer for a file of the build, or null. */
export function assetProblem(path, answer) {
  if (answer.status !== 200) return `${path} answered ${answer.status}`;
  if (/^text\/html/i.test(answer.headers.get("content-type") ?? "")) return `${path} answered with a page`;
  return null;
}

/** Everything of the build the site does not serve yet, once round. */
export async function missingFrom({ url, entry, assets, fetch: ask = fetch, together = 8 }) {
  const problems = [];
  const reach = async (path, init) => {
    try {
      return await ask(new URL(path, url), { ...init, signal: AbortSignal.timeout(15_000) });
    } catch (error) {
      problems.push(`${path} did not answer (${error.message})`);
      return null;
    }
  };
  const page = await reach("/", { cache: "no-store" });
  if (page) {
    const served = page.ok ? entryScript(await page.text()) : null;
    if (served !== entry) problems.push(`/ answered ${page.status} and starts ${served ?? "no script"}, not ${entry}`);
  }
  const left = [...assets];
  const worker = async () => {
    for (let path = left.shift(); path; path = left.shift()) {
      const answer = await reach(path, { method: "HEAD" });
      const problem = answer && assetProblem(path, answer);
      if (problem) problems.push(problem);
    }
  };
  await Promise.all(Array.from({ length: together }, worker));
  return problems;
}

/** Ask, round after round, until `clean` rounds in a row find nothing missing. */
export async function waitForSite({
  look,
  clean = 2,
  everyMs = 5_000,
  deadlineMs = 300_000,
  now = Date.now,
  sleep = (ms) => new Promise((done) => setTimeout(done, ms)),
  log = console.log,
}) {
  const from = now();
  const since = () => Math.round((now() - from) / 1000);
  for (let inARow = 0; ; ) {
    const problems = await look();
    inARow = problems.length ? 0 : inARow + 1;
    if (problems.length) {
      log(`${since()} s: ${problems.length} missing`);
      for (const problem of problems.slice(0, 5)) log(`  ${problem}`);
    }
    if (inARow >= clean) {
      log(`${since()} s: the whole build is served`);
      return;
    }
    if (now() - from >= deadlineMs) throw new Error(`Not served whole after ${since()} s`);
    await sleep(everyMs);
  }
}

async function main([dir, url]) {
  if (!dir || !url) throw new Error("Usage: wait-for-site.mjs DIR URL");
  const entry = entryScript(readFileSync(join(dir, "index.html"), "utf8"));
  if (!entry) throw new Error(`${dir}/index.html names no script under /assets/`);
  const assets = readdirSync(join(dir, "assets"), { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile())
    .map((file) => `/${join(file.parentPath, file.name).slice(join(dir, "/").length)}`);
  console.log(`Waiting for ${url} to serve ${entry} and ${assets.length} files`);
  await waitForSite({ look: () => missingFrom({ url, entry, assets }) });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch((error) => {
    console.error(`::error::${error.message}`);
    process.exit(1);
  });
