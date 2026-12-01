// The radial layout is a pure function of the data and the view (the block between
// `// >>> layout` and `// <<< layout` in index.html). This checks that it is
// deterministic and keeps its rules: the centre at the middle, every paper in its
// year band and inside its field's sector, older papers of a re-centred view in the
// band marked earlier, no two papers on one spot, and the claims at their paper's date.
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
const { layout, time, within, TAU } = LAYOUT;
const P = new Map(D.papers.map(p => [p.key, p]));
const oldest = fid => D.papers.filter(p => within(p.field, fid)).sort((a, b) => time(a) - time(b) || (a.key < b.key ? -1 : 1))[0].key;
const ancestors = fid => { const out = []; let f = fid; while (f) { out.push(f); f = D.fields.find(x => x.id === f).parent; } return out; };

const views = [{ name: "the whole atlas", root: null, centre: D.centre }];
for (const f of D.fields) views.push({ name: f.id, root: f.id, centre: oldest(f.id) });
// re-centred views, with older papers in the band marked earlier
for (const key of ["jain2013modular", "roy2018confined", "mazumder2010prestressed"]) if (P.has(key))
  views.push({ name: `${key} in ${P.get(key).field.split("/")[0]}`, root: P.get(key).field.split("/")[0], centre: key });

let checked = 0;
for (const v of views) {
  for (const mode of ["papers", "claims"]) {
    const L = layout(D, v, mode), again = layout(D, v, mode);
    const tag = `${v.name} (${mode})`;
    const ser = x => JSON.stringify(x, (k, val) => val instanceof Map ? [...val] : val);
    if (ser(L) !== ser(again)) fail(`${tag}: two layouts of the same view differ`);
    const inView = D.papers.filter(p => within(p.field, v.root));
    if (L.nodes.size !== inView.length) fail(`${tag}: ${L.nodes.size} nodes for ${inView.length} papers`);
    const c = L.nodes.get(v.centre);
    if (!c || c.r !== 0 || L.centre !== v.centre) fail(`${tag}: ${v.centre} is not at the centre`);
    const ring = new Map(L.rings.map(g => [g.y, g.r]));
    const t0 = time(P.get(L.centre));
    const spots = [];
    for (const [key, n] of L.nodes) {
      const p = P.get(key);
      if (!within(p.field, v.root)) fail(`${tag}: ${key} lies outside the view`);
      if (key === L.centre) continue;
      if (n.earlier) {
        if (!L.earlier || n.r < L.earlier[0] - 1e-9 || n.r > L.earlier[1] + 1e-9) fail(`${tag}: ${key} is earlier but not in the earlier band`);
        if (time(p) >= t0) fail(`${tag}: ${key} is in the earlier band but not older than the centre`);
      } else {
        const lo = p.year > Math.floor(t0) ? ring.get(p.year) : L.R0, hi = ring.get(p.year + 1);
        if (!(n.r >= lo - 1e-9 && n.r <= hi + 1e-9)) fail(`${tag}: ${key} (${p.year}) at r=${n.r.toFixed(1)} is outside its year band ${lo?.toFixed(1)}–${hi?.toFixed(1)}`);
      }
      for (const f of ancestors(p.field)) {
        const s = L.sectors.find(x => x.id === f);
        if (s && !(n.theta >= s.a0 - 1e-9 && n.theta <= s.a1 + 1e-9)) fail(`${tag}: ${key} lies outside the sector of ${f}`);
      }
      if (!(n.theta > 0 && n.theta < TAU)) fail(`${tag}: ${key} has angle ${n.theta}`);
      spots.push([key, n.r * Math.sin(n.theta), -n.r * Math.cos(n.theta)]);
    }
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++)
      if (Math.hypot(spots[i][1] - spots[j][1], spots[i][2] - spots[j][2]) < 1) fail(`${tag}: ${spots[i][0]} and ${spots[j][0]} share a spot`);
    if (!L.earlier !== !inView.some(p => time(p) < t0)) fail(`${tag}: the earlier band is ${L.earlier ? "drawn without" : "missing for"} older papers`);
    const top = L.sectors.filter(s => s.depth === 0).sort((a, b) => a.a0 - b.a0);
    for (let i = 1; i < top.length; i++) if (top[i].a0 < top[i - 1].a1 - 1e-9) fail(`${tag}: sectors ${top[i - 1].id} and ${top[i].id} overlap`);
    if (mode === "claims") {
      const want = D.claims.filter(cl => within(P.get(cl.paper).field, v.root));
      if (L.claims.size !== want.length) fail(`${tag}: ${L.claims.size} claim nodes for ${want.length} claims`);
      for (const cl of want) {
        const n = L.claims.get(cl.id), pn = L.nodes.get(cl.paper);
        if (!n) continue;
        if (cl.paper !== L.centre && Math.abs(n.r - pn.r) > 1e-9) fail(`${tag}: claim ${cl.id} is not at its paper's date`);
      }
    } else if (L.claims.size) fail(`${tag}: claim nodes in the papers view`);
    checked++;
  }
}
if (!process.exitCode) console.log(`layout OK: ${checked} views (papers and claims), ${D.papers.length} papers, ${D.claims.length} claims`);
