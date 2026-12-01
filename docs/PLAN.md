# Mechano-genomics Atlas — plan

Working plan for the viewer and its data path. Snapshot of 2026-12-01; the
counts below describe the private sources on that day and will go stale.
Decisions, once taken, move into `AGENTS.md` (rules) and out of section 7.

## 1. Where things stand

- **The repository exists and deploys.** `bernhard-buss/mechano-genomics-atlas`,
  `main` in sync with GitHub, Pages live (the placeholder page). `gh` is logged
  in on this Mac and SSH pushes work, so the open point "where the repo is
  created" is settled.
- **Skeleton only:** a placeholder `index.html`, `tests/page.mjs` (noindex in
  every HTML page, scripts compile, `data/papers.json` parses), CI that deploys
  only when the test passes, `AGENTS.md`, `CHANGELOG.md` (Unreleased).
- **`AGENTS.md` is already ahead of the first sketch:** it adds re-centring with
  a continuous animation, a papers/claims toggle, and claim comparisons
  (new / shared / contradicting). This plan follows `AGENTS.md` where the two
  differ.
- **Private side (`dermal-rejuvenation`):**
  - `docs/references.dois` has 109 keys in its two Shivashankar-group sections,
    published 2010–2026, with Crossref metadata in `docs/references.bib`.
  - `literature/shiva/` (private submodule) has 141 PDFs. By file name, 32 of
    them are from before 2010 and have no key yet: five condensed-matter
    physics papers of 1990–1992, then single-molecule and chromatin work from
    1997 on.
  - `scripts/abstracts.py`, `fulltext.py` and `check_claims.py` already give
    abstracts, full texts and a number check for every key.
  - `docs/claims.md` has 27 claims on group papers (G1–G27). They were written
    for the thesis (ageing skin, TGF-β), not as a per-paper summary. They can
    seed the atlas, but they are not its claims register.
- **The name.** In the full texts in `outputs/literature/` (mostly the group's
  papers), "mechano-genomic" occurs 39 times in 10 papers and "mechanogenomic"
  9 times in 5. "Mechanogenome" does not occur. Recommendation: keep
  **Mechano-genomics Atlas**, which matches the repository name and the page
  title.

## 2. Changes to the specification

What stays: radial time × field layout, the oldest paper at the centre,
deterministic layout, the side panel, relationships at two levels, generated
`data/`, noindex, the repository conventions. What changes, with the reason:

1. **Radius from the publication date, not the year alone.** A paper sits at
   `year + (month − 0.5)/12` (month from Crossref; mid-year when Crossref has
   none). Papers of one year then spread across the year's band instead of
   piling on one circle. Rings are drawn every year (faint), and labelled every
   5 years, or every year when zoomed in. Time stays linear: an empty stretch
   of years shows as empty.
2. **Sector angle follows the number of papers.** Each field gets an angle in
   proportion to the papers in its subtree, with a minimum width. Children
   split their parent's angle. A child sector's border starts at the ring of
   its first paper, so a project direction visibly branches off at the year it
   began; this is the "tree" of the sketch. The order of sectors is fixed in
   the field file, so the picture is stable.
3. **Labels only where they fit.** With about 140 papers, last names at full
   view overlap on any screen, and badly on a phone. Labels are placed greedily
   in priority order (centre, selection, prerequisite chain, then by date). A
   chip that gets no label shows as a dot, with its name on hover or focus. The
   year chip follows the same rule. Zooming in frees room, so more labels
   appear.
4. **SVG, not canvas.** A few hundred nodes are easy for SVG, and it gives
   crisp text at every zoom, focusable chips with labels for screen readers,
   colours from CSS, and simple hit testing on touch. The re-centre animation
   interpolates each node in polar coordinates (angle, radius), so nodes sweep
   along arcs as the sector opens instead of crossing the map in straight lines.
5. **Paper-to-paper edges come from citations.** "A cites B" inside the corpus
   is a checkable fact, taken from OpenAlex reference lists (CC0) and stored as
   a generated file in the private repository. The map draws edges only for
   the selection (its references and the papers citing it); drawing them all
   would turn the map into a hairball.
6. **Claim status says how the claim was checked.** The parameter vocabulary
   (sourced / analogue / placeholder) does not fit claims: a claim is not an
   analogue. Proposed: `full text` (with section or figure), `abstract`,
   `unchecked` (never exported), and `placeholder` (demo data only, always
   labelled). This matches `docs/claims.md`. Any comparison that involves a
   claim checked against the abstract only is marked as such.
7. **No abstracts in the public data.** Most publisher abstracts are
   copyrighted. The panel links to the DOI and to PubMed instead, and the
   claims are our own wording. Later, a link to a free full text where OpenAlex
   knows one.
8. **Claim ids are `<paper key>.<n>`** (for example `roy2020rejuvenation.3`):
   readable in links, and stable. Like keys, an id is never renumbered; a
   withdrawn claim leaves a gap.
9. **The export enforces the rules.** It refuses any of the following: a
   prerequisite in a later paper, a cycle, an unknown id or field, a claim
   without a location, a claim whose numbers are not in the source text (the
   check of `check_claims.py`), or an `unchecked` claim.
10. **Papers outside the group come in through claims.** A paper by another
    group is included when a checked claim names it as a prerequisite, or when
    it is on a short hand-kept list of foundational papers. It is drawn as a
    hollow chip.
11. **The data loads through a script tag.** `data/atlas.js` sets `window.MGA`,
    as the dermal viewer does with `parameters.js`, so the page also opens from
    `file://`. `data/atlas.json` holds the same data for the tests.
    `data/papers.json` from the skeleton goes away.
12. **Search and a list view.** Find a paper by author, title word, year or
    claim text. The list (sortable by date or field) is also the accessible way
    in for people who cannot use the map, and it is easier than hitting small
    chips on a phone.

## 3. Carried over from the earlier viewers

From `dermal-rejuvenation-viewer` (D) and `ribosome-sumo-viewer` (R):

| Feature | Here |
|---|---|
| `HELP` as topics → entries; ⓘ links `a.hl[data-help]`; `#help/topic/entry` deep links; `?` opens and Esc closes; search in help; full-screen list/detail help on small screens (D) | Same code. Topics: Start, Map, Papers, Claims, Checking and status, Fields, References, Changelog, About. |
| "A feature is done when it has its help entry, its ⓘ, and its changelog line" (D) | Same rule, in `AGENTS.md`. |
| Numbers in help from data (`data-n`, `fillHelpNumbers`) (D, R) | Paper and claim counts, year span, fields. |
| `cite(key)`, `renderNote` with `{cite:…}` and `{help:…}`, red "missing source" marker (D) | Same, for every claim and for the help text. |
| `VERSION`, version chip → Help › Changelog, "new" marker, `CHANGELOG.md` rendered in the page (D, R) | Same. The "new" marker shows only after an upgrade, not on a first visit (as R does). |
| Address holds the state: `stateQuery` / `syncUrl` / `readUrlState`, which keep `#help…` (D, R) | `c` (centre), `v` (papers / claims), `s` (selection). The help entry `start/share` lists them. |
| Copy link with a fallback; `flash(btn, …)` feedback instead of toasts (D) | Same. |
| Page that never scrolls; panes that scroll on their own; three sizes (desktop ≥ 1100 × 620, tablet, phone portrait ≤ 700 with a bottom bar and safe-area insets) (D) | Same breakpoints. The panel is a bottom sheet on phones (section 4). |
| Closable prototype banner, remembered (D) | Until the claims are checked. |
| `localStorage` through a try/catch `store` with a per-viewer prefix (D, R) | Prefix `mga_`. |
| Status badges as pills (solid, dashed, amber) (D) | For the claim status. |
| Icons and theme colour (D) | `icons/` with svg, 32 and 180 px. |
| `tests/page.mjs`: noindex, compile, every `data-help` target exists, every `cite` resolves, changelog entry for `VERSION` (D) | Extended with data checks (section 6). |
| `tests/smoke.mjs`: the whole page script under a stub DOM, no browser (D) | Same approach. |
| Test hook `window.__drv` (D) | `window.__mga`. |
| `prefers-reduced-motion` (R only) | Needed here for the re-centre animation: without motion, the view changes at once. |
| `.claude/static_server.js` for local preview (D: port 8766, P: 8765) | Port 8767, with a `launch.json`; both git-ignored. |

**New here** (none of the three viewers has these): dark mode that follows the
system setting (colour tokens on `:root` from the start), visible focus rings
(`:focus-visible`), keyboard paths through the map (`/` search, arrows along a
chain, Enter to open, Backspace to go back), `aria-live` for "centred on …",
and pinch zoom.

## 4. The viewer

- **Map.** Rings, year labels, sectors with their labels, paper chips coloured
  by main field, a reset-view control that is always visible, and pan and zoom
  by mouse, trackpad and touch (pointer events, two-finger pinch).
- **Panel.** Desktop: a right column (380–560 px, as D). Tablet: a drawer over
  the map. Phone: a bottom sheet with three heights (peek, half, full), so the
  highlighted chain stays visible while you read a claim. The panel shows the
  title, authors, year, journal, DOI and PubMed links, field, the claims with
  status badges and locations, prerequisites, and "built on by" (later claims
  that name this one).
- **Re-centre** (see question 4). By default a click opens the panel. The
  panel header and the focused chip have a ⊙ re-centre control; on desktop a
  double-click does the same. Breadcrumbs (Atlas › field › paper), back, up and
  full atlas; the address follows. Animation 0.9 s, ease-in-out, none under
  reduced motion.
- **Claims view.** The same layout with claims as nodes, at their paper's date
  and sector. A claim's own sub-sector stays open (section 7). Selecting a claim
  highlights its prerequisite chain back towards the centre, and root claims
  are marked.
- **Comparisons.** In the claim panel, next to the texts they compare. Each is
  labelled as hand-written or generated, and as checked or not.

## 5. The data path (export from the private repository)

Proposed (question 2): a self-contained `atlas/` folder in `dermal-rejuvenation`
that reuses the bibliography, the literature submodule and the checking
scripts. It can move to a repository of its own later without changes.

```
dermal-rejuvenation/
  atlas/
    fields.yaml          the sector tree: id, label, colour, order, note
    papers.yaml          key → field; role (group | external); the centre paper
    claims/<key>.yaml    the claims of one paper (one file per paper: easy to review)
    vocab.yaml           the modelled claim: levels of the chain, effects, kinds
    comparisons.yaml     (later) claim pairs: new / shared / contradicts, by (hand | generated), checked
    metadata.json        generated: month, PMID, OpenAlex id, citations inside the corpus
  src/atlas/             python -m atlas check | fetch | missing | export
```

A claim file:

The format, the rules and the modelled claim are in `atlas/README.md` of the
private repository. In short:

```yaml
paper: roy2020rejuvenation
claims:
  - n: 3
    text: >-
      (our wording)
    where: Results, Fig. 6G–H
    status: full text        # full text | abstract | unchecked | placeholder
    checked: 2026-12-03
    kind: finding            # finding | method | model | interpretation | review
    model:                   # the claim on the mechano-genomic chain (vocab.yaml)
      from: {level: environment, what: …}
      to: {level: cell-state, what: …}
      effect: induces
    pre:                     # earlier claims it builds on, where the paper cites them
      - {id: roy2018confined.1, where: Introduction, ¶2}
```

- `pixi run export-atlas` writes `../mechano-genomics-atlas/data/atlas.js`
  and `atlas.json`. The output is deterministic (no timestamps), so a
  re-export without changes is a no-op. Bibliographic fields come from
  `references.bib`. The month (Crossref), the PubMed and OpenAlex ids and the
  citations inside the corpus (OpenAlex) are kept in a generated, committed
  `atlas/metadata.json` (`python -m atlas fetch`). They do not go into the
  bibliography, where a month would change how the thesis prints its
  references.
- As built in M1 (2026-12-01): the corpus is the set sorted into
  `literature/mechano-genomics/`; `python -m atlas check --pdfs` keeps
  `papers.yaml` and that folder in step. `atlas/vocab.yaml` holds the words of
  the modelled claim (levels of the chain, effects, kinds).
- Only listed fields leave the private repository: bibliography, field
  assignments, checked claims, comparisons, citation pairs. No abstracts, no
  notes, no paths, no lab data.
- The completeness of the corpus is checked against Shivashankar's works in
  OpenAlex (by his OpenAlex author id). Missing papers are listed, not added
  silently.

`data/atlas.js` (sketch):

```js
window.MGA = {
  schema: 1,
  fields:  [{ id: "nucleus", label: "…", parent: null, colour: "#2A6F75", order: 1 }],
  papers:  [{ key, first, authors, year, month, title, journal, doi, pmid, field, role }],
  cites:   [["citingKey", "citedKey"]],
  claims:  [{ id, paper, text, where, status, checked, kind, topic, pre }],
  comparisons: [{ a, b, new, shared, contradicts, by, checked }],
  sources: { key: "formatted reference" }   // for cite() in help
};
```

## 6. Tests

- `tests/page.mjs` (exists): add a script tag for `data/atlas.js`, every
  `data-help` target in `HELP`, every `cite` resolved, and a changelog entry for
  `VERSION`.
- `tests/data.mjs`: the schema; every claim's paper exists; prerequisites in an
  earlier or same-year paper, no cycles; every field exists; no `unchecked`;
  placeholder data only behind its flag.
- `tests/smoke.mjs`: the page under a stub DOM, as in D (load, first render,
  open a panel, re-centre, switch view, help).
- `tests/layout.mjs`: the layout is a pure function. Same data, same
  coordinates (checked by running it twice; no golden file, since every
  re-export moves papers legitimately). Every paper lies inside its sector and
  its year band, and no two chips share a position.
- Private side: `pytest` for the export (rules of section 2.9, determinism, no
  field outside the allow list).

## 7. Decisions

**Defaults, unless you say otherwise:** the name stays Mechano-genomics Atlas;
the chip label is the first author's last name; sections 2 to 6 as written;
animation 0.9 s; the re-centre control on the chip and in the panel, plus
double-click on desktop; the papers / claims toggle in the header next to search
(a segmented control; in the bottom bar on phones); the sub-sector of a claim is
its paper's for now (`topic` stays empty until a field asks for more).

**Decided on 2026-12-01** (also in `AGENTS.md`):

1. **Corpus and centre.** Shivashankar's papers from the first single-molecule
   paper of 1997 on (`literature/shiva/Shivashankar1997_ApplPhysLett_…`, by
   file name; its DOI is checked when its key is added). That paper is the
   centre. The 1990–1992 physics papers stay out. Papers by other groups come
   in only as prerequisites of checked claims, or from a short hand-kept list
   of foundational papers, and are drawn as hollow chips.
2. **Export source.** An `atlas/` folder in `dermal-rejuvenation`, with
   `pixi run export-atlas` (section 5).
3. **Claims.** Claude drafts each claim from the full text, with its section or
   figure. The script checks its numbers against the text, and the claim is
   exported with status `full text`. Bernhard reviews a sample of every batch.
   Comparisons go the same way and stay labelled "generated" until checked.
4. **Re-centring.** A drill-down into the sector: the chosen paper's sector
   becomes the whole circle with the paper at the centre. Older papers of that
   sector sit in a thin "earlier" band around the centre (tappable), and the
   panel lists them too.

**Still open:**

5. How contradictions are labelled and sourced. Proposed: only where a paper
   states the disagreement itself (with its location), or marked "ours" with
   the two claim texts side by side.

## 8. Milestones

| | What | Where | Version |
|---|---|---|---|
| M1 | Keys for the missing group papers; `atlas/` with `fields.yaml` and `papers.yaml` (drafts for you to edit), `vocab.yaml` and the claim format; `python -m atlas check / fetch / missing / export`; a pilot of claims along one citation chain from the centre; tests on both sides | private | none (data) |
| M2 | Map, sectors, rings, labels, pan/zoom/pinch, reset, paper panel, search and list, address, help with ⓘ, version chip, changelog, three layouts, dark mode, icons, smoke and layout tests | viewer | 0.1.0 |
| M3 | Pilot claims with prerequisites, chain highlight and root claims (built along the chain from the 1997 centre to Roy 2024) | both | 0.1.0 |
| M4 | Re-centring with the animation, breadcrumbs, back / up / full atlas | viewer | 0.1.0 |
| M5 | Claims view, and the level of the modelled claim as a highlight | viewer | 0.1.0 |
| M6 | Citation edges for the selection (0.1.0); comparisons and contradictions (open: section 7) | both | 0.1.0 / later |

M1 to M5 and the citation edges of M6 shipped together as 0.1.0 on
2026-12-01, the first version online. Next: claims for the papers the pilot's
claims already cite (listed in the private notes of the claim files), review of
the tree of fields, then comparisons.
| later | Time slider (the atlas growing year by year), highlight one author, open-access links, the remaining claims | both | |
