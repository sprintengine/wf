#!/usr/bin/env node
// Look at, or move, the forecast jobs on Cloudflare Containers, from GitHub
// Actions (.github/workflows/forecast-jobs.yml). No computer of anyone's is involved.
//
//   node scripts/release/forecast-jobs.mjs status
//   node scripts/release/forecast-jobs.mjs update ghcr.io/…/wingfoil-forecast@sha256:… -- <deploy command>
//   node scripts/release/forecast-jobs.mjs run icon-eu,water-quality
//   node scripts/release/forecast-jobs.mjs logs icon-eu
//   node scripts/release/forecast-jobs.mjs timetable ecmwf-weather   (for Home Compute's cloud import)
//   node scripts/release/forecast-jobs.mjs imported < the import's --json answer
//
// HC_ADMIN is Home Compute's admin API: the workflow starts Home Compute's
// cloud/scripts/local-admin.sh on the runner and points this at it.
//
// `update` is docs/RELEASES.md, "The forecast jobs": every job is pinned to an
// image digest, and a run whose digest is not the deployed one fails at once. So
// it drains the executor (runs that come due wait), lets the current runs finish,
// deploys, points every job at the new digest, and always undrains, whatever failed.
//
// The log is public, as this repository is: print job ids, states and the jobs'
// own errors and output (Home Compute has taken every secret out of it), never a
// machine's name or a setting.
import { spawn } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

export const EXECUTOR = "m_cloudflarecontainer0000000";
const RUNTIME = "cloudflare-container";
const REPOSITORY = /^ghcr\.io\/[a-z0-9-]+\/wingfoil-forecast(?=[:@]|$)/;
const TIMETABLE = new URL(
  "../../deploy/home-compute/home-compute.json",
  import.meta.url,
);
const PINNED = /^ghcr\.io\/[a-z0-9-]+\/wingfoil-forecast@sha256:[0-9a-f]{64}$/;

/**
 * A client for the admin API; an answer that is not 2xx throws with its message.
 * A connection that fails is tried again, except a POST, which may have started a run.
 */
export function client(base, fetcher = fetch, wait = sleep) {
  const send = async (url, options) => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await fetcher(url, options);
      } catch (error) {
        if (options.method === "POST" || attempt === 4) throw error;
        await wait(attempt * 1000);
      }
    }
  };
  return async (method, path, body) => {
    const response = await send(`${base.replace(/\/+$/, "")}${path}`, {
      method,
      headers: {
        accept: "application/json",
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    let result = null;
    try {
      result = text ? JSON.parse(text) : null;
    } catch {
      // Not JSON: the status below says enough.
    }
    if (!response.ok)
      throw new Error(
        `${method} ${path}: HTTP ${response.status}${result?.error ? `: ${result.error}` : ""}`,
      );
    return result;
  };
}

export const onCloudflare = (job) =>
  job.placement?.requireLabels?.runtime === RUNTIME;
const isForecast = (job) => REPOSITORY.test(job.image ?? "");
const shortImage = (image) =>
  image?.match(/@sha256:([0-9a-f]{12})/)?.[1] ??
  image?.split(":").at(-1) ??
  "?";

/**
 * Run the deploy, and throw if it fails. Not spawnSync: that stops this process
 * noticing that the admin API has closed its idle connection, and the next call
 * then fails on it, with the new image live and no job moved.
 */
export async function command(program, args) {
  const code = await new Promise((resolve, reject) => {
    const child = spawn(program, args, { stdio: "inherit" });
    child.on("error", reject);
    child.on("close", (status, signal) => resolve(signal ?? status));
  }).catch((error) => error.message);
  if (code !== 0) throw new Error(`The deploy failed (${code})`);
}

/** Every forecast job as a Markdown table: where it runs, its image, how its last run ended. */
export function statusTable(snapshot) {
  const cell = (value) =>
    String(value ?? "")
      .replace(/\s+/g, " ")
      .replaceAll("|", "\\|")
      .slice(0, 300);
  const rows = snapshot.jobs
    .filter(isForecast)
    .map((job) => [
      job.id,
      onCloudflare(job) ? "Cloudflare" : "**not Cloudflare**",
      job.enabled ? "on" : "off",
      shortImage(job.image),
      job.lastFinishedAt ?? "never",
      job.lastOutcome ?? "",
      job.lastError ?? job.blocked ?? "",
    ]);
  return [
    "| Job | Runs on | State | Image | Last finished | Outcome | Error |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map((row) => `| ${row.map(cell).join(" | ")} |`),
  ].join("\n");
}

/** The runs a container is doing now. A `due` run is only waiting, and waits out a drain. */
export const working = (snapshot) =>
  snapshot.activeRuns.filter(
    (run) => run.phase !== "due" && run.machine === EXECUTOR,
  );

export async function update(
  api,
  image,
  deploy,
  {
    log = console.log,
    wait = sleep,
    pollMs = 15_000,
    limitMs = 25 * 60_000,
  } = {},
) {
  if (!PINNED.test(image))
    throw new Error(
      `Expected ghcr.io/<owner>/wingfoil-forecast@sha256:<digest>, not ${image}`,
    );
  await api("PATCH", `/v1/machines/${EXECUTOR}`, { drain: true });
  log("Drained: runs that come due now wait.");
  const failed = [];
  try {
    for (let waited = 0; ; waited += pollMs) {
      const busy = working(await api("GET", "/v1/snapshot"));
      if (!busy.length) break;
      if (waited >= limitMs)
        throw new Error(
          `Still running after ${limitMs / 60_000} minutes: ${busy.map((run) => run.job).join(", ")}`,
        );
      log(`Waiting for ${busy.map((run) => run.job).join(", ")}`);
      await wait(pollMs);
    }
    await deploy();
    log("Deployed the new image.");
    const { jobs } = await api("GET", "/v1/snapshot");
    for (const job of jobs.filter(
      (entry) => isForecast(entry) && onCloudflare(entry),
    )) {
      try {
        await api("PATCH", `/v1/jobs/${encodeURIComponent(job.id)}/image`, {
          image,
        });
        log(`${job.id}: now on ${shortImage(image)}`);
      } catch (error) {
        failed.push(job.id);
        log(`${job.id}: ${error.message}`);
      }
    }
  } finally {
    await api("PATCH", `/v1/machines/${EXECUTOR}`, { drain: false });
    log("Undrained: waiting runs start at the next minute.");
  }
  if (failed.length)
    throw new Error(
      `Still on the old image, so their runs will fail until this is run again: ${failed.join(", ")}`,
    );
}

/** Refuse an unknown name before doing anything with any. */
async function checkKnown(api, ids) {
  const known = new Set(
    (await api("GET", "/v1/snapshot")).jobs
      .filter(isForecast)
      .map((job) => job.id),
  );
  const unknown = ids.filter((id) => !known.has(id));
  if (unknown.length)
    throw new Error(`No such forecast job: ${unknown.join(", ")}`);
}

/** Start jobs now. */
export async function runNow(api, ids, { log = console.log } = {}) {
  await checkKnown(api, ids);
  for (const id of ids) {
    await api("POST", `/v1/jobs/${encodeURIComponent(id)}/run`, {});
    log(`${id}: started`);
  }
}

/** The end of each job's last run's output. */
export async function printLogs(
  api,
  ids,
  { log = console.log, lines = 60 } = {},
) {
  await checkKnown(api, ids);
  for (const id of ids) {
    const { runs } = await api(
      "GET",
      `/v1/jobs/${encodeURIComponent(id)}/runs?limit=1`,
    );
    if (!runs.length) {
      log(`${id}: no runs`);
      continue;
    }
    const output = await api(
      "GET",
      `/v1/runs/${runs[0].id}/logs?lines=${lines}`,
    );
    log(`${id}: the last run${output.active ? ", still going" : ""}`);
    for (const { text } of output.lines) log(`  ${text}`);
  }
}

/** The longest run Cloudflare Containers accept from Home Compute. */
const MAX_RUN_SECONDS = 1200;

/**
 * The named jobs of home-compute.json, as `cloud import` takes them: on the image
 * the live jobs run, and with a run no longer than Cloudflare allows. Only these
 * are imported, so nothing else in the live timetable can change.
 */
export function timetable(config, ids, snapshot) {
  const unknown = ids.filter((id) => !config.jobs.some((job) => job.id === id));
  if (unknown.length)
    throw new Error(`Not in home-compute.json: ${unknown.join(", ")}`);
  const images = new Set(
    snapshot.jobs
      .filter((job) => isForecast(job) && onCloudflare(job))
      .map((job) => job.image),
  );
  const [image] = images;
  if (images.size !== 1 || !PINNED.test(image))
    throw new Error(
      "The live jobs are not all on one image: update them first",
    );
  return {
    jobs: config.jobs
      .filter((job) => ids.includes(job.id))
      .map((job) => {
        const { queueSeconds, totalSeconds } = job.task.timeouts;
        const run = Math.min(totalSeconds - queueSeconds, MAX_RUN_SECONDS);
        return {
          ...job,
          task: {
            ...job.task,
            image,
            timeouts: { queueSeconds, totalSeconds: queueSeconds + run },
          },
        };
      }),
  };
}

/** What an import did, or would do: field names, never a live value, as the log is public. */
export function importSummary(result) {
  const names = (changes) => changes.map((change) => change.field).join(", ");
  return result.jobs.map((job) =>
    [
      `${job.id}: ${job.action}${result.dryRun ? " (dry run: nothing written)" : ""}`,
      ...(job.action === "update" ? [`  changes ${names(job.changes)}`] : []),
      ...(job.kept?.length
        ? [`  keeps what was edited live: ${names(job.kept)}`]
        : []),
    ].join("\n"),
  );
}

export const jobList = (text) => (text ?? "").split(/[\s,]+/).filter(Boolean);

async function main([action, ...args]) {
  const api = client(process.env.HC_ADMIN ?? "http://127.0.0.1:8790");
  if (action === "status") {
    const table = statusTable(await api("GET", "/v1/snapshot"));
    console.log(table);
    if (process.env.GITHUB_STEP_SUMMARY)
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`);
  } else if (action === "update" && args[1] === "--" && args.length > 2) {
    const [image, , program, ...rest] = args;
    await update(api, image, () => command(program, rest));
  } else if (action === "run" && jobList(args[0]).length) {
    await runNow(api, jobList(args[0]));
  } else if (action === "logs" && jobList(args[0]).length) {
    await printLogs(api, jobList(args[0]));
  } else if (action === "timetable" && jobList(args[0]).length) {
    const config = JSON.parse(readFileSync(TIMETABLE, "utf8"));
    const snapshot = await api("GET", "/v1/snapshot");
    console.log(JSON.stringify(timetable(config, jobList(args[0]), snapshot)));
  } else if (action === "imported") {
    console.log(importSummary(JSON.parse(readFileSync(0, "utf8"))).join("\n"));
  } else {
    throw new Error(
      "Usage: forecast-jobs.mjs status | update IMAGE -- COMMAND… | run JOB,JOB | logs JOB,JOB | timetable JOB,JOB | imported",
    );
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  });
}
