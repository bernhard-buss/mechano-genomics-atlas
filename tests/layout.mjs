// The radial layout is a pure function of the data and the view (the block between
// `// >>> layout` and `// <<< layout` in index.html). This checks that it is
// deterministic and keeps its rules. A field (or the whole atlas): every paper of it,
// nothing at the centre, the oldest nearest it; a paper still selected from another
// field lies in the band near the centre. A centred paper: it at the centre, all later
// work that builds on it (directly or not) in any field, older only the papers it cites,
// in the band marked earlier; in the claims view a centred claim likewise with claims.
// Every paper in its year band and inside its field's sector, no two on one spot, and
// the claims at their paper's date.
// Run: node tests/layout.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const fail = msg => { console.error("✗ " + msg); process.exitCode = 1; };
const html = readFileSync(join(root, "index.html"), "utf8");
const block = html.match(/\/\/ >>> layout\n([\s\S]*?)\/\/ <<< layout/);
if (!block) { fail("no `// >>> layout … // <<< layout` block in index.html"); process.exit(1); }
const LAYOUT = new Function(block[1] + "\nreturn LAYOUT;")();
const D = JSON.parse(readFileSync(join(root, "data", "atlas.json"), "utf8"));
const { layout, time, inside, TAU } = LAYOUT;
const within = inside(D.fields);       // by the parents of the data: a top-level field may keep the ids its children had
const P = new Map(D.papers.map(p => [p.key, p]));
const C = new Map(D.claims.map(c => [c.id, c]));
const ancestors = fid => { const out = []; let f = fid; while (f) { out.push(f); f = D.fields.find(x => x.id === f).parent; } return out; };
const refsOf = key => new Set(D.cites.filter(([a]) => a === key).map(([, b]) => b));
const buildsOn = key => {
  const out = new Set(), queue = [key];
  while (queue.length) { const k = queue.pop(); for (const [a, b] of D.cites) if (b === k && a !== key && !out.has(a)) { out.add(a); queue.push(a); } }
  return out;
};
const claimsBuildingOn = id => {
  const out = new Set(), queue = [id];
  while (queue.length) { const x = queue.pop(); for (const c of D.claims) if (c.pre.some(q => q.id === x) && !out.has(c.id)) { out.add(c.id); queue.push(c.id); } }
  return out;
};

const views = [{ name: "the whole atlas", root: null }];
for (const f of D.fields) views.push({ name: f.id, root: f.id });
views.push({ name: "nucleus, with a paper of another field selected", root: "nucleus", sel: "jain2013modular" });
views.push({ name: "nucleus, with a paper of it selected", root: "nucleus", sel: "mazumder2010prestressed" });
views.push({ name: "nucleus, with a claim of another field selected", root: "nucleus", sel: "jain2013modular.2" });
for (const key of ["shivashankar1997grafting", "mazumder2010prestressed", "jain2013modular", "roy2018confined", "roy2024implanting", "paysan2025image2reg"])
  if (P.has(key)) views.push({ name: `centred on ${key}`, focus: key });
for (const c of D.claims.filter(c => c.pre.length || D.claims.some(d => d.pre.some(q => q.id === c.id))).slice(0, 8))
  views.push({ name: `centred on claim ${c.id}`, focus: c.id });

let checked = 0;
for (const v of views) {
  for (const mode of ["papers", "claims"]) {
    const L = layout(D, v, mode), again = layout(D, v, mode);
    const tag = `${v.name} (${mode})`;
    const ser = x => JSON.stringify(x, (k, val) => val instanceof Map ? [...val] : val);
    if (ser(L) !== ser(again)) fail(`${tag}: two layouts of the same view differ`);
    const claimFocus = v.focus && C.has(v.focus) && mode === "claims";
    const centre = v.focus ? (C.has(v.focus) ? C.get(v.focus).paper : v.focus) : null;
    // what must be shown, by the rules
    let want, wantClaims = null, dependsOn = new Set();
    if (!centre) {
      want = new Set(D.papers.filter(p => within(p.field, v.root)).map(p => p.key));
      const sp = v.sel ? (C.has(v.sel) ? C.get(v.sel).paper : v.sel) : null;
      if (sp && !within(P.get(sp).field, v.root)) { want.add(sp); dependsOn.add(sp); }
      if (mode === "claims") wantClaims = new Set(D.claims.filter(c => within(P.get(c.paper).field, v.root) || c.id === v.sel || (v.sel === c.paper && sp === c.paper && !within(P.get(sp).field, v.root))).map(c => c.id));
      if (L.centre) fail(`${tag}: a field view has a paper at the centre`);
    } else if (!claimFocus) {
      const builds = buildsOn(centre), refs = refsOf(centre);
      dependsOn = refs;
      want = new Set([centre, ...builds, ...refs]);
      if (mode === "claims") {
        const pre = new Set(D.claims.filter(c => c.paper === centre).flatMap(c => c.pre.map(q => q.id)));
        wantClaims = new Set(D.claims.filter(c => c.paper === centre || builds.has(c.paper) || pre.has(c.id)).map(c => c.id));
        for (const id of wantClaims) want.add(C.get(id).paper);
        for (const id of pre) dependsOn.add(C.get(id).paper);
      }
    } else {
      const fc = C.get(v.focus);
      wantClaims = new Set([fc.id, ...fc.pre.map(q => q.id), ...claimsBuildingOn(fc.id)]);
      want = new Set([...wantClaims].map(id => C.get(id).paper));
      dependsOn = new Set(fc.pre.map(q => C.get(q.id).paper));
    }
    const got = new Set(L.nodes.keys());
    for (const k of want) if (!got.has(k)) fail(`${tag}: ${k} should be shown`);
    for (const k of got) if (!want.has(k)) fail(`${tag}: ${k} should not be shown`);
    if (centre) {
      const c = L.nodes.get(centre);
      if (!c || c.r !== 0 || L.centre !== centre) fail(`${tag}: ${centre} is not at the centre`);
    }
    const t0 = centre ? time(P.get(centre)) : Math.min(...[...got].filter(k => !L.nodes.get(k).outside).map(k => time(P.get(k))));
    const ring = new Map(L.rings.map(g => [g.y, g.r]));
    const spots = [];
    for (const [key, n] of L.nodes) {
      const p = P.get(key);
      if (key === L.centre) continue;
      if (n.earlier) {
        if (!L.earlier || n.r < L.earlier[0] - 1e-9 || n.r > L.earlier[1] + 1e-9) fail(`${tag}: ${key} is earlier but not in the band`);
        if (!n.outside && time(p) >= t0) fail(`${tag}: ${key} is in the earlier band but not older than the centre`);
        if (!dependsOn.has(key)) fail(`${tag}: ${key} is in the band but neither depended on nor an outside selection`);
      } else {
        const lo = p.year > Math.floor(t0) ? ring.get(p.year) : L.R0, hi = ring.get(p.year + 1);
        if (!(n.r >= lo - 1e-9 && n.r <= hi + 1e-9)) fail(`${tag}: ${key} (${p.year}) at r=${n.r.toFixed(1)} is outside its year band ${lo?.toFixed(1)}–${hi?.toFixed(1)}`);
        for (const f of ancestors(p.field)) {
          const s = L.sectors.find(x => x.id === f);
          if (s && !(n.theta >= s.a0 - 1e-9 && n.theta <= s.a1 + 1e-9)) fail(`${tag}: ${key} lies outside the sector of ${f}`);
        }
      }
      if (!(n.theta >= 0 && n.theta < TAU)) fail(`${tag}: ${key} has angle ${n.theta}`);
      spots.push([key, n.r * Math.sin(n.theta), -n.r * Math.cos(n.theta)]);
    }
    if (!centre) {
      const oldest = [...got].filter(k => !L.nodes.get(k).outside).sort((a, b) => time(P.get(a)) - time(P.get(b)))[0];
      if (Math.abs(L.nodes.get(oldest).r - L.R0) > 1e-9) fail(`${tag}: the oldest paper ${oldest} is not on the innermost ring`);
    }
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++)
      if (Math.hypot(spots[i][1] - spots[j][1], spots[i][2] - spots[j][2]) < 1) fail(`${tag}: ${spots[i][0]} and ${spots[j][0]} share a spot`);
    if (!L.earlier !== ![...L.nodes.values()].some(n => n.earlier)) fail(`${tag}: the band is ${L.earlier ? "drawn empty" : "missing"}`);
    const top = L.sectors.filter(s => s.depth === 0).sort((a, b) => a.a0 - b.a0);
    for (let i = 1; i < top.length; i++) if (top[i].a0 < top[i - 1].a1 - 1e-9) fail(`${tag}: sectors ${top[i - 1].id} and ${top[i].id} overlap`);
    if (mode === "claims") {
      const gotClaims = new Set(L.claims.keys());
      for (const id of wantClaims) if (!gotClaims.has(id)) fail(`${tag}: claim ${id} should be shown`);
      for (const id of gotClaims) if (!wantClaims.has(id)) fail(`${tag}: claim ${id} should not be shown`);
      for (const id of gotClaims) {
        const n = L.claims.get(id), pn = L.nodes.get(C.get(id).paper);
        if (C.get(id).paper !== L.centre && !pn.outside && Math.abs(n.r - pn.r) > 1e-9) fail(`${tag}: claim ${id} is not at its paper's date`);
      }
      if (claimFocus && (L.claims.get(v.focus).r !== 0)) fail(`${tag}: the centred claim is not at the centre`);
    } else if (L.claims.size) fail(`${tag}: claim nodes in the papers view`);
    checked++;
  }
}
// Several top-level fields as siblings (the global atlas): the real data wrapped in a field "mg", with a clone of it
// as a sibling field "alt" (its own papers, citations and claims, none across). The global view shows both side by
// side, each paper in the sector of its own top-level field; a field or a paper shows nothing of the other.
{
  const wrap = (pre, label, colour) => ({
    fields: [{ id: pre, label, short: label, parent: null, colour, order: 0 },
      ...D.fields.map(f => ({ ...f, id: `${pre}/${f.id}`, parent: f.parent ? `${pre}/${f.parent}` : pre }))],
    papers: D.papers.map(p => ({ ...p, key: `${pre}:${p.key}`, field: `${pre}/${p.field}` })),
    cites: D.cites.map(([a, b]) => [`${pre}:${a}`, `${pre}:${b}`]),
    claims: D.claims.map(c => ({ ...c, id: c.id.replace(/^[^.]+/, k => `${pre}:${k}`), paper: `${pre}:${c.paper}`, pre: c.pre.map(q => ({ ...q, id: q.id.replace(/^[^.]+/, k => `${pre}:${k}`) })) })),
  });
  const a = wrap("mg", "Mechano-Genomics", "#0072B2"), b = wrap("alt", "Another field", "#D55E00");
  const G = { ...D, centre: `mg:${D.centre}`, fields: [...a.fields, ...b.fields.map(f => ({ ...f, order: f.order + a.fields.length }))],
    papers: [...a.papers, ...b.papers], cites: [...a.cites, ...b.cites], claims: [...a.claims, ...b.claims], external: [], start: "mg" };
  const top = f => f.split("/")[0];
  const withinG = inside(G.fields);
  const gviews = [{ name: "global root", root: null }, { name: "mg", root: "mg" }, { name: "alt", root: "alt" }, { name: "alt/nucleus", root: "alt/nucleus" },
    { name: "centred on an mg paper", focus: "mg:mazumder2010prestressed" }, { name: "centred on an alt paper", focus: "alt:mazumder2010prestressed" }];
  for (const v of gviews) for (const mode of ["papers", "claims"]) {
    const L = layout(G, v, mode), tag = `global: ${v.name} (${mode})`, shown = [...L.nodes.keys()];
    const ser = x => JSON.stringify(x, (k, val) => val instanceof Map ? [...val] : val);
    if (ser(L) !== ser(layout(G, v, mode))) fail(`${tag}: two layouts of the same view differ`);
    if (!v.focus) {
      const want = G.papers.filter(p => withinG(p.field, v.root)).map(p => p.key);
      if (shown.length !== want.length || want.some(k => !L.nodes.has(k))) fail(`${tag}: shows ${shown.length} papers, wanted ${want.length}`);
    } else {
      const other = v.focus.startsWith("mg:") ? "alt:" : "mg:";
      if (shown.some(k => k.startsWith(other))) fail(`${tag}: shows a paper of the sibling field`);
      if (!L.nodes.has(v.focus) || L.centre !== v.focus) fail(`${tag}: the centred paper is not at the centre`);
    }
    if (v.root === "mg" && shown.some(k => k.startsWith("alt:"))) fail(`${tag}: shows a paper of the sibling field`);
    if (v.root === "alt/nucleus" && shown.some(k => !withinG(G.papers.find(p => p.key === k).field, "alt/nucleus"))) fail(`${tag}: shows a paper outside the field`);
    if (!v.root && !v.focus) {
      const tops = L.sectors.filter(s => s.depth === 0).sort((x, y) => x.a0 - y.a0);
      if (tops.map(s => s.id).sort().join() !== "alt,mg") fail(`${tag}: top-level sectors ${tops.map(s => s.id)}`);
      for (let i = 1; i < tops.length; i++) if (tops[i].a0 < tops[i - 1].a1 - 1e-9) fail(`${tag}: sectors overlap`);
      for (const [k, n] of L.nodes) {
        const sec = tops.find(s => s.id === top(G.papers.find(p => p.key === k).field));
        if (!(n.theta >= sec.a0 - 1e-9 && n.theta <= sec.a1 + 1e-9)) fail(`${tag}: ${k} lies outside its top-level sector`);
      }
      if (mode === "claims" && L.claims.size !== G.claims.length) fail(`${tag}: ${L.claims.size} claims shown of ${G.claims.length}`);
    }
    checked++;
  }
}
// The real data holds mechano-genomics (whose children keep their old ids) and, since the papers of the thesis register
// were drawn, its sibling domains (skin, tgfb, …) with papers, and may hold top-level fields without any. This adds a
// further sibling domain "sk" with a few papers, a field of it without any, and a top-level field without any.
// Fields are found by their parents, a field without papers has no sector, the whole atlas has a sector for every
// top-level field with papers, and while only one top-level field has papers the whole atlas is cut from it.
{
  const mg = D.fields.find(f => !f.parent).id;
  const tops1 = layout(D, { root: null }, "papers").sectors.filter(s => s.depth === 0).map(s => s.id).sort().join();
  const mains = D.fields.filter(f => f.parent === mg).map(f => f.id).sort().join();
  const populated = D.fields.filter(f => !f.parent && D.papers.some(p => within(p.field, f.id))).map(f => f.id);
  if (populated.length === 1 && tops1 !== mains) fail(`one top-level field: the whole atlas has sectors ${tops1}, wanted ${mains}`);
  if (populated.length > 1 && tops1 !== [...populated].sort().join()) fail(`${populated.length} top-level fields: the whole atlas has sectors ${tops1}, wanted ${populated}`);
  if (D.fields.filter(f => f.parent === mg).some(f => !within(f.id, mg))) fail("a main field is not within the top-level field");
  const mgPapers = D.papers.filter(p => within(p.field, mg)).length, some = D.papers.slice(0, 4);
  const G = { ...D, fields: [...D.fields, { id: "sk", label: "Skin", short: "Skin", parent: null, colour: "#916130", order: D.fields.length },
      { id: "sk/a", label: "A", short: "A", parent: "sk", colour: "#916130", order: D.fields.length + 1 },
      { id: "sk/empty", label: "Empty", short: "Empty", parent: "sk", colour: "#916130", order: D.fields.length + 2 },
      { id: "nothing", label: "Nothing", short: "Nothing", parent: null, colour: "#8A8A8A", order: D.fields.length + 3 }],
    papers: [...D.papers, ...some.map(p => ({ ...p, key: `sk:${p.key}`, field: "sk/a" }))] };
  const inG = inside(G.fields);
  const all = layout(G, { root: null }, "papers"), tops = all.sectors.filter(s => s.depth === 0).map(s => s.id).sort().join();
  if (tops !== [...populated, "sk"].sort().join()) fail(`two populated top-level fields: sectors ${tops}`);
  if (all.nodes.size !== D.papers.length + some.length) fail(`the whole atlas shows ${all.nodes.size} papers`);
  if (all.sectors.some(s => s.id === "sk/empty" || s.id === "nothing")) fail("a field without papers has a sector");
  for (const root of [...populated, "sk"]) {
    const L = layout(G, { root }, "papers");
    if (!L || [...L.nodes.keys()].some(k => !inG(G.papers.find(p => p.key === k).field, root))) fail(`${root}: shows a paper of another top-level field`);
  }
  if (layout(G, { root: mg }, "papers").nodes.size !== mgPapers) fail("the top-level field shows other than its papers");
  for (const root of ["sk/empty", "nothing"]) if (layout(G, { root }, "papers") !== null) fail(`${root}: a field without papers has a layout`);
  checked += 5;
}
// The arrow between two level circles (the block `// >>> arrows`): for every pair of levels, itself included, it
// leaves the source circle 1px outside its edge along the ray from the centre, its arrowhead's tip stops 1px
// outside the target circle's edge on the ray to the target's centre, and the head points at that centre.
{
  const ab = html.match(/\/\/ >>> arrows\n([\s\S]*?)\/\/ <<< arrows/);
  if (!ab) fail("no `// >>> arrows … // <<< arrows` block in index.html");
  else {
    const ARROW = new Function(ab[1] + "\nreturn ARROW;")();
    const n = D.vocab.levels.length, X = i => 14 + i * (312 / (n - 1)), Y = 36, r = 5.5, want = r + ARROW.EDGE + ARROW.GAP;
    const near = (x, y, tag) => { if (Math.abs(x - y) > 0.02) fail(`arrow ${tag}: ${x.toFixed(3)}, wanted ${y.toFixed(3)}`); };
    let pairs = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const A = [X(i), Y], B = [X(j), Y], lift = 10 + Math.min(18, Math.abs(X(j) - X(i)) / 8), tag = `${D.vocab.levels[i].id} → ${D.vocab.levels[j].id}`;
      const g = ARROW.between(A, r, B, r, lift);
      const nums = g.d.match(/-?\d+(\.\d+)?/g).map(Number), p0 = [nums[0], nums[1]], pn = [nums.at(-2), nums.at(-1)], c1 = [nums[2], nums[3]], c2 = [nums.at(-4), nums.at(-3)];
      near(Math.hypot(p0[0] - A[0], p0[1] - A[1]), want, `${tag}: the start's distance from the source's centre`);
      near(Math.hypot(g.tip[0] - B[0], g.tip[1] - B[1]), want, `${tag}: the tip's distance from the target's centre`);
      // the path ends one tip length before the tip, the head pointing along the ray to the centre
      const u = [(B[0] - g.tip[0]), (B[1] - g.tip[1])], ul = Math.hypot(...u), e = [pn[0] - g.tip[0], pn[1] - g.tip[1]];
      near(Math.hypot(...e), ARROW.TIP, `${tag}: the path's end from the tip`);
      near((u[0] * e[1] - u[1] * e[0]) / ul, 0, `${tag}: the head is not aimed at the target's centre`);
      if (u[0] * e[0] + u[1] * e[1] > 0) fail(`${tag}: the head points away from the target`);
      const t0 = [c1[0] - p0[0], c1[1] - p0[1]], o = [p0[0] - A[0], p0[1] - A[1]];     // the start leaves along the ray from the centre
      near((t0[0] * o[1] - t0[1] * o[0]) / Math.hypot(...t0), 0, `${tag}: the start does not leave along the ray from the source's centre`);
      const t1 = [pn[0] - c2[0], pn[1] - c2[1]];                                         // the end arrives along the ray to the centre
      near((t1[0] * u[1] - t1[1] * u[0]) / Math.hypot(...t1), 0, `${tag}: the end's tangent is not the ray to the target's centre`);
      if (!(g.apex < Y - r)) fail(`${tag}: the arc does not rise above the circles (apex ${g.apex})`);
      pairs++;
    }
    checked += pairs;
  }
}
// rim labels: no two visible names cover each other, in every field view, at several scales
{
  const { rimLabels, rimOverlap } = LAYOUT;
  if (typeof rimLabels !== "function") fail("LAYOUT.rimLabels is missing");
  const tw = (s, px) => String(s).length * px * 0.58;     // a little wide, so the test is strict
  const views = [{ name: "the whole atlas", root: null }, ...D.fields.map(f => ({ name: f.id, root: f.id }))];
  let pairs = 0;
  for (const v of views) {
    const L = layout(D, { root: v.root, focus: null }, "papers");
    if (!L.sectors.length) continue;
    for (const s of [0.35, 0.7, 1, 1.6, 2.5]) {
      const P = rimLabels(L.sectors, D.fields, s, tw).filter(p => p.show);
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
        if (rimOverlap(P[i], P[j], s)) fail(`rim labels overlap in ${v.name} at scale ${s}: ${P[i].id} ("${P[i].label}") and ${P[j].id} ("${P[j].label}")`);
        pairs++;
      }
      for (const p of P) {
        const room = (p.a1 - p.a0) * p.rl * s;
        if (tw(p.label, p.size) > room + 0.5) fail(`rim label longer than its arc in ${v.name} at scale ${s}: ${p.id} ("${p.label}")`);
      }
    }
  }
  checked += pairs;
}

if (!process.exitCode) console.log(`layout OK: ${checked} views (papers and claims), ${D.papers.length} papers, ${D.claims.length} claims`);
