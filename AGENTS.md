# Mechano-genomics Atlas — notes for coding agents

This file is the one place for these notes. `CLAUDE.md` only imports it (`@AGENTS.md`),
so that Claude Code reads the same text; add and change notes here, not there.

A public radial browser of papers and claims in mechanogenomics, part of the
work of Bernhard Buss in the group of Prof. G.V. Shivashankar (ETH Zurich /
Paul Scherrer Institute).

- The whole tool is `index.html` (HTML + CSS + JS, no build step, no
  dependencies, no CDN) plus the generated `data/`. GitHub Pages is deployed
  by the workflow `.github/workflows/ci.yml` (Pages source "GitHub Actions"):
  every push to `main` runs `tests/page.mjs` and `tests/data.mjs` and deploys
  only if both pass, about a minute later. Keep `main` working.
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
- **Public values only.** This repository may hold bibliographic data and
  hand-checked claims only. Lab data never go here, and PDFs never go here.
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
- Check after changes: `node tests/page.mjs && node tests/data.mjs`.

## What the viewer is for (specification summary)

- Radial layout: the oldest paper at the centre; rings by year, with year
  markers every five years; sectors as a tree by research field.
- Zoom levels: author last name, then a year chip, then more detail.
- Clicking a paper chip has two actions: open the side panel with details and
  claims, or re-center. Re-centering uses a smooth animation: the chosen
  paper moves to the centre, and the sector it belonged to — including child
  sectors and papers — expands outward to become the entire new circle,
  preserving the relative sector structure and ring layout, with papers
  redistributing onto the new rings by time. The animation is continuous, not
  a hard cut. Breadcrumbs, back / up / back-to-full-atlas controls, and the
  address record the current centre.
- A toggle switches the whole visualization between a papers view and a
  claims view. In claims view, claims are the nodes on the same radial
  time-by-field layout; clicking a claim opens its modelled text in the side
  panel, or re-centers on that claim with the same animation.
- Claim-level prerequisite links, and in the claim detail a concise
  comparison with related or prerequisite claims: what is new, what is
  shared, and what contradicts.

The working plan, with the reasons for the layout and data choices, is
`docs/PLAN.md`.

## Decisions (2026-12-01)

- **Corpus.** Shivashankar's papers from the first single-molecule paper of
  1997 on; that paper is the centre. Papers by other groups enter only as
  prerequisites of checked claims or from a short hand-kept list, and are
  drawn as hollow chips.
- **Export source.** An `atlas/` folder in the private repository
  `dermal-rejuvenation` (field tree, paper → field, one claims file per
  paper, comparisons, citation pairs); `pixi run export-atlas` writes
  `data/atlas.js` and `data/atlas.json` here.
- **Claims.** Drafted by Claude from the full text with their section or
  figure, numbers checked against the text by script, exported as
  `full text`; Bernhard reviews a sample of every batch. Comparisons follow
  the same path and stay labelled "generated" until checked.
- **Re-centring** is a drill-down into the sector. Older papers of that
  sector sit in a thin "earlier" band around the new centre and are listed in
  the panel.

## Open decisions

Each has a proposed default in `docs/PLAN.md` (section 7).

- The name (default: Mechano-genomics Atlas).
- The gesture for re-centring (default: a click opens details; a ⊙ control
  on the chip and in the panel header re-centres; double-click on desktop).
- Animation duration (default 0.9 s, ease-in-out; none under reduced motion).
- Where the papers / claims toggle sits (default: header, next to search).
- How a claim's sub-sector is assigned when the claim has its own topic
  (default: its paper's sector until a field needs more).
- How contradictions are labelled and sourced (proposed: only where a paper
  states the disagreement, with its location, or marked "ours" beside both
  claim texts).
