#!/usr/bin/env node
// Hand-written CSS keeps to the theme's scale. The utility classes cannot leave
// it (scripts/lint-ui.mjs); a stylesheet can, by writing `font-size: 14.5px`
// where the theme has steps at 13 and 15. This counts the values of that kind,
// per stylesheet, and holds the count the way scripts/lint-raw-primitives.mjs
// holds raw elements: over the number fails, under it fails too and names the
// number to write, and a stylesheet with no number may have none.
//
// What counts, outside comments:
//
//   size     a type size in px, rem or em (`font-size: 14px`, `font: 500 9px`),
//            where a step is `var(--text-body)`
//   corner   a radius in px over 0, where a corner is `var(--radius-surface)`;
//            a circle's 50% is a shape, not a step
//   colour   a colour literal, where a colour is `var(--color-ink)`
//   shadow   a `box-shadow` that casts one of its own (with a blur), where a
//            shadow is `var(--shadow-float)`; a flat ring drawn with one is not
//
// The ones held in scripts/css-scale.baseline.json are lettering inside a
// drawing (a pill on the map, a figure in a chart), which is sized to the
// drawing and not to the page, and the landing and AI pages' own display type.
//
//   node scripts/lint-css-scale.mjs                    lint the repo
//   node scripts/lint-css-scale.mjs --root <dir>       lint another tree laid out the same
//   node scripts/lint-css-scale.mjs --report           print every value held
//   node scripts/lint-css-scale.mjs --write-baseline   write the counts as they are
//   node scripts/lint-css-scale.mjs --probe            prove the lint fails when it should
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const REPO = join(dirname(SELF), "..");
const BASELINE = "scripts/css-scale.baseline.json";
const DIRS = [
  "src",
  "force5/src",
  "market/web",
  "community/web",
  "spot/web",
  "companion/web",
  "ai/web",
  "landing/web",
];
const KINDS = ["size", "corner", "colour", "shadow"];
const USE = {
  size: "a type step, var(--text-…)",
  corner: "a corner, var(--radius-…)",
  colour: "a colour, var(--color-…)",
  shadow: "a shadow, var(--shadow-…)",
};

const COLOUR =
  /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i;
const LENGTH = /(?:^|[\s(,])\d*\.?\d+(?:px|rem|em)\b/;

/** The kinds a declaration breaks, by its property and its value. */
function breaks(property, value) {
  const found = [];
  // A font's size comes before its line height, which may be in px.
  const size = value.replace(/\/\s*[\d.]+(?:px|rem|em)?/, "");
  if ((property === "font" || property === "font-size") && LENGTH.test(size))
    found.push("size");
  if (/^border(?:-\w+)*-radius$/.test(property)) {
    if (/(?:^|[\s(])(?!0(?:\.0+)?px)\d*\.?\d+px/.test(value))
      found.push("corner");
  }
  if (COLOUR.test(value)) found.push("colour");
  if (property === "box-shadow") {
    const cast = value
      .split(/,(?![^(]*\))/)
      .some((layer) =>
        /^\s*(?:inset\s+)?-?[\d.]+(?:px)?\s+-?[\d.]+(?:px)?\s+(?!0(?:px)?\b)[\d.]/.test(
          layer,
        ),
      );
    if (cast) found.push("shadow");
  }
  return found;
}

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules" && entry.name !== "dist")
        yield* walk(path);
    } else if (entry.name.endsWith(".css")) yield path;
  }
}

/** Every value off the scale under `root`: { file, line, kind, text }. */
function scan(root) {
  const hits = [];
  for (const dir of DIRS) {
    if (!existsSync(join(root, dir))) continue;
    for (const path of walk(join(root, dir))) {
      const file = relative(root, path).split(sep).join("/");
      const css = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) =>
        c.replace(/[^\n]/g, " "),
      );
      for (const m of css.matchAll(/([\w-]+)\s*:\s*([^;{}]+)(?=[;}])/g))
        for (const kind of breaks(m[1], m[2].trim()))
          hits.push({
            file,
            line: css.slice(0, m.index).split("\n").length,
            kind,
            text: m[0].replace(/\s+/g, " ").trim(),
          });
    }
  }
  return hits;
}

function counts(hits) {
  const files = {};
  for (const { file, kind } of hits) {
    files[file] ??= {};
    files[file][kind] = (files[file][kind] ?? 0) + 1;
  }
  return Object.fromEntries(
    Object.keys(files)
      .sort()
      .map((file) => [
        file,
        Object.fromEntries(
          KINDS.filter((k) => files[file][k]).map((k) => [k, files[file][k]]),
        ),
      ]),
  );
}

function lint(root) {
  const hits = scan(root);
  const now = counts(hits);
  const path = join(root, BASELINE);
  if (!existsSync(path))
    return {
      hits,
      problems: [
        `${BASELINE} is missing: write it from a tree you have read with --write-baseline`,
      ],
    };
  const held = JSON.parse(readFileSync(path, "utf8")).files ?? {};
  const problems = [];
  for (const file of new Set([...Object.keys(now), ...Object.keys(held)]))
    for (const kind of KINDS) {
      const have = now[file]?.[kind] ?? 0;
      const most = held[file]?.[kind] ?? 0;
      if (have > most)
        problems.push(
          `${file}: ${have} of kind "${kind}", over the ${most} held - use ${USE[kind]} from ui/theme.css\n` +
            hits
              .filter((h) => h.file === file && h.kind === kind)
              .map((h) => `      ${h.file}:${h.line}  ${h.text}`)
              .join("\n"),
        );
      else if (have < most)
        problems.push(
          `${file}: ${have} of kind "${kind}", under the ${most} held - write ${have} in ${BASELINE}, so the room is not taken again`,
        );
    }
  return { hits, problems };
}

/* ---------- the probe ---------- */
const held = (files) => JSON.stringify({ files });
const PROBES = [
  [
    "the theme's own values",
    {
      [BASELINE]: held({}),
      "src/a.css":
        ".a { font: 600 var(--text-body) / 14px var(--font-body); border-radius: 50%; box-shadow: var(--shadow-float), 0 0 0 1px var(--color-line); }",
    },
    0,
  ],
  [
    "a type size in px",
    { [BASELINE]: held({}), "src/a.css": ".a { font-size: 14.5px; }" },
    1,
  ],
  [
    "a size inside the shorthand",
    {
      [BASELINE]: held({}),
      "src/a.css": ".a { font: 500 9px/1 var(--font-body); }",
    },
    1,
  ],
  [
    "a corner in px",
    { [BASELINE]: held({}), "src/a.css": ".a { border-radius: 0 16px 0 0 }" },
    1,
  ],
  [
    "a colour literal",
    { [BASELINE]: held({}), "force5/src/a.css": ".a { color: #fff; }" },
    1,
  ],
  [
    "a shadow of its own",
    {
      [BASELINE]: held({}),
      "src/a.css": ".a { box-shadow: 0 2px 8px var(--color-ink); }",
    },
    1,
  ],
  [
    "a value in a comment",
    {
      [BASELINE]: held({}),
      "src/a.css":
        "/* font-size: 14px; #fff */ .a { color: var(--color-ink); }",
    },
    0,
  ],
  [
    "a count that matches",
    {
      [BASELINE]: held({ "src/a.css": { size: 1 } }),
      "src/a.css": ".a { font-size: 9px; }",
    },
    0,
  ],
  [
    "a count left high",
    {
      [BASELINE]: held({ "src/a.css": { size: 2 } }),
      "src/a.css": ".a { font-size: 9px; }",
    },
    1,
  ],
  ["no baseline", { "src/a.css": ".a { color: var(--color-ink); }" }, 1],
];

function probe() {
  let failed = 0;
  for (const [name, files, expected] of PROBES) {
    const root = mkdtempSync(join(tmpdir(), "css-scale-probe-"));
    try {
      for (const [file, content] of Object.entries(files)) {
        mkdirSync(dirname(join(root, file)), { recursive: true });
        writeFileSync(join(root, file), content);
      }
      const { status } = spawnSync(process.execPath, [SELF, "--root", root], {
        stdio: "pipe",
      });
      if (status !== expected) {
        failed += 1;
        console.error(
          `  probe: ${name} - expected exit ${expected}, got ${status}`,
        );
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
  if (failed) {
    console.error(
      `\ncss-scale probe: ${failed} of ${PROBES.length} cases wrong - the lint cannot be trusted\n`,
    );
    process.exit(1);
  }
  console.log(
    `css-scale probe: ${PROBES.length} cases, the lint fails when it should`,
  );
}

/* ---------- run ---------- */
const args = process.argv.slice(2);
const at = args.indexOf("--root");
if (at !== -1 && !args[at + 1]) {
  console.error("css-scale lint: --root needs a directory");
  process.exit(2);
}
const root = at === -1 ? REPO : args[at + 1];

if (args.includes("--probe")) probe();
else if (args.includes("--report")) {
  for (const h of scan(root))
    console.log(`${h.file}:${h.line}  ${h.kind}  ${h.text}`);
} else if (args.includes("--write-baseline")) {
  const files = counts(scan(root));
  const $comment =
    "Values off the theme's scale in hand-written CSS, per stylesheet (scripts/lint-css-scale.mjs). The numbers only go down.";
  writeFileSync(
    join(root, BASELINE),
    JSON.stringify({ $comment, files }, null, 2) + "\n",
  );
  console.log(`css-scale baseline: wrote ${BASELINE}`);
} else {
  const { hits, problems } = lint(root);
  if (problems.length) {
    console.error(
      `\n${problems.length} css-scale problem${problems.length === 1 ? "" : "s"}:\n`,
    );
    for (const p of problems) console.error(`  ${p}`);
    console.error("");
    process.exit(1);
  }
  console.log(
    `css-scale lint: clean - ${hits.length} values off the scale, none over or under ${BASELINE}`,
  );
}
