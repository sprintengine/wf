#!/usr/bin/env node
/**
 * Run the API's bundle as Cloudflare runs it (wrangler dev: the real runtime,
 * its database and its bucket on this machine) and use every section once.
 *
 *   node scripts/release/api-smoke.mjs market/api/dist/api.js
 *
 * WRANGLER is the command to run; by default npx fetches it. Members sign in as
 * they do in development, which the production settings refuse: the last step
 * checks that they do.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { settings, wranglerConfig } from "./api.mjs";

const PORT = 8799;
const BASE = `http://127.0.0.1:${PORT}`;
const wrangler = (process.env.WRANGLER ?? "npx --yes wrangler@4").split(" ");
const dir = mkdtempSync(join(tmpdir(), "api-smoke-"));
// Apart, because the Worker starts again when a file beside it changes.
const state = mkdtempSync(join(tmpdir(), "api-smoke-state-"));
copyFileSync(process.argv[2], join(dir, "api.js"));

const ON = Object.fromEntries(
  [
    "MARKET",
    "COMMUNITY",
    "COMMENTS",
    "LOST_FOUND",
    "EVENTS",
    "SESSIONS",
    "POINTS",
    "ALERTS",
  ].map((s) => [`FEATURE_${s}`, "1"]),
);
const PRODUCTION = {
  ...settings({
    PRODUCTION_SITE_URL: "https://site.test/",
    VITE_MARKET_API_URL: BASE,
  }),
  // The runtime on one computer has nowhere else to keep things.
  JURISDICTION: "",
};

/** Start it with `vars`, run `work`, and stop it. What it stored stays. */
async function running(vars, work) {
  writeFileSync(
    join(dir, "wrangler.json"),
    JSON.stringify(
      wranglerConfig(
        vars,
        undefined,
        Boolean(vars.CLERK_WEBHOOK_SIGNING_SECRET),
      ),
    ),
  );
  let output = "";
  const child = spawn(
    wrangler[0],
    [
      ...wrangler.slice(1),
      ..."dev --local --show-interactive-dev-session=false --ip 127.0.0.1 --port".split(
        " ",
      ),
      String(PORT),
      "--persist-to",
      state,
    ],
    {
      cwd: dir,
      detached: true,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    },
  );
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (text) => (output += text));
  const over = new Promise((resolve) => child.on("exit", resolve));
  try {
    for (let tries = 0; ; tries++) {
      const up = await fetch(`${BASE}/`).catch(() => null);
      if (up?.status === 404) break;
      assert.ok(
        tries < 120 && child.exitCode === null,
        "the Worker did not start",
      );
      await sleep(500);
    }
    await work();
  } catch (error) {
    console.error(output.slice(-6000));
    throw error;
  } finally {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      // It has stopped by itself.
    }
    await over;
  }
}

async function call(status, method, path, who, body) {
  const response = await fetch(`${BASE}/api${path}`, {
    method,
    headers: {
      ...(who ? { Authorization: `Bearer dev:${who}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  assert.equal(response.status, status, `${method} ${path}: ${text}`);
  return text ? JSON.parse(text) : null;
}

/** Tell it what Clerk would, signed with `key`. */
async function hook(status, key, event) {
  const body = JSON.stringify(event);
  const at = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", key)
    .update(`msg_1.${at}.${body}`)
    .digest("base64");
  const response = await fetch(`${BASE}/api/hooks/clerk`, {
    method: "POST",
    headers: {
      "svix-id": "msg_1",
      "svix-timestamp": String(at),
      "svix-signature": `v1,${signature}`,
    },
    body,
  });
  const text = await response.text();
  assert.equal(response.status, status, `the hook: ${text}`);
  return JSON.parse(text);
}

const today = new Date().toISOString().slice(0, 10);
const thread = { id: null };

try {
  await running(
    {
      ...PRODUCTION,
      ...ON,
      NODE_ENV: "development",
      MARKET_AUTH_MODE: "dev",
      SITE_STAFF: "dev_staff",
    },
    async () => {
      const staff = await call(200, "GET", "/me", "staff");
      assert.equal(staff.role, "staff");
      assert.equal((await call(200, "GET", "/me", "aoife")).role, "member");

      // Pictures: straight to the bucket and back.
      const bytes = new Uint8Array(2048).fill(7);
      const slot = await call(200, "POST", "/community/uploads", "aoife", {
        contentType: "image/png",
        byteLength: bytes.length,
      });
      const put = (body) =>
        fetch(slot.uploadUrl, { method: "PUT", headers: slot.headers, body });
      assert.equal((await put(bytes.slice(1))).status, 403);
      assert.equal((await put(bytes)).status, 204);
      const got = await fetch(slot.publicUrl);
      assert.equal(got.headers.get("content-type"), "image/png");
      assert.equal((await got.arrayBuffer()).byteLength, bytes.length);

      // A video, in the parts the bucket puts together. Sent twice, as a phone
      // does whose first answer was lost.
      const video = new Uint8Array(5 * 1024 ** 2 + 100).fill(9);
      const room = await call(200, "POST", "/videos/uploads", "aoife", {
        contentType: "video/mp4",
        bytes: video.length,
      });
      const tags = [];
      for (const n of [1, 2]) {
        const part = await fetch(`${room.url}&part=${n}`, {
          method: "PUT",
          body: video.slice((n - 1) * 5 * 1024 ** 2, n * 5 * 1024 ** 2),
        });
        assert.equal(part.status, 200);
        tags.push((await part.json()).tag);
      }
      for (let i = 0; i < 2; i++)
        await call(204, "POST", "/videos", "aoife", {
          spotId: "dollymount",
          token: room.token,
          tags,
          filmedAt: new Date().toISOString(),
          timeFrom: "rider",
          lat: 53.37,
          lon: -6.16,
          placeFrom: "spot",
          felt: { windKn: 20, gustKn: 30, note: null },
          file: Object.fromEntries(
            "takenAt offsetMinutes takenFrom lat lon accuracyM facingDeg facingFrom seconds width height rotation fps captureFps focal35mm"
              .split(" ")
              .map((name) => [name, null]),
          ),
        });

      // The community: a thread, a reply, the bell, and search.
      const made = await call(
        201,
        "POST",
        "/community/channels/general/threads",
        "aoife",
        {
          title: "Learning to jibe",
          body: "Where is good for **learning**?",
          photoKeys: [slot.key],
        },
      );
      thread.id = made.id;
      await call(
        201,
        "POST",
        `/community/threads/${made.id}/messages`,
        "cian",
        {
          body: "Somewhere with flat water.",
        },
      );
      const bell = await call(200, "GET", "/community/notifications", "aoife");
      assert.equal(bell.items.length, 1);
      const found = await call(200, "GET", "/community/search?q=jibing");
      assert.equal(found.items.length, 1);

      await call(201, "POST", "/comments/spots/dollymount", "aoife", {
        body: "Shallow at low water.",
      });
      assert.equal(
        (await call(200, "GET", "/comments/spots/dollymount")).count,
        1,
      );
      await call(200, "GET", "/market/listings?q=wing");
      await call(200, "GET", "/lost-found");
      await call(200, "GET", `/events?from=${today}&to=${today}`);
      await call(200, "GET", "/sessions/mine", "aoife");
      await call(200, "GET", "/alerts/status");
      await call(404, "GET", "/mcp");

      const pass = await fetch(`${BASE}/cdn-cgi/handler/scheduled`);
      assert.equal(pass.status, 200);
    },
  );
  console.log("ok: every section answers, and a picture comes back");

  await running(
    {
      ...PRODUCTION,
      ...ON,
      CLERK_SECRET_KEY: "sk_test_nobody",
      FEATURE_MAIL: "1",
      CLERK_WEBHOOK_SIGNING_SECRET: `whsec_${Buffer.from("smoke").toString("base64")}`,
    },
    async () => {
      const kept = await call(200, "GET", `/community/threads/${thread.id}`);
      assert.equal(kept.thread.title, "Learning to jibe");
      await call(401, "GET", "/me", "aoife");

      // The welcome, to the runtime's stand-in for the post.
      const joined = {
        type: "user.created",
        data: {
          primary_email_address_id: "idn_1",
          email_addresses: [{ id: "idn_1", email_address: "a@example.com" }],
        },
      };
      assert.equal((await hook(200, "smoke", joined)).sent, 1);
      await hook(400, "forged", joined);
    },
  );
  console.log(
    "ok: a restart keeps what was written, the welcome goes, and made-up sign-ins and events fail",
  );

  await running(
    { ...PRODUCTION, CLERK_SECRET_KEY: "sk_test_nobody" },
    async () => {
      await call(200, "GET", "/market/health");
      for (const path of [
        "/market/listings",
        "/community/meta",
        "/comments/spots/dollymount",
        "/lost-found",
        "/events",
        "/sessions/mine",
      ])
        assert.equal((await call(404, "GET", path)).error, "off");
    },
  );
  console.log("ok: switched off, every section says so");
} finally {
  for (const each of [dir, state])
    rmSync(each, { recursive: true, force: true });
}
