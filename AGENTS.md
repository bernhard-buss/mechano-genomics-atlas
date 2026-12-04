# Mechano-Genomics Atlas — notes for coding agents

This file is the one place for these notes. `CLAUDE.md` only imports it (`@AGENTS.md`),
so that Claude Code reads the same text; add and change notes here, not there.

A public radial browser of papers and claims in mechanogenomics, part of the
work of Bernhard Buss in the group of Prof. G.V. Shivashankar (ETH Zurich /
Paul Scherrer Institute).

- The whole tool is `index.html` (HTML + CSS + JS, no build step, no
  dependencies, no CDN) plus the generated `data/`. GitHub Pages is deployed
  by the workflow `.github/workflows/ci.yml` (Pages source "GitHub Actions"):
  every push to `main` runs `tests/page.mjs`, `tests/data.mjs`,
  `tests/layout.mjs`, `tests/groups.mjs` and `tests/smoke.mjs` and deploys only if all pass,
  about a minute later. Keep `main` working.
- **Work on `main` directly**; do not open pull requests. Use semantic commit
  messages. Show the diff and wait for explicit approval before committing.
  Push only when asked (an explicit "push").
- **Not indexed.** `<meta name="robots" content="noindex, nofollow">` must
  stay in the `<head>` of every HTML page, from the first commit. The CI test
  (`tests/page.mjs`) fails if any `.html` file in the repository (found
  recursively, excluding `node_modules` and `.git`) is missing the tag. Do
  not add a `robots.txt` that blocks the page (crawlers would then never see
  the `noindex`). GitHub Pages ignores `robots.txt` on project sites anyway.
  The tag hides the page from search results; it is not private, and anyone
  with the address can still open it.
- **Public values only.** This repository may hold bibliographic data,
  hand-checked claims, and figure images only where the licence allows them here.
  Lab data never go here, and PDFs never go here.
- **Figure licences (decision of 2026-12-04).** The atlas is a non-commercial
  public site, so a figure image is shown under CC BY, CC BY-SA, CC0, public
  domain, CC BY-NC, CC BY-NC-SA, CC BY-NC-ND or CC BY-ND, read for the published
  version and never for third-party material. All rights reserved and unknown
  stay link cards (so does a Wiley paper whose only licence text is the generic
  "OA articles are governed by the applicable Creative Commons licence" line).
  A CC BY-NC-ND or CC BY-ND image is the original file,
  unmodified and uncropped, with no thumbnail of its own (`thumb` is the
  original; the page scales it). Every shown figure carries a visible credit:
  authors, journal, year and figure, the licence linked to its deed
  (`licence_url`), the link to the paper, and for a non-commercial licence the
  notice "Non-commercial use only" (share-alike: the licence stays CC
  BY-NC-SA; CC BY-ND: "Shown unmodified", no such notice). `tests/data.mjs` and `tests/smoke.mjs` check this.
- **Every factual statement has a checked source.** Never state a value, DOI,
  finding or claim text from memory. Check each claim against its abstract or
  full text before it is shown on the page, and record the source location
  and its status (`full text`, `abstract`, or `placeholder` for demo data
  only; `unchecked` claims are never exported). Until a claim has been
  checked against its sources, any comparison that involves it is marked
  unverified. A comparison (what is new, shared or contradicting) must come
  from the claim texts themselves; if a model writes it, mark it as generated
  and show it next to the texts it compares.
- **`data/` is generated, never edited.** See `data/README.md`.
  `data/atlas.js` (`window.MGA`) and `data/atlas.json` come from the `atlas/`
  folder of the private repository `dermal-rejuvenation`
  (`pixi run export-atlas`; its `atlas/README.md` has the claim format and
  the rules). Change fields, papers and claims there, never here.
- **Numbers in prose are computed, not typed.** Do not type a value that
  should come from `data/` into the page or the README: it goes stale the
  next time the data change.
- **Versions are for the people using the viewer.** `CHANGELOG.md` (and a
  `VERSION` on the page, once one is shown) change only for user-facing
  changes: a new feature, or a change in what the viewer shows → new **minor**
  version (0.x.0); a fix the user can notice → **patch** (0.x.y). Technical
  work (refactoring, tests, comments, `AGENTS.md`/`README.md`, repository
  files such as `LICENSE`) and minimal cosmetic tweaks get **no** new version
  and **no** changelog entry; they ride along with the next user-facing
  release. Changelog entries (newest first, `## Unreleased` or
  `## x.y.z — YYYY-MM-DD`) say what the user can do or see differently, not
  how it was built.
- Check after changes: `node tests/page.mjs && node tests/data.mjs && node tests/layout.mjs && node tests/groups.mjs && node tests/smoke.mjs`;
  serve the folder (`.claude/static_server.js`, port 8767, git-ignored, with a
  `.claude/launch.json` named "atlas") and look at it at desktop, tablet and
  phone sizes, a phone on its side too (e.g. 667 × 375), light and dark, with
  no console errors. `tests/smoke.mjs` runs its scenario on three screens:
  desktop, phone (upright, the sheet) and sideways (the drawer).

## How the viewer is built

- **The layout is a pure function** (`LAYOUT.layout(data, view, mode)`, the
  block between `// >>> layout` and `// <<< layout`; `tests/layout.mjs` runs
  it on its own). Radius = publication date (year and month, mid-year when the
  month is unknown) on a straight scale from the oldest paper shown (or the
  centred paper) to the end of the latest year; angle = sector, in proportion
  to the papers of each field, the order of `fields`, a gap at 12 o'clock for
  the year labels; within a field the papers follow golden-ratio steps in date
  order. A sub-field's border starts at its first paper. Two kinds of view:
  - a **field** (`view.root` a field, or null for the whole atlas; no
    `view.focus`): every paper of it, nothing at the centre, the oldest on the
    innermost ring. `view.sel` keeps a paper or claim selected from before: of
    the field, it is simply on its rings; of another field, it lies in the band
    near the centre (`outside`, labelled *outside the field*), at the angle of
    the field papers it is linked with;
  - a **focus** (`view.focus` a paper key, or a claim id in the claims view):
    it at the centre (r = 0), all later work that builds on it in any field
    (the transitive closure of "cited by", for a claim of "built on by"), and
    older than it only what it depends on directly (its references, its
    prerequisites), in the band `earlier`.
  The sector tree is cut from the lowest field that holds every paper shown
  (`base`). In the claims view the claims of a paper share its radius and are
  spread over its leaf by the same rule. Never add randomness or state.
- **Drawing** (`draw()`) reads a *frame*: a layout, or `blend()` of two
  layouts during the animation between views (polar interpolation per element by
  id, fading what appears or goes; 0.9 s ease-in-out, instant under
  `prefers-reduced-motion`). The world group is scaled by the zoom; dots,
  rings and lines keep their pixel size (`vector-effect`, radii divided by the
  scale). Names (`placeLabels()`) are placed in screen space, greedily by
  priority (centre, selection, chain, then most cited inside the atlas), only
  where they fit; the year chip from zoom 1.6, every ring label from about
  2.2–2.6. Field names on the rim: the full label where it fits, else the
  field's `short` name (`shortOf`, from `fields.yaml`), down to 0.78 of its
  size, else left out; sub-fields too, at any zoom.
- **Lines** (`drawEdges`, `edgePath`): every entry of `EDGES` reads "a depends
  on b". A line leaves b (the earlier work, the cause) outward along b's radius
  and enters a (the later work, the dependent) from the inside along a's
  radius, whatever is selected; each handle is at most a third of the radial
  distance between the ends, so a line does not overshoot and double back,
  but at least `FAN_MIN` (0.1) of the line's length, so papers of nearly the
  same date still show the direction (only where the later work lies further
  in does it turn); solid or dashed only says on which side of
  the selection the line lies (references and prerequisites solid, citing
  and building-on work dashed); to the link depth `S.depth` (control
  **Links − 1 +**, `#depthbar`, `setDepth`, 1–`DEPTH_MAX`; every visit opens at 1, not stored)
  each further step `out2` (references of references), `in2` (citers of
  citers), `pre2`, `post2` for claims, fainter per step (inline opacity
  `lineFade(lvl)`, never below 0.25). `DEPTH_MAX` is computed from the data
  (`stepsFrom`): the most steps any paper or claim needs until every line of
  its chain is drawn, so at the top of the control a centred paper has a line
  to every paper on the map; never type it. The lines are those of the hovered paper (`S.hover`, mouse only,
  `setHover`), else of the selection; `drawEdges` sets the
  classes of dots and names alike; the hovered paper is outlined and
  `#hovercard` (lower-left corner of the map, `hoverCard()`) gives its title,
  journal, field and citation counts (a claim: its text).
  `tests/smoke.mjs` checks both ends of every line around a centred paper and
  a centred claim.
- **Navigation** (no double clicks or double taps anywhere: there is no
  `dblclick` handler and no timing between clicks, so a tap does the same as a
  click; keep it so): one click selects (`select(id)`: details, lines,
  highlight; the view stays; one not on the map comes in: in a field in the
  band, from a centred paper in the whole atlas); a click on the selected paper
  or claim again centres it (`focus(id)`, the animated re-centring; on the
  centred, selected one it does nothing). Inside the disc (radius `R`: the
  sectors, the band, the middle, the gaps) a click on the background unselects
  (`unselect`), as does the × in the path (it stands only beside a selection
  that is not the centre, where it would read as "leave"). A click outside the
  disc goes back one level, `up({ keep: true })`, the selection kept (nothing
  at the whole atlas). A field opens only by its name on the rim
  (`data-flabel`), in the path or in the panel; a click in its sector only
  unselects. The hit zones are decided in the `pointerup` handler:
  label → `drill`, dot → select or centre, `outside` → up, else unselect.
  `drill(field)` and `fullAtlas()` show a field and keep the
  selection (`S.sel`); `up()` steps claim → paper → field → parent field. Each
  of these view changes pushes a history entry (`history.state.mga` counts
  them for the back button); selection, the papers/claims switch and levels
  only replace it, except a step made in the panel (a paper or claim in its
  lists, centring, a field): it pushes an entry with `from`, the step it
  leaves (`panelFrom`), which the panel offers as its back link (`.pback`,
  `backLink()`, `history.back()`); before it, the entry it leaves records
  how far the panel was scrolled (`history.state.scroll`), restored on
  `popstate`. Back within the same view keeps the zoom. The arrow keys move a keyboard cursor (`S.cur`,
  `moveCursor`), `Enter` selects what it is on, `C` centres it.
- **The details of a paper or claim are in groups** (`groupsHtml`, `GCUR`, the
  `// the groups of the details` block). Always visible and not sticky: the
  header, title, authors, links, term chips, Gap and aim, the top figure (and,
  in the claim panel, the claim card). Below it one row of links (`.gnav`) and
  the groups, each a `<section class="grp" data-g>` with a header button
  (`.gtoggle`, `aria-expanded`, `aria-controls`, the count in its text) over a
  `.gbody` region that is `hidden` while closed: `claims` (open for one or two
  claims), `later`, `depends`, `outside`, `background`, `figs` (paper), `fig`,
  `depends`, `later`, `outside`, `background` (claim). The row is the only
  sticky part of the panel and is the same at every width (no tabs, no rail,
  no media query; it wraps): `position:sticky; top:calc(-1 * var(--pbt))`,
  where `--pbt` is `#pbody`'s top padding. A group without content is left
  out; the row shows only with two groups or more. Whether a group is open,
  strongest first: this panel's own state (`GSTATE`: a header click, a jump,
  Expand/Collapse all, a figure or claim revealed by `groupReveal`), the choice
  kept in `localStorage` `mga_groups` (`paper.claims`, `claim.depends`, …; only
  a header click is kept, read fresh each time), the group's default. A
  toggle changes state in place (`groupSync`), it does not draw the panel
  again. The long list of later work shows its first `GCAP` (20) rows until
  *Show all* (`GALL`). ↑ ↓ Home End move between headers, Esc in a group goes
  back to its header. `tests/groups.mjs` checks the CSS rules (one sticky
  row, none at a media query), `tests/smoke.mjs` the behaviour; `__mga.groups()`
  is the test hook.
- **Works outside the atlas are panel-only** (`D.external`; the `// outside the
  atlas` block: `X`, `XC`, `XP`, `extUsers`, `xlabel`). A paper or claim may carry
  `builds_on_external` (cited, with `where`) and `background` (not cited, with `why`);
  `extRefsHtml` (claim cards), `extRefsLists` (claim panel) and `extGroups` (paper panel) list them, each opening
  an entry in the panel (`data-act="ext"` → `showExternal`, `S.ext`, `externalPanel`,
  `usedByHtml`, `closeExternal`). They are never nodes: the layout, the lists, the
  search, `D.papers` / `D.claims` and every count ignore them, and a selection on the
  map, a view change or `go()` closes the entry (`S.ext` is kept only by a step back
  to it, `popstate`/`readUrl`). The step into one is a history entry whose `from` is
  where it was opened, so ‹, ×, Esc and the browser's back return. Marks: dashed
  `.xtag` "not on the map" for a citation, dotted `.btag` "background" for context,
  `.sw.ext` a hollow dot. Never mix the two; background is editorial, not a dependency.
- **The address holds the view** (`stateQuery`, `syncUrl`, `pushUrl`,
  `readUrl`): `c` the centred paper or claim, or `f` the field; `s` what is
  selected (with `c` only when it is not the centred one, `s=` for nothing);
  `x` an entry outside the atlas open in the panel; `lv` level; `g` a glossary term in the panel;
  `tf` the term filter (comma-separated ids), `tn=0` without narrower terms, `cp=1` the comparison in the panel;
  a `#help/topic/entry` or `#fig/id` hash is kept. The settings `v`
  (papers/claims), `m` (map/list), `o` (the list's order: `date-desc` at the
  start, `setSort`; written while the list is shown), `d` (link depth) and
  `t` (light/dark) are kept in this browser when the reader changes them
  (`mga_mode`, `mga_list`, `mga_sort`, `mga_depth`, `mga_theme`; a centred claim switches to claims without
  storing it); on opening, the address overrides them (`readUrl`, and the
  script in `<head>` for `t`), else the kept value, else the start value.
  The address always carries `v`, `m`, `d` (and `t` once chosen), so a
  reload keeps an override; the link button (`stateQuery(true)`) adds `t`
  also when it follows the system, so a shared link opens the same for
  anyone. Back and forward change neither `d` nor
  `t`. A new state goes into all four and into the help entry
  `start/share`.
- **Help is part of every feature** (as in the dermal viewer): an entry in
  `HELP` (topic → entries), an ⓘ (`<a class="hl" data-help="topic/entry">`)
  on its control, and, if user-facing, `VERSION` and `CHANGELOG.md`. Numbers
  in help come from the data (`data-n`, `computeNumbers()`), never typed.
  `tests/smoke.mjs` fails on a `data-help` or `hl("…")` target without an
  entry and on a `VERSION` without a changelog entry; `tests/page.mjs` checks
  the changelog heading and the `data/atlas.js` script tag.
- **Screens**: desktop (≥ 1100 × 620 px) map and panel side by side; below
  that the panel is a drawer from the right (`body.popen`; the disc moves into
  the free part, and so do the controls on the right of the map: `#crumbs`,
  `#depthbar`, `#zoombar`; its width is `--drawer`, narrower on short screens);
  a screen at most 500 px high (a phone on its side) gets the drawer too, and
  a header in one line (the name kept for screen readers only), because a
  sheet would leave a strip of map; phones held upright (≤ 700 px wide, over
  500 px high: `PHONE`, and the same CSS media query) a bottom sheet with two heights only
  (`body[data-sheet]`: `peek`, a line with the chosen paper and its buttons,
  so the map stays usable; `full`, up to the header), switched by the handle
  (*▴ Details* / *▾ Back to the map*), **Details ▴** or `Esc`. Centring a paper
  never expands it. Over the map: `#crumbs` holds the path row (`.crow`:
  the path on one line, its steps shrinking with an ellipsis, ☰; on a phone,
  Back at the top left of the map) and **Links** (`#depthbar`): on a
  desktop, where there is no ☰, one row with **Links** at its right end; elsewhere
  two rows, **Links** under ☰. A click on a field or *Atlas* in the path goes
  there; there is no up-arrow button; the key `U` still goes up one step.
  Under them, centred over the disc, the title (`#vtitle`, `renderTitle`, a
  serif face): *Mechano-Genomics* for the whole atlas, else the label of
  the open field (for a centred paper the layout's `base`); on a phone (`SMALL`,
  `fname()`: under 700 px wide or 500 px high) the field's short name, here and in the
  panel, list and legend; `fit()` places it and moves the disc down by its height;
  left out below 420 px of map height, or on a phone below 300 px; with under
  420 px it stands on a second row under the path, so the path can use the full width,
  and the disc is placed just below that row (Links shares the title's row).
  On a phone, upright or on its side (and any other short window: `max-width: 700px` or
  `max-height: 500px`), Back (`#backbtn`, still in the header's markup) is placed over
  the top left of the map, and the crumbs row makes room for it. A tablet or a desktop
  keeps Back in the header.
  On a phone (`SMALL`) `fit()` sizes the disc from the height left under the title:
  bands for the rim names (`RIMBAND`: 26 px top, 36 bottom, 34 sides) only when the
  view has more than one sector (`rimNames()`), else 3 px margins; the title sits
  right under the path row. The header title is
  *Mechano-Genomics Atlas*, or the short form *Atlas* on a short screen (`max-height: 500px`)
  and wherever the full name would not fit (`body.tightbrand`).
  The zoom buttons at the lower right (+ and − only on large screens: below
  700 px wide or 500 px high, pinch), the hover card at the lower left.
  Dot sizes (px): a paper `dotSize` = 3.5 + 1.15·√(papers citing it), a claim
  `claimSize` = 5.5 + 1.6·√(claims built on it), both × `discScale` (0.7–1, by
  the disc's radius against 320 px); a name sits clear of its dot,
  and a dot of 6 px or more also tries above and below (`placeLabels`).
  Names stay inside the disc (`inside`: all four corners within the rim),
  clear of the field names; only the selection, the cursor and the centre
  may go outside where nothing inside is free. Their background is the token
  `--label` (a little see-through). Where dots overlap, the larger lies on
  top, claims above papers, the selection above all (`stackDots`).
  The page never scrolls; panes scroll on
  their own. Light and dark are the colour tokens on `:root` and
  `:root[data-theme="dark"]`; `data-theme` on `<html>` follows
  `prefers-color-scheme` until the reader picks one with the switch in the
  header (`#themebtn`, `toggleTheme`), which then holds (`mga_theme`); the
  small script in `<head>` sets it before the first paint, `applyTheme()`
  keeps it in step. Never hard-code a colour outside the tokens, except the
  field colours, which come from the data.
- **Start and reset**: `D.start` (optional, a field id, `start:` in the
  private `fields.yaml`; additive, `schema` stays 1) is the field a *bare*
  address (`location.search === ""`) opens on, and `START` in the page is it
  when it names a field, else null (the whole atlas, as before). Any address
  with a query is explicit: without `f=` or `c=` it is the whole atlas, so old
  links keep their meaning. The path's **Atlas** (`fullAtlas()`) always goes to
  the global root, which shows every top-level field side by side. The logo and
  the title are one real anchor `#home` whose `href` is the page's own
  `location.pathname` (set at boot): a middle click, a modified click or "open
  in a new tab" is the browser's own; a plain left click calls `resetAll()`:
  selection, outside entry, help and search cleared; `START` with the papers
  view, the map, depth 1, the start order, no level, zoom 1; the stored
  `mga_mode`, `mga_list`, `mga_sort`, `mga_depth` and `mga_theme` removed, so the
  theme follows the system (`mga_seen_version` and `mga_help_topic` stay); one
  history step is added unless already at that state.
- **Storage** (`store`, prefix `mga_`): `mga_seen_version` (the "new" marker
  shows only after an upgrade), `mga_help_topic`, the settings `mga_mode`,
  `mga_list`, `mga_sort`, `mga_depth`, `mga_theme` (`light` or `dark`, only once the
  reader has chosen; see the address).
- **What a click on the map does** is read at `pointerdown` (`hitAt`): a
  paper or claim (`data-id`), a field's name on the rim (`data-flabel`), the
  band (`data-earlier`), a sector (`data-field`), outside the rim (`outside`),
  or nothing; what each does on one click or two is under Navigation. Never read it from the
  `pointerup` event: the map captures the pointer, so the browser aims
  `pointerup` at the map itself (the bug of 0.1.0; `tests/smoke.mjs` presses a
  dot that way).
- **A picture of the map** (`#picbtn`, the camera above the zoom buttons,
  `copyPicture`): copied to the clipboard as a PNG (`ClipboardItem` given the
  promise of `pictureBlob` inside the click, as Safari asks), saved as a file
  (`savePictureFile`) where the clipboard takes no images; the map's SVG with the page's styles and the current colour
  tokens written into it (`pictureSvg`), drawn on a canvas at 2–3× the
  screen's pixels, the title (`#vtitle`) drawn where it stands, and a foot
  line (`pictureCaption`: atlas and version, centre or field, selection;
  address and date on the right); saved as a PNG named by `pictureName`. The
  overlays (path, Links, zoom buttons, hover card) are left out.
- **Test hook** `window.__mga`: `version`, `data`, `layout(view, mode)`,
  `state()`, `frame()`, `select`, `focus`, `drill`, `up`, `fullAtlas`, `resetAll`,
  `setMode`, `setList`, `setLevel`, `setHover`, `setDepth`, `setSort`,
  `moveCursor`, `search`, `openHelp`, `closeHelp`, `helpTargets`,
  `stateQuery`, `readUrl`, `pictureSvg`, `pictureName`, `pictureCaption`,
  `labels()`.

## What the viewer is for (specification summary)

- Radial layout: the oldest paper nearest the centre; rings by year, with
  year markers every five years; sectors as a tree by research field.
- Zoom levels: author last name, then a year chip, then more detail.
- Two kinds of view (decision of 2026-12-01, replacing the first drill-down):
  a **field** or the whole atlas (every paper of it, nothing at the centre),
  and a **paper** (clicked: it at the centre with all later work that builds
  on it, directly or not, in every field; older only what it depends on). The
  change between views is a smooth animation, not a hard cut. Breadcrumbs,
  back / up / whole-atlas controls and the address record the view; going to
  a field keeps the paper selected (outside the field: in the band near the
  centre).
- A toggle switches the whole visualization between a papers view and a
  claims view. In claims view, claims are the nodes on the same radial
  time-by-field layout; clicking a claim centres it the same way, with the
  claims that build on it, and shows its modelled text in the side panel.
- Claim-level prerequisite links, and in the claim detail a concise
  comparison with related or prerequisite claims: what is new, what is
  shared, and what contradicts.

The working plan, with the reasons for the layout and data choices, is
`docs/PLAN.md`.

## Decisions (2026-12-01)

- **Corpus** (superseded 2026-12-02; see below). Shivashankar's papers from the first single-molecule paper of
  1997 on; that paper was then the oldest, nearest the centre. Papers by other groups entered only as
  prerequisites of checked claims or from a short hand-kept list.
- **Export source.** An `atlas/` folder in the private repository
  `dermal-rejuvenation` (field tree, paper → field, one claims file per
  paper, comparisons, citation pairs); `pixi run export-atlas` writes
  `data/atlas.js` and `data/atlas.json` here.
- **Claims.** Drafted by AI models from the full text with their section or
  figure, numbers checked against the text by script, exported as
  `full text`; Bernhard reviews a sample of every batch. The models are named
  in Help › Claims › *Who writes and checks the claims* and in the README
  (Claude Opus and Fable, Gemini Carbon and Neon, ChatGPT Astra and Sol, and
  Grok 4.8); keep both lists in step when another model drafts claims. Comparisons follow
  the same path and stay labelled "generated" until checked.
- **Fields and papers** (later the same day, replacing the drill-down of
  0.1.0 and 0.2.0): the atlas and a field have no centred paper; a click on a
  paper (claim) centres it with all later work that builds on it, directly or
  indirectly, in every field, as the default and only way (no switch: the
  path leads to the containing field); the band *earlier* holds only what the
  centre depends on directly; a selection carries over to field views,
  outside its field in the band near the centre. Lines leave the earlier
  work outward and enter the later work from the inside.
- **A centred paper shows every step** of the later work that builds on it,
  however far (confirmed after seeing that early papers then reach nearly the
  whole atlas: Roopa 2003 reaches 83 of 99). The link depth (**Links − 1 +**)
  sets only how many steps of lines are drawn, never which papers are shown.

Built with the defaults of `docs/PLAN.md` (section 7): the name
Mechano-Genomics Atlas; animation 0.9 s, ease-in-out; the papers / claims
switch in the header next to search; a claim sits in its paper's sector.

## Decisions (2026-12-02)

- **Corpus.** The claims of all papers are in the atlas; only the author's own
  unpublished thesis and its claims stay out until they are published. An
  author correction is not drawn. The atlas holds the group's papers and the
  earlier and related work they sit in. The oldest drawn paper is the centre
  of the whole atlas. Nothing is listed as outside the atlas: a cited work or
  a background item that is itself in the atlas is selected on the map; the
  panel-only tier is kept for any work still outside, and stays empty while
  there is none.

## Open decisions

- How contradictions are labelled and sourced (proposed: only where a paper
  states the disagreement, with its location, or marked "ours" beside both
  claim texts). Until then the claim panel shows the texts side by side and
  says that no comparison is written yet.
