#!/usr/bin/env node
/**
 * Photograph every screen of the site, and say what was missed.
 *
 *   npm run screens                       every screen, both sizes, both themes
 *   npm run screens -- -g "spot/"         only the tests whose names match
 *   SCREENS_THEME=dark npm run screens    one theme
 *   npm run screens -- --report           the report again, from the last run
 *
 * The pictures are taken by e2e/screens (Playwright, against the staged sample
 * site and the real API in memory). This then reads what each page ran and
 * showed, and fails when, over the whole run:
 *
 * - a component in the site's sources was on no screen, unless EXCUSED says why;
 * - a slider was in view and never moved, or a tab never opened.
 *
 * It writes .screens/index.html (every picture, by section), .screens/shots/
 * and .screens/report.json. docs/SCREENS.md is the guide.
 */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { SourceMap } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, ".screens");
const DIST = join(ROOT, ".e2e", "dist");

/** Where the site's components are written. */
const SOURCES = [
  "src",
  "force5/src",
  "spot/web",
  "landing/web",
  "ai/web",
  "market/web",
  "community/web",
  "companion/web",
  "shared/web",
  "ui",
];

/** Components no run can draw, each with the reason. Keep it short. */
const EXCUSED = {
  // The kit's gallery at /ui is drawn by the dev server alone, never by a build.
  "ui/Gallery.tsx#Gallery": "dev only",
  "ui/Gallery.tsx#Part": "dev only",
  "ui/Gallery.tsx#Spec": "dev only",
  "ui/Gallery.tsx#Line": "dev only",
  "ui/Card.tsx#Card": "only the gallery uses it",
  "ui/NumberField.tsx#NumberField": "only the gallery uses it",
  "ui/Slider.tsx#Slider": "only the gallery uses it",
  "ui/Tabs.tsx#Tabs": "only the gallery uses it; the pages take its styles",
  "ui/Backdrop.tsx#Backdrop": "nothing draws it; the pages take its styles",
  "community/web/router.tsx#Link": "nothing draws it",
  "src/chartGlyphs.tsx#LiveWindGlyph": "nothing draws it",
  "src/chartGlyphs.tsx#OptionsGlyph": "nothing draws it",
  "src/chartGlyphs.tsx#RainGlyph": "nothing draws it",
  "src/chartGlyphs.tsx#SurveyGlyph": "nothing draws it",
  "src/chartGlyphs.tsx#TourGlyph": "nothing draws it",
  "src/glyphs.tsx#StarsHelp": "nothing draws it",
  // The hosted sign-in needs a key, and the suite signs in without one.
  "shared/web/auth.tsx#ClerkBridge": "needs the sign-in provider's key",
};

const args = process.argv.slice(2);
const reportOnly = args.includes("--report");
const rest = args.filter((arg) => arg !== "--report");

function photograph() {
  rmSync(OUT, { recursive: true, force: true });
  const run = spawnSync(
    "npx",
    [
      "playwright",
      "test",
      "--project=screens",
      "--trace=off",
      ...(rest.some((arg) => arg.startsWith("--workers"))
        ? []
        : ["--workers=3"]),
      ...rest,
    ],
    { cwd: ROOT, stdio: "inherit", env: { ...process.env, SCREENS: "1" } },
  );
  return run.status ?? 1;
}

const isComponent = (name) => /^[A-Z]/.test(name) && /[a-z]/.test(name);

/** Every component the sources declare: a capitalised function in a .tsx. */
function declared() {
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name))
        read(path);
    }
  };
  const read = (path) => {
    const file = relative(ROOT, path);
    const source = ts.createSourceFile(
      file,
      readFileSync(path, "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const visit = (node) => {
      let name = null;
      if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node))
        name = node.name?.text ?? null;
      else if (
        (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) &&
        ts.isVariableDeclaration(node.parent) &&
        ts.isIdentifier(node.parent.name)
      )
        name = node.parent.name.text;
      if (name && isComponent(name)) found.push({ file, name });
      ts.forEachChild(node, visit);
    };
    visit(source);
  };
  for (const dir of SOURCES) walk(join(ROOT, dir));
  return found;
}

/** From a place in a built file to the source file it was written in. */
function mapper() {
  const chunks = new Map();
  const load = (url) => {
    const path = join(DIST, url);
    if (!url.endsWith(".js") || !existsSync(`${path}.map`)) return null;
    const starts = [0];
    const text = readFileSync(path, "utf8");
    for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1))
      starts.push(i + 1);
    const map = new SourceMap(JSON.parse(readFileSync(`${path}.map`, "utf8")));
    return { path, starts, map };
  };
  return (url, offset) => {
    if (!chunks.has(url)) chunks.set(url, load(url));
    const chunk = chunks.get(url);
    if (!chunk) return null;
    let low = 0;
    let high = chunk.starts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (chunk.starts[mid] <= offset) low = mid;
      else high = mid - 1;
    }
    const entry = chunk.map.findEntry(low, offset - chunk.starts[low]);
    if (!entry?.originalSource) return null;
    return relative(ROOT, resolve(dirname(chunk.path), entry.originalSource));
  };
}

const escape = (text) =>
  String(text).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );

function page(frames, missed) {
  const sections = Map.groupBy(frames, (f) => f.section);
  const list = (title, items) =>
    items.length
      ? `<h3>${escape(title)}</h3><ul>${items.map((i) => `<li>${escape(i)}</li>`).join("")}</ul>`
      : "";
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Every screen</title>
<style>body{font:14px/1.45 system-ui;margin:24px;background:#0c0c0e;color:#f2f2f4}a{color:inherit}
.row{display:flex;flex-wrap:wrap;gap:16px;align-items:start}figure{margin:0;width:320px}figure.phone{width:180px}
img{width:100%;max-height:420px;object-fit:cover;object-position:top;border-radius:8px;background:#26262c}
figcaption{color:#c9c9cf;font-size:12px}h2{margin-top:40px}</style>
<h1>Every screen: ${frames.length} pictures</h1>
${list("Components on no screen", missed.components)}${list("Sliders never moved", missed.sliders)}${list("Tabs never opened", missed.tabs)}${list("Still loading when photographed", missed.unsettled)}
${[...sections]
  .map(
    ([section, all]) =>
      `<h2>${escape(section)}</h2>${[...Map.groupBy(all, (f) => f.screen)]
        .map(
          ([, shots]) =>
            `<h3>${escape(shots[0].title)}</h3><div class="row">${shots
              .map(
                (f) =>
                  `<figure class="${f.size}"><a href="shots/${f.file}"><img loading="lazy" src="shots/${f.file}" alt=""></a><figcaption>${escape(f.state)}, ${f.size}, ${f.theme}</figcaption></figure>`,
              )
              .join("")}</div>`,
        )
        .join("")}`,
  )
  .join("")}</html>`;
}

function report(whole) {
  const runs = readdirSync(join(OUT, "runs")).map((name) =>
    JSON.parse(readFileSync(join(OUT, "runs", name), "utf8")),
  );
  const frames = runs.flatMap((run) => run.frames);

  const where = mapper();
  const all = [...new Set(declared().map((c) => `${c.file}#${c.name}`))];
  const known = new Set(all);
  const drawn = new Set();
  for (const run of runs)
    for (const { file, name, offset } of run.ran) {
      const source = where(file, offset);
      if (!source) continue;
      // The bundler tells two of the same name apart with a "$1" or a "2".
      const id = `${source}#${name}`;
      drawn.add(known.has(id) ? id : id.replace(/\$?\d+$/, ""));
    }
  const components = all.filter((id) => !drawn.has(id) && !(id in EXCUSED));
  const stale = Object.keys(EXCUSED).filter(
    (id) => drawn.has(id) || !all.includes(id),
  );

  const seen = frames.flatMap((f) => f.seen);
  const names = (list) => [...new Set(list.map((s) => s.name))].sort();
  const moved = new Set(runs.flatMap((run) => run.moved));
  const sliders = names(seen.filter((s) => s.role === "slider")).filter(
    (name) => !moved.has(name),
  );
  const opened = new Set(
    seen.filter((s) => s.role === "tab" && s.on).map((s) => s.name),
  );
  const tabs = names(seen.filter((s) => s.role === "tab")).filter(
    (name) => !opened.has(name),
  );
  const unsettled = frames
    .filter((f) => f.unsettled.length)
    .map((f) => `${f.file}: ${f.unsettled.join(", ")}`);

  const missed = { components, sliders, tabs, unsettled };
  writeFileSync(
    join(OUT, "report.json"),
    JSON.stringify(
      {
        components: { declared: all.length, missed: components },
        missed,
        frames,
      },
      null,
      1,
    ),
  );
  writeFileSync(join(OUT, "index.html"), page(frames, missed));

  console.log(
    `\n${frames.length} pictures of ${new Set(frames.map((f) => `${f.section}/${f.screen}`)).size} screens, in .screens/index.html`,
  );
  console.log(
    `${all.length - components.length} of ${all.length} components were on a screen, or are excused`,
  );
  if (frames.some((f) => !f.basemap))
    console.log(
      "The basemap's host could not be reached: the maps are drawn without a coast",
    );
  const say = (title, items) => {
    if (items.length) console.log(`\n${title}:\n  ${items.join("\n  ")}`);
  };
  say("On no screen (add one to e2e/screens/catalogue.ts)", components);
  say("Sliders never moved", sliders);
  say("Tabs never opened", tabs);
  say("Excused in scripts/screens.mjs, and need not be", stale);
  say("Still loading when photographed", unsettled);
  // A few screens cannot have shown everything: only a whole run is judged.
  if (!whole) return 0;
  return components.length || sliders.length || tabs.length || stale.length
    ? 1
    : 0;
}

const shot = reportOnly ? 0 : photograph();
const whole = !rest.some((arg) => /^(-g|--grep)/.test(arg));
process.exit(existsSync(join(OUT, "runs")) ? report(whole) || shot : shot || 1);
