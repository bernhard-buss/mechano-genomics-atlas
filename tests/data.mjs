// Data checks without a browser: data/atlas.json (written by the export in the
// private repository) keeps the rules the viewer relies on, and data/atlas.js
// carries the same data. The export checks these too; this catches a hand edit
// or a half-copied export.
// Run: node tests/data.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = fileURLToPath(new URL("..", import.meta.url));
const fail = msg => { console.error("✗ " + msg); process.exitCode = 1; };
const read = name => readFileSync(join(root, "data", name), "utf8");

const D = JSON.parse(read("atlas.json"));
const ctx = { window: {} };
vm.runInNewContext(read("atlas.js"), ctx);
if (JSON.stringify(ctx.window.MGA) !== JSON.stringify(D)) fail("data/atlas.js and data/atlas.json differ");

if (D.schema !== 1) fail(`schema ${D.schema}, the viewer reads 1`);
for (const k of ["centre", "fields", "papers", "cites", "claims", "vocab"]) if (!(k in D)) fail(`no ${k}`);

// fields: a tree, depth first, every field coloured and with a short name
const fields = new Map(D.fields.map(f => [f.id, f]));
if (fields.size !== D.fields.length) fail("duplicate field ids");
D.fields.forEach((f, i) => {
  if (f.order !== i) fail(`field ${f.id}: order ${f.order}, expected ${i}`);
  if (!/^#[0-9A-Fa-f]{6}$/.test(f.colour || "")) fail(`field ${f.id}: colour ${f.colour}`);
  if (!f.short || f.short.length > 20) fail(`field ${f.id}: a short name of a word or two for the rim of the map (${f.short})`);
  if (f.parent && (!fields.has(f.parent) || !f.id.startsWith(f.parent + "/"))) fail(`field ${f.id}: parent ${f.parent}`);
});

// papers: unique, in a known field, oldest first, the centre first
const papers = new Map(D.papers.map(p => [p.key, p]));
if (papers.size !== D.papers.length) fail("duplicate paper keys");
const when = p => p.year * 12 + (p.month || 0);
D.papers.forEach((p, i) => {
  if (!fields.has(p.field)) fail(`paper ${p.key}: field ${p.field}`);
  if (!Number.isInteger(p.year) || (p.month != null && !(p.month >= 1 && p.month <= 12))) fail(`paper ${p.key}: date`);
  if (!p.first || !p.title || !Array.isArray(p.authors) || !p.authors.length) fail(`paper ${p.key}: first author, authors or title`);
  if (/[{}\\]/.test(p.title)) fail(`paper ${p.key}: TeX left in the title`);
  if ("abstract" in p) fail(`paper ${p.key}: abstracts are not published`);
  if (i && when(p) < when(D.papers[i - 1])) fail(`paper ${p.key}: out of date order`);
});
if (D.papers[0]?.key !== D.centre) fail(`the centre ${D.centre} is not the oldest paper`);
for (const [a, b] of D.cites) if (!papers.has(a) || !papers.has(b)) fail(`citation ${a} → ${b}: unknown paper`);

// claims: checked, located, in the vocabulary; prerequisites earlier, known, acyclic
const ids = v => new Set((D.vocab[v] || []).map(x => x.id));
const levels = ids("levels"), effects = ids("effects"), kinds = ids("kinds");
const claims = new Map(D.claims.map(c => [c.id, c]));
if (claims.size !== D.claims.length) fail("duplicate claim ids");
for (const c of D.claims) {
  const p = papers.get(c.paper);
  if (!p) { fail(`claim ${c.id}: unknown paper ${c.paper}`); continue; }
  if (c.id !== `${c.paper}.${c.n}`) fail(`claim ${c.id}: id is not paper.n`);
  if (!["full text", "abstract", "placeholder"].includes(c.status)) fail(`claim ${c.id}: status ${c.status}`);
  if (c.status !== "placeholder" && !/^\d{4}-\d{2}-\d{2}$/.test(c.checked || "")) fail(`claim ${c.id}: no date checked`);
  if (!c.text || !c.where) fail(`claim ${c.id}: text or location missing`);
  if (!kinds.has(c.kind)) fail(`claim ${c.id}: kind ${c.kind}`);
  const m = c.model;
  if (m) {
    for (const end of ["from", "to", "measures"]) if (m[end] && !levels.has(m[end].level)) fail(`claim ${c.id}: level ${m[end].level}`);
    if (m.from && !effects.has(m.effect)) fail(`claim ${c.id}: effect ${m.effect}`);
  }
  for (const pre of c.pre || []) {
    const q = claims.get(pre.id);
    if (!q) { fail(`claim ${c.id}: prerequisite ${pre.id} is not on the page`); continue; }
    if (!pre.where) fail(`claim ${c.id}: prerequisite ${pre.id} has no location`);
    if (papers.get(q.paper).year > p.year) fail(`claim ${c.id}: prerequisite ${pre.id} is from a later paper`);
  }
}
const state = new Map();
const visit = id => {
  state.set(id, 1);
  for (const pre of claims.get(id)?.pre || []) {
    if (state.get(pre.id) === 1) return fail(`prerequisites form a cycle through ${pre.id}`), true;
    if (!state.get(pre.id) && claims.has(pre.id) && visit(pre.id)) return true;
  }
  state.set(id, 2);
  return false;
};
for (const id of claims.keys()) if (!state.get(id) && visit(id)) break;

if (!process.exitCode) {
  console.log(`data OK: ${D.papers.length} papers, ${D.fields.length} fields, ${D.claims.length} claims, ${D.cites.length} citations`);
}
