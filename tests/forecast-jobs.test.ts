import { describe, expect, it } from "vitest";
// @ts-expect-error -- a plain script, tested through its exports
import {
  client,
  command,
  EXECUTOR,
  importSummary,
  jobList,
  printLogs,
  runNow,
  statusTable,
  timetable,
  update,
} from "../scripts/release/forecast-jobs.mjs";

const OLD = `ghcr.io/sprintengine/wingfoil-forecast@sha256:${"a".repeat(64)}`;
const NEW = `ghcr.io/sprintengine/wingfoil-forecast@sha256:${"b".repeat(64)}`;
const cloud = { requireLabels: { runtime: "cloudflare-container" } };
const job = (id: string, extra = {}) => ({
  id,
  image: OLD,
  placement: cloud,
  enabled: true,
  ...extra,
});

/** A control plane that records each call; `busy` is how many snapshots still show a run going. */
function plane({
  busy = 0,
  jobs = [job("gfs"), job("tides")],
  refuse = "",
} = {}) {
  const calls: string[] = [];
  const api = async (
    method: string,
    path: string,
    body?: Record<string, unknown>,
  ) => {
    calls.push(`${method} ${path}${body ? ` ${JSON.stringify(body)}` : ""}`);
    if (refuse && path.includes(refuse)) throw new Error("HTTP 409");
    const running = path === "/v1/snapshot" && busy-- > 0;
    return {
      jobs,
      activeRuns: [
        { job: "tides", phase: "due" },
        ...(running
          ? [{ job: "gfs", phase: "running", machine: EXECUTOR }]
          : []),
      ],
    };
  };
  return { api, calls };
}
const drain = (on: boolean) => `PATCH /v1/machines/${EXECUTOR} {"drain":${on}}`;
const quiet = { log: () => {}, wait: async () => {} };

describe("update", () => {
  it("drains, waits for the runs going, deploys, moves every job, then undrains", async () => {
    const { api, calls } = plane({ busy: 2 });
    await update(api, NEW, () => calls.push("deploy"), quiet);
    expect(calls).toEqual([
      drain(true),
      "GET /v1/snapshot",
      "GET /v1/snapshot",
      "GET /v1/snapshot",
      "deploy",
      "GET /v1/snapshot",
      `PATCH /v1/jobs/gfs/image {"image":"${NEW}"}`,
      `PATCH /v1/jobs/tides/image {"image":"${NEW}"}`,
      drain(false),
    ]);
  });

  it("leaves other images and jobs off Cloudflare alone", async () => {
    const jobs = [
      job("gfs"),
      job("else", { image: "docker.io/library/alpine:3" }),
      job("own", { placement: {} }),
    ];
    const { api, calls } = plane({ jobs });
    await update(api, NEW, () => {}, quiet);
    expect(calls.filter((call) => call.includes("/image"))).toHaveLength(1);
  });

  it("undrains and moves no job when the deploy fails", async () => {
    const { api, calls } = plane();
    const deploy = () => {
      throw new Error("no");
    };
    await expect(update(api, NEW, deploy, quiet)).rejects.toThrow("no");
    expect(calls.at(-1)).toBe(drain(false));
    expect(calls.some((call) => call.includes("/image"))).toBe(false);
  });

  it("does not deploy over a run that never ends", async () => {
    const { api, calls } = plane({ busy: 99 });
    await expect(
      update(api, NEW, () => calls.push("deploy"), {
        ...quiet,
        pollMs: 1,
        limitMs: 3,
      }),
    ).rejects.toThrow("gfs");
    expect(calls).not.toContain("deploy");
    expect(calls.at(-1)).toBe(drain(false));
  });

  it("moves the other jobs when one is refused, and names it", async () => {
    const { api, calls } = plane({ refuse: "jobs/gfs" });
    await expect(update(api, NEW, () => {}, quiet)).rejects.toThrow("gfs");
    expect(calls).toContain(`PATCH /v1/jobs/tides/image {"image":"${NEW}"}`);
  });

  it("refuses a tag before touching anything", async () => {
    const { api, calls } = plane();
    await expect(
      update(
        api,
        "ghcr.io/sprintengine/wingfoil-forecast:production",
        () => {},
        quiet,
      ),
    ).rejects.toThrow("sha256");
    expect(calls).toEqual([]);
  });
});

it("starts the named jobs, or none when one is unknown", async () => {
  const good = plane();
  await runNow(good.api, jobList("gfs, tides"), quiet);
  expect(good.calls.slice(1)).toEqual([
    "POST /v1/jobs/gfs/run {}",
    "POST /v1/jobs/tides/run {}",
  ]);
  const bad = plane();
  await expect(runNow(bad.api, ["gfs", "nope"], quiet)).rejects.toThrow("nope");
  expect(bad.calls).toEqual(["GET /v1/snapshot"]);
});

it("says which jobs are not on Cloudflare, without naming where they are", () => {
  const table = statusTable({
    jobs: [
      job("gfs", { lastOutcome: "failed", lastError: "a | b\nc" }),
      job("own", {
        placement: { preferMachines: ["mac-mini"] },
        machine: "mac-mini",
      }),
    ],
  });
  expect(table).toContain("a \\| b c");
  expect(table).toContain("| own | **not Cloudflare** |");
  expect(table).not.toContain("mac-mini");
});

it("reports an API refusal with its message", async () => {
  const api = client(
    "http://plane/",
    async () => new Response('{"error":"gone"}', { status: 409 }),
  );
  await expect(api("GET", "/v1/snapshot")).rejects.toThrow(
    "GET /v1/snapshot: HTTP 409: gone",
  );
});

describe("a deploy that outlasts the connection", () => {
  it("lets the deploy run without blocking, and throws when it fails", async () => {
    let ticks = 0;
    const timer = setInterval(() => ticks++, 10);
    await command(process.execPath, ["-e", "setTimeout(() => {}, 300)"]);
    clearInterval(timer);
    expect(ticks).toBeGreaterThan(3);
    await expect(
      command(process.execPath, ["-e", "process.exit(3)"]),
    ).rejects.toThrow("The deploy failed (3)");
    await expect(command("no-such-program", [])).rejects.toThrow("ENOENT");
  });

  it("tries a lost connection again, but never a POST", async () => {
    let tries = 0;
    const flaky = async () => {
      if (++tries === 1) throw new TypeError("fetch failed");
      return new Response("{}");
    };
    const api = client("http://admin", flaky, async () => {});
    await api("GET", "/v1/snapshot");
    expect(tries).toBe(2);
    tries = 0;
    await expect(api("POST", "/v1/jobs/gfs/run", {})).rejects.toThrow(
      "fetch failed",
    );
    expect(tries).toBe(1);
  });
});

it("prints the end of a job's last run, and says when it has none", async () => {
  const api = async (_method: string, path: string) => {
    if (path === "/v1/snapshot") return { jobs: [job("gfs"), job("tides")] };
    if (path.startsWith("/v1/jobs/gfs/runs")) return { runs: [{ id: "r_1" }] };
    if (path.startsWith("/v1/jobs/")) return { runs: [] };
    return { active: false, lines: [{ text: "HTTP 503", level: "error" }] };
  };
  const printed: string[] = [];
  await printLogs(api, ["gfs", "tides"], {
    log: (line: string) => printed.push(line),
  });
  expect(printed).toEqual([
    "gfs: the last run",
    "  HTTP 503",
    "tides: no runs",
  ]);
});

describe("importing a job", () => {
  const entry = (id: string) => ({
    id,
    task: {
      image: "${WINGFOIL_IMAGE}",
      timeouts: { queueSeconds: 3600, totalSeconds: 5400 },
    },
  });
  const config = { jobs: [entry("gfs"), entry("new")] };

  it("takes only the jobs named, on the live image, within Cloudflare's limit", () => {
    expect(timetable(config, ["new"], { jobs: [job("gfs")] })).toEqual({
      jobs: [
        {
          id: "new",
          task: {
            image: OLD,
            timeouts: { queueSeconds: 3600, totalSeconds: 4800 },
          },
        },
      ],
    });
  });

  it("refuses an unknown job, and live jobs on two images", () => {
    expect(() => timetable(config, ["nope"], { jobs: [job("gfs")] })).toThrow(
      "nope",
    );
    const jobs = [job("gfs"), job("tides", { image: NEW })];
    expect(() => timetable(config, ["new"], { jobs })).toThrow("update them");
  });

  it("names the fields that change, never their values", () => {
    const change = (field: string) => ({ field, before: "mac-mini" });
    const lines = importSummary({
      dryRun: true,
      jobs: [
        { id: "new", action: "create", changes: [change("image")], kept: [] },
        {
          id: "gfs",
          action: "update",
          changes: [change("placement")],
          kept: [change("timeouts")],
        },
      ],
    }).join("\n");
    expect(lines).toContain("new: create (dry run: nothing written)");
    expect(lines).toContain("changes placement");
    expect(lines).toContain("timeouts");
    expect(lines).not.toContain("mac-mini");
  });
});
