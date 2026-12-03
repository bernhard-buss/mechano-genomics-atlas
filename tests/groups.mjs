// The details of a paper or claim come in groups below an always-visible block. Above the groups lies one row of
// links (.gnav) that scrolls up with the content and then stays at the top of the panel. This checks, from the
// page's own CSS and script, what that row must keep (it is the only sticky part of the panel; it is the same at
// every width: no tabs, no rail, no media query for it; it wraps instead of scrolling sideways) and what the
// groups must keep (a header button with aria-expanded and aria-controls, a region that can be hidden, closed by
// default). How the panel looks in a browser is checked by hand; what the panels contain, in tests/smoke.mjs.
// Run: node tests/groups.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const fail = msg => { console.error("✗ " + msg); process.exitCode = 1; };
const html = readFileSync(join(root, "index.html"), "utf8");
const css = (html.match(/<style[^>]*>([\s\S]*?)<\/style>/) || [])[1];
if (!css) { fail("no <style> in index.html"); process.exit(1); }

// the rules of the style sheet, each with the at-rules around it ("" at the top level)
const rules = [];
{
  const src = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const walk = (text, at) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf("{", i);
      if (open < 0) break;
      const head = text.slice(i, open).trim();
      let depth = 1, j = open + 1;
      while (j < text.length && depth) { if (text[j] === "{") depth++; else if (text[j] === "}") depth--; j++; }
      const body = text.slice(open + 1, j - 1);
      if (head.startsWith("@media") || head.startsWith("@supports")) walk(body, (at ? at + " " : "") + head);
      else if (!head.startsWith("@")) rules.push({ at, sel: head, body });
      i = j;
    }
  };
  walk(src, "");
}
const has = (r, re) => re.test(r.body);

// 1. the row of links: sticky, wrapping, one rule for every width
const nav = rules.filter(r => /\.gnav\b/.test(r.sel));
const base = nav.find(r => r.sel === ".gnav" && r.at === "");
if (!base) fail("no top-level `.gnav` rule");
else {
  if (!has(base, /position:\s*sticky/)) fail(".gnav is not position:sticky");
  if (!has(base, /top:\s*[^;]+/)) fail(".gnav has no top offset");
  if (!has(base, /display:\s*flex/) || !has(base, /flex-wrap:\s*wrap/)) fail(".gnav does not wrap (display:flex; flex-wrap:wrap)");
  if (has(base, /overflow-x:\s*(auto|scroll)/) || has(base, /white-space:\s*nowrap/)) fail(".gnav scrolls sideways or does not wrap");
  if (!has(base, /background:/)) fail(".gnav has no background (the content would show through it when it sticks)");
  const z = +((base.body.match(/z-index:\s*(\d+)/) || [])[1] || 0);
  if (z < 2) fail(`.gnav has no z-index above the content (${z})`);
}
for (const r of nav) {
  if (r.at) fail(`.gnav is changed inside ${r.at}: the row is the same at every width (${r.sel})`);
  if (r.sel !== ".gnav" && has(r, /position:|display:\s*(none|block|grid)|flex-direction/)) fail(`${r.sel} changes the position or direction of the row`);
}
// the row keeps the same place (it sticks at the top edge of the scrolling panel, whatever the panel's padding)
if (!/top:\s*calc\(-1\s*\*\s*var\(--pbt\)\)/.test(base ? base.body : "")) fail(".gnav does not stick at the panel's top edge (top: calc(-1 * var(--pbt)))");
if (!rules.some(r => r.sel === "#pbody" && /padding:\s*var\(--pbt\)/.test(r.body))) fail("#pbody does not take its top padding from --pbt");

// 2. nothing else in the panel is sticky: not the header, the title, the bibliography, Gap and aim, the figure
for (const r of rules) {
  if (!/position:\s*sticky/.test(r.body)) continue;
  const inPanel = /(^|[\s,>+~])(#panel|#pbody|\.ph|\.peekline|\.gapaim|\.fig\b|\.links|\.au\b|\.meta|\.tchips|\.grp|\.ghead|\.gtoggle|\.gbody|h2|h3)/.test(r.sel);
  if (inPanel) fail(`${r.sel} is sticky: only the row of links may be`);
}

// 3. the markup of the groups: header button, region, closed unless open, one sticky row, no tabs
const m = html.match(/function groupsHtml[\s\S]*?\n}\n/);
if (!m) fail("no groupsHtml()");
else {
  const f = m[0];
  if (!/<button type="button" class="gtoggle"/.test(f)) fail("the group header is not a <button>");
  if (!/aria-expanded=/.test(f) || !/aria-controls=/.test(f)) fail("the group header lacks aria-expanded / aria-controls");
  if (!/role="region"/.test(f) || !/aria-labelledby=/.test(f)) fail("the group body is not a labelled region");
  if (!/\$\{open\[i\] \? "" : " hidden"\}/.test(f)) fail("a closed group is not hidden");
  if (/role="tab(list)?"/.test(f) || /role="tab(list)?"/.test(html.slice(html.indexOf("function paperPanel"), html.indexOf("function renderPanel")))) fail("the groups use tabs");
  if ((f.match(/<nav /g) || []).length !== 1) fail("there is not exactly one row of links");
}
// the groups of a panel are closed unless the panel opts in: open only where the group says so
const panels = html.slice(html.indexOf("function paperPanel"), html.indexOf("function renderPanel"));
if (!/open: cs\.length <= 2 \|\| here/.test(panels)) fail("the claims of a paper do not open for one or two claims (or for a claim in focus)");
// the row is not drawn inside the always-visible block: it follows the figure
if (!/\$\{top\}\s*\n\s*\$\{groupsHtml\(key, "paper", groups\)\}/.test(panels)) fail("the groups do not follow the top figure in the paper panel");

if (!process.exitCode) console.log("groups OK: one sticky wrapping row, the same at every width; nothing else sticky; groups closed by default");
