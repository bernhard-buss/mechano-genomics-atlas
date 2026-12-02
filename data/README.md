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
No abstracts, no notes, no lab data.

`node tests/data.mjs` checks the rules the viewer relies on.

Optional top-level `start` (a field id): the field the viewer opens on at a bare address; absent, the whole atlas (additive, `schema` stays 1).
