// Page checks without a browser: every HTML page keeps its noindex tag
// inside <head>, inline scripts compile, and data/atlas.json parses
// (its contents: tests/data.mjs).
// Run: node tests/page.mjs
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = fileURLToPath(new URL("..", import.meta.url));
const fail = msg => { console.error("✗ " + msg); process.exitCode = 1; };
const SKIP_DIRS = new Set(["node_modules", ".git"]);

function listHtml(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...listHtml(p));
    else if (name.toLowerCase().endsWith(".html")) out.push(p);
  }
  return out.sort();
}

const htmlFiles = listHtml(root);
if (htmlFiles.length === 0) fail("no .html files found");

const noindex = /<meta name="robots" content="noindex, nofollow">/;
for (const file of htmlFiles) {
  const rel = relative(root, file);
  const html = readFileSync(file, "utf8");
  const head = html.match(/<head\b[^>]*>[\s\S]*?<\/head>/i);
  if (!head) {
    fail(`${rel}: missing <head>`);
    continue;
  }
  if (!noindex.test(head[0])) fail(`${rel}: noindex meta tag missing from <head>`);
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
  for (const [i, src] of scripts.entries()) {
    if (!src.trim()) continue;
    try { new vm.Script(src, { filename: `${rel}#script${i}` }); }
    catch (e) { fail(`${rel}: inline script does not compile: ${e.message}`); }
  }
}

try {
  JSON.parse(readFileSync(join(root, "data", "atlas.json"), "utf8"));
} catch (e) {
  fail("data/atlas.json does not parse: " + e.message);
}

// the viewer loads its data by a script tag (so it also opens from a file), and
// every VERSION has its changelog entry
const index = readFileSync(join(root, "index.html"), "utf8");
if (!/<script src="data\/atlas\.js"><\/script>/.test(index)) fail("index.html: the script tag for data/atlas.js is missing");
const version = (index.match(/const VERSION = "([^"]+)"/) || [])[1];
if (!version) fail("index.html: no VERSION");
else if (!readFileSync(join(root, "CHANGELOG.md"), "utf8").includes(`\n## ${version} `)) fail(`CHANGELOG.md: no entry "## ${version} — date"`);

if (!process.exitCode) console.log(`page OK: ${htmlFiles.length} html file(s), data/atlas.json parsed`);
