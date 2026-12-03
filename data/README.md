# data/

This directory is generated and must never be hand-edited.

`atlas.js` (sets `window.MGA`, so the page also opens from a local file) and
`atlas.json` (the same data, for the tests) are written by the export in the
private repository `dermal-rejuvenation`:

```bash
pixi run export-atlas        # python -m atlas export --dest ../mechano-genomics-atlas
```

Its source is that repository's `atlas/` folder: the field tree, the papers and
their fields, the claims of each paper, and the vocabulary of modelled claims.
Bibliographic data come from Crossref, and the month, PubMed and OpenAlex ids and
citations come from Crossref and OpenAlex. Change any of them there, never here. The export
refuses to write while its check reports an error, and writes the same bytes for
the same source.

What leaves the private repository: for each paper, its key, authors, title, venue,
year and month, DOI, PubMed and OpenAlex ids, and field; the citations between corpus
papers; claims checked against the full text or the abstract (text, location,
status, date, kind, modelled form, prerequisites); the fields and the vocabulary;
and `external`, the papers outside the atlas (authors, title, venue, year, DOI, a
line on why each is there, their checked claims), which are never map nodes, with the
`builds_on_external` and `background` links to them on papers and claims.
The claims of every paper are exported once they are checked against its full text; only the thesis's own claims and the thesis itself stay private. No abstracts, no notes, no lab data.

Optional per claim (additive, `schema` stays 1): `caveat`, a public comment where the paper itself is wrong or misleading: the claim keeps what the paper says, the caveat says what is wrong and what holds instead. The viewer shows it under the claim's source location. Optional top-level `same_as` (additive): `{old claim id: claim id}` for claims merged into another claim of the same paper; the old id is never reused and is no claim of `claims`, and an address that names it opens the claim it went into.

`node tests/data.mjs` checks the rules the viewer relies on.

Optional top-level `start` (a field id): the field the viewer opens on at a bare address; absent, the whole atlas (additive, `schema` stays 1).

`fields` holds only the fields that have a drawn paper, and their ancestors (a field without papers is left out until it has one), in tree order with `order` counting from 0. A field's `parent` is its place in the tree; its `id` is a path below the parent, except below a top-level field that keeps the ids its children had (`physics`, not `mechano-genomics/physics`), so a field is found by following `parent`, never by the spelling of its id. Ids are unique. Optional `vocab.chains` (additive): the model chains of other top-level fields, `{name: {label, levels: [{id, label}]}}`; a claim's `model` is exported only where it is on the default chain (`vocab.levels`), which is all the viewer draws.

Optional per paper (additive, `schema` stays 1), only for papers from 2020 on: `figures`, a list of
`{id, label, role (top | claim), claims (claim ids), licence, link, link_level (figure | paper), caption?, caption_source? (own | verbatim)}`.
A figure whose licence allows it here (CC BY, CC BY-SA, CC0, not third-party material) also has `img` and `thumb`
(files in `data/figures/`: the original as published and an 800 px WebP preview), `w`, `h` and `attribution`; any other
figure has no image (optional `third_party: true`), and the viewer links to it at the publisher. `data/figures/` holds
only the images that figures name.
