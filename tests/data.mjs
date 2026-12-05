// Data checks without a browser: data/atlas.json (written by the export in the
// private repository) keeps the rules the viewer relies on, and data/atlas.js
// carries the same data. The export checks these too; this catches a hand edit
// or a half-copied export.
// Run: node tests/data.mjs
import { existsSync, readdirSync, readFileSync } from "node:fs";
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
for (const k of ["centre", "fields", "papers", "cites", "claims", "external", "vocab"]) if (!(k in D)) fail(`no ${k}`);

// fields: a tree, depth first, every field coloured and with a short name
const fields = new Map(D.fields.map(f => [f.id, f]));
if (fields.size !== D.fields.length) fail("duplicate field ids");
D.fields.forEach((f, i) => {
  if (f.order !== i) fail(`field ${f.id}: order ${f.order}, expected ${i}`);
  if (!/^#[0-9A-Fa-f]{6}$/.test(f.colour || "")) fail(`field ${f.id}: colour ${f.colour}`);
  if (!f.short || f.short.length > 20) fail(`field ${f.id}: a short name of a word or two for the rim of the map (${f.short})`);
  // a path below its parent; a child of a top-level field may keep its old id (fields.yaml, keep_ids)
  if (f.parent && (!fields.has(f.parent) || !(f.id.startsWith(f.parent + "/") || !fields.get(f.parent).parent))) fail(`field ${f.id}: parent ${f.parent}`);
});

// the field the viewer opens on (optional, additive; absent = the whole atlas)
if ("start" in D && !fields.has(D.start)) fail(`start ${D.start} is not a field`);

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
  if ("caveat" in c && !(typeof c.caveat === "string" && c.caveat.trim())) fail(`claim ${c.id}: empty caveat`);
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
// same_as (optional): the old id of a merged claim → a claim of the same paper; an old id is no claim itself
for (const [old, id] of Object.entries(D.same_as || {})) {
  if (claims.has(old)) fail(`same_as ${old}: still a claim`);
  if (!claims.has(id)) fail(`same_as ${old}: ${id} is no claim`);
  else if (old.replace(/\.\d+$/, "") !== claims.get(id).paper) fail(`same_as ${old}: ${id} is a claim of another paper`);
}

// outside the atlas: papers that are no node of the map (no field, no role), with their checked claims; what the
// papers and claims of the atlas build on there (cited, with the place) and their background (a reason) point at them
const ext = new Map(D.external.map(e => [e.key, e]));
if (ext.size !== D.external.length) fail("duplicate external keys");
const extClaims = new Map();
for (const e of D.external) {
  if (papers.has(e.key)) fail(`external ${e.key}: also a drawn paper`);
  if (!e.first || !e.title || !e.why || !Array.isArray(e.authors) || !e.authors.length || !Number.isInteger(e.year)) fail(`external ${e.key}: first author, authors, title, year or reason missing`);
  if (/[{}\\]/.test(e.title)) fail(`external ${e.key}: TeX left in the title`);
  for (const k of ["field", "role", "abstract"]) if (k in e) fail(`external ${e.key}: has ${k}`);
  for (const c of e.claims) {
    if (c.id !== `${e.key}.${c.n}` || c.paper !== e.key) fail(`external claim ${c.id}: id or paper`);
    if (claims.has(c.id) || extClaims.has(c.id)) fail(`external claim ${c.id}: duplicate id`);
    extClaims.set(c.id, c);
    if (!["full text", "abstract", "placeholder"].includes(c.status)) fail(`external claim ${c.id}: status ${c.status}`);
    if (c.status !== "placeholder" && !/^\d{4}-\d{2}-\d{2}$/.test(c.checked || "")) fail(`external claim ${c.id}: no date checked`);
    if (!c.text || !c.where || !kinds.has(c.kind)) fail(`external claim ${c.id}: text, location or kind`);
    for (const k of ["pre", "model", "builds_on_external", "background", "note"]) if (k in c) fail(`external claim ${c.id}: has ${k}`);
  }
}
const known = id => ext.has(id) || extClaims.has(id);
const drawn = id => papers.has(id) || claims.has(id);            // background may also name a paper or claim of the atlas
const paperKey = id => (ext.has(id) ? id : extClaims.has(id) ? extClaims.get(id).paper : papers.has(id) ? id : claims.get(id)?.paper);
for (const h of [...D.papers, ...D.claims]) {
  const who = h.key || h.id, own = papers.get(h.paper || h.key);
  for (const [what, field] of [["builds_on_external", "where"], ["background", "why"]]) {
    for (const e of h[what] || []) {
      if (!known(e.id) && !(what === "background" && drawn(e.id))) { fail(`${who}: ${what} ${e.id} is not an external paper or claim on the page`); continue; }
      if (!e[field]) fail(`${who}: ${what} ${e.id} has no ${field}`);
      if (what === "background" && !known(e.id) && paperKey(e.id) === (h.paper || h.key)) fail(`${who}: background ${e.id} is a work of the same paper`);
      if (what === "builds_on_external" && ext.get(paperKey(e.id)).year > own.year) fail(`${who}: builds on ${e.id}, from a later paper`);
    }
  }
}
// background is what the paper does not cite
for (const p of D.papers) {
  const cited = new Set([p, ...D.claims.filter(c => c.paper === p.key)].flatMap(h => [...(h.builds_on_external || []), ...(h.pre || [])].map(e => paperKey(e.id))));
  for (const h of [p, ...D.claims.filter(c => c.paper === p.key)]) for (const e of h.background || []) if (cited.has(paperKey(e.id))) fail(`${h.key || h.id}: background ${e.id} is also cited by ${p.key}`);
}

// gap and aim (optional per paper while papers are being done, additive): two short texts and the basis, nothing else
for (const p of D.papers) {
  if (!("gap_aim" in p)) continue;
  const g = p.gap_aim;
  if (!g || typeof g !== "object") { fail(`paper ${p.key}: gap_aim is no object`); continue; }
  const extra = Object.keys(g).filter(k => !["gap", "aim", "basis"].includes(k));
  if (extra.length) fail(`paper ${p.key}: gap_aim has ${extra}`);
  for (const k of ["gap", "aim"]) if (typeof g[k] !== "string" || !g[k].trim() || g[k].split(/\s+/).length > 70) fail(`paper ${p.key}: gap_aim.${k} is empty or too long`);
  if (!["stated", "inferred"].includes(g.basis)) fail(`paper ${p.key}: gap_aim.basis ${g.basis}`);
}
// figures (optional per paper, additive): any year. A label is as printed (Fig. 3, Fig. 31.1, Fig. 2-1, Fig. II, unnumbered figure). An image (img, thumb) only under an allowed licence
// and not third-party material; any other figure has no image, only a link to the publisher (https, new tab in the
// viewer). A caption is ours (own) or the published one (verbatim, only with an image), or there is none.
// figure licences shown as images (decision of 2026-12-04: the site is non-commercial, so the NC licences too);
// all rights reserved and unknown always stay link cards (CC BY-ND is shown, unmodified)
const ALLOWED = new Set(["cc-by", "cc-by-sa", "cc0", "public-domain", "cc-by-nc", "cc-by-nc-sa", "cc-by-nc-nd", "cc-by-nd"]);
const NEVER_SHOWN = new Set(["all rights reserved", "unknown"]);
const LIC_NAME = { "cc-by": "CC BY", "cc-by-sa": "CC BY-SA", "cc-by-nc": "CC BY-NC", "cc-by-nc-sa": "CC BY-NC-SA", "cc-by-nc-nd": "CC BY-NC-ND", "cc-by-nd": "CC BY-ND" };
const nByLicence = {};
const figIds = new Set(), figFiles = new Set();
let nImg = 0, nLink = 0;
// a per-figure address only where the publisher's figure id is known; otherwise the paper (doi.org)
function expectedFigLink(doi, label) {
  const m = /^Fig\. (\d+)$/.exec(label || "");
  const fig = m && m[1], low = String(doi).toLowerCase();
  let w;
  if (fig && low.startsWith("10.1038/")) return [`https://www.nature.com/articles/${doi.split("/").slice(1).join("/")}#Fig${fig}`, "figure"];
  if (fig && (low.startsWith("10.1007/") || low.startsWith("10.15252/"))) return [`https://link.springer.com/article/${doi}#Fig${fig}`, "figure"];
  if (fig && (w = /^10\.1111\/([a-z][a-z0-9]+)\.(\d{4,6})$/.exec(low) || /^10\.1002\/([a-z][a-z0-9]+)\.(20\d{6,})$/.exec(low)))
    return [`https://onlinelibrary.wiley.com/doi/${doi}#${w[1]}${w[2]}-fig-${String(Number(fig)).padStart(4, "0")}`, "figure"];
  if (fig && low.startsWith("10.1074/")) return [`https://www.jbc.org/lookup/doi/${doi}#fig${fig}`, "figure"];
  if (fig && (w = /^10\.1098\/([a-z]+)\.(\d{4})\.(\d+)$/.exec(low)))
    return [`https://royalsocietypublishing.org/doi/${doi}#${w[1].toUpperCase()}${w[2]}${w[3]}F${fig}`, "figure"];
  if (fig && (w = /^10\.1242\/([a-z]+)\.(\d+)$/.exec(low)))
    return [`https://journals.biologists.com/${w[1]}/article/doi/${doi}#${w[1].toUpperCase()}${w[2]}F${fig}`, "figure"];
  return [`https://doi.org/${doi}`, "paper"];
}
for (const p of D.papers) {
  if (!("figures" in p)) continue;
  if (!Array.isArray(p.figures) || !p.figures.length) fail(`paper ${p.key}: figures is an empty or no list`);
  if ((p.figures || []).filter(f => f.role === "top").length > 1) fail(`paper ${p.key}: more than one top figure`);
  for (const f of p.figures || []) {
    if (figIds.has(f.id)) fail(`figure ${f.id}: twice`);
    figIds.add(f.id);
    if (!f.id.startsWith(p.key + ".f") || !/^(Fig\. (\d+([.-]\d+)?|[IVXL]+)|unnumbered figure)$/.test(f.label) || !["top", "claim"].includes(f.role)) fail(`figure ${f.id}: id, label or role`);
    for (const c of f.claims || []) if (!claims.has(c) || claims.get(c).paper !== p.key) fail(`figure ${f.id}: claim ${c} is no claim of ${p.key}`);
    if (!/^https:\/\//.test(f.link || "") || !["figure", "paper"].includes(f.link_level)) fail(`figure ${f.id}: link ${f.link}`);
    if (!p.doi) { if (!/^https:\/\/(doi\.org\/10\.|pubmed\.ncbi\.nlm\.nih\.gov\/\d+\/$)/.test(f.link || "")) fail(`figure ${f.id}: a paper without DOI links to a DOI or its PubMed page, not ${f.link}`); }
    else { const want = expectedFigLink(p.doi, f.label); if (f.link !== want[0] || f.link_level !== want[1]) fail(`figure ${f.id}: link ${f.link} (${f.link_level}) is not ${want[0]} (${want[1]})`); }
    if ("caption" in f ? !(typeof f.caption === "string" && f.caption.trim() && ["own", "verbatim"].includes(f.caption_source)) : "caption_source" in f) fail(`figure ${f.id}: caption and caption_source`);
    if (f.caption_source === "verbatim" && !f.img) fail(`figure ${f.id}: a verbatim caption without an image`);
    if ("img" in f) {
      nImg++;
      if (!ALLOWED.has(f.licence) || f.third_party) fail(`figure ${f.id}: an image under ${f.licence}${f.third_party ? ", third-party" : ""}`);
      if (!(Number.isInteger(f.w) && Number.isInteger(f.h) && f.attribution && f.thumb)) fail(`figure ${f.id}: an image needs w, h, attribution and thumb`);
      if (NEVER_SHOWN.has(f.licence)) fail(`figure ${f.id}: ${f.licence} is never shown as an image`);
      if (!/^https:\/\/creativecommons\.org\/(licenses|publicdomain)\//.test(f.licence_url || "")) fail(`figure ${f.id}: an image needs licence_url (the Creative Commons deed), not ${f.licence_url}`);
      if (/^cc-by-nc/.test(f.licence) || f.licence === "cc-by-nd") {
        nByLicence[f.licence] = (nByLicence[f.licence] || 0) + 1;
        const m = String(f.attribution).match(/CC BY(?:-[A-Z-]+)? (\d\.\d)$/);
        if (!m || !f.attribution.endsWith(`${LIC_NAME[f.licence]} ${m[1]}`) || f.licence_url !== `https://creativecommons.org/licenses/${f.licence.slice(3)}/${m[1]}/`) fail(`figure ${f.id}: a ${LIC_NAME[f.licence]} image credits its licence with the version, linked to that deed (${f.attribution} / ${f.licence_url})`);
      }
      if (/^cc-by-n(c-n)?d$/.test(f.licence) && f.thumb !== f.img) fail(`figure ${f.id}: a no-derivatives image has no thumbnail of its own (thumb is the original)`);
      for (const k of ["img", "thumb"]) {
        if (!/^data\/figures\/[\w.-]+$/.test(f[k] || "") || !existsSync(join(root, f[k]))) fail(`figure ${f.id}: no file ${f[k]}`);
        figFiles.add((f[k] || "").replace("data/figures/", ""));
      }
    } else {
      nLink++;
      for (const k of ["thumb", "w", "h", "attribution", "licence_url"]) if (k in f) fail(`figure ${f.id}: ${k} without an image`);
    }
  }
}
for (const c of D.claims) if (c.figures) fail(`claim ${c.id}: figures belong to the paper (its claims list them)`);
const onDisk = existsSync(join(root, "data", "figures")) ? readdirSync(join(root, "data", "figures")) : [];
for (const n of onDisk) if (!figFiles.has(n)) fail(`data/figures/${n}: no figure shows it (an image is never stored for a link)`);

// the glossary (additive): terms with unique kebab-case ids in known categories, a definition of one sentence,
// wider terms that exist, external ids in their formats; marks ("start,end,term;…") inside their texts, in order,
// one per term; a claim's checked terms and the terms of its model's slots exist
let nMarks = 0;
const G = D.glossary;
if (G) {
  const cats = new Set((G.categories || []).map(c => c.id));
  const terms = new Map((G.terms || []).map(t => [t.id, t]));
  if (terms.size !== G.terms.length) fail("glossary: duplicate term ids");
  const FMT = { go: /^GO:\d{7}$/, mesh: /^D\d{6}(\d{3})?$/, uberon: /^UBERON:\d{7}$/, cl: /^CL:\d{7}$/ };
  for (const t of G.terms) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.id)) fail(`glossary: id ${t.id}`);
    if (!cats.has(t.category)) fail(`glossary ${t.id}: category ${t.category}`);
    if (!t.label || !t.definition || t.definition.length > 200 || !t.definition.endsWith(".")) fail(`glossary ${t.id}: label and a definition of one sentence`);
    for (const b of [...(t.broader || []), ...(t.related || [])]) if (!terms.has(b)) fail(`glossary ${t.id}: ${b} is no term`);
    for (const [src, refs] of Object.entries(t.xref || {})) for (const r of refs) if (!(FMT[src] && FMT[src].test(r.id) && r.label && r.match)) fail(`glossary ${t.id}: xref ${src} ${r.id}`);
    if (!t.xref && !t.xref_note) fail(`glossary ${t.id}: no external id and no note why`);
    if ("match" in t) fail(`glossary ${t.id}: the patterns stay in the source`);
  }
  for (const s of ["go", "mesh", "uberon", "cl"]) if (!(G.sources || {})[s] || !G.sources[s].licence) fail(`glossary: source ${s} and its licence`);
  const checkMarks = (where, text, ms) => {
    if (ms == null) return;
    let end = 0;
    const seen = new Set();
    for (const part of String(ms).split(";")) {
      const [a, b, i] = part.split(",").map(Number);
      if (!(Number.isInteger(a) && Number.isInteger(b) && a >= end && b > a && b <= text.length && G.terms[i])) { fail(`${where}: mark ${part} of "${text.slice(0, 40)}"`); return; }
      if (seen.has(i)) fail(`${where}: ${G.terms[i].id} marked twice`);
      seen.add(i); end = b; nMarks++;
    }
  };
  for (const c of D.claims) {
    checkMarks(`claim ${c.id}`, c.text, c.marks);
    if (c.terms && !(c.terms.length <= 5 && c.terms.every(x => terms.has(x)))) fail(`claim ${c.id}: terms ${c.terms}`);
    for (const k of ["from", "to", "measures"]) { const x = c.model && c.model[k] && c.model[k].term; if (x && !terms.has(x)) fail(`claim ${c.id}: model ${k} term ${x}`); }
  }
  for (const p of D.papers) {
    const m = p.marks || {};
    if (Object.keys(m).some(k => !["title", "gap", "aim"].includes(k))) fail(`paper ${p.key}: marks ${Object.keys(m)}`);
    checkMarks(`paper ${p.key} title`, p.title, m.title);
    if (m.gap || m.aim) { if (!p.gap_aim) fail(`paper ${p.key}: marks of a gap and aim it has not`); else { checkMarks(`paper ${p.key} gap`, p.gap_aim.gap, m.gap); checkMarks(`paper ${p.key} aim`, p.gap_aim.aim, m.aim); } }
  }
}

if (!process.exitCode) {
  console.log(`figures OK: ${nImg} images, ${nLink} links, ${onDisk.length} files`);
  if (G) console.log(`glossary OK: ${G.terms.length} terms, ${nMarks} marks`);
  console.log(`data OK: ${D.papers.length} papers, ${D.fields.length} fields, ${D.claims.length} claims, ${D.cites.length} citations; outside the atlas: ${D.external.length} papers, ${extClaims.size} claims`);
}
