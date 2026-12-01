# Changelog

Newest version first. Each entry says what you can do or see differently.

## 0.2.0 — 2026-12-01

- **Field names on the map open their field.** Click a field's name on the rim of the disc and that field becomes the whole circle, centred on its oldest paper.
- **The band marked *earlier* is clickable.** A click on the band or its label keeps the field but centres it on its oldest paper, so the earlier papers move onto the rings.
- **On a phone, the chosen paper stays in view.** When the details sheet opens, the map slides up so that the paper you tapped is not hidden under it.
- **Fixed: clicking or tapping a paper or its name did nothing.** It now opens the paper's details again, and a double click (double tap) centres on it.
- **Fixed: clicking the map no longer draws a focus frame around it.** The frame now shows only when you reach the map with the keyboard. With a mouse, a paper's click target is a little smaller, so neighbouring papers are easier to tell apart.
- The prototype note at the top, once closed, stays closed in later versions too.

## 0.1.0 — 2026-12-01

The first version of the atlas.

- **The radial map.** The group's papers in mechano-genomics on a disc: the oldest at the centre, later ones further out by publication date (year and month), a ring for every year and a labelled one every five years. Sectors follow the research fields, with sub-fields branching off further out at the date of their first paper. Pan and zoom with the mouse, trackpad or touch; the round button always brings the whole disc back.
- **Names where they fit.** Zoomed out, the first author's name of the most connected papers; zoom in for more names, then a year beside each, the label of every ring and the names of the sub-fields.
- **The details of a paper.** Click a paper for its title, authors, journal, date, links to the DOI, PubMed and OpenAlex, its field, its claims, and lines to the papers of the atlas it cites and that cite it.
- **Re-centre.** *Centre here* (or a double-click) moves a paper to the centre and opens its sector as the whole circle, in a smooth movement; older papers of that sector sit in a band marked *earlier*. Breadcrumbs, back and up take you around; the address keeps the view, so a link opens the same view.
- **Claims.** For a pilot of papers along one line of work from the centre outward: short statements of what each paper found, each with the place in the paper it is read from, a badge for how it was checked, and a drawing of the claim on the chain from the cell's surroundings to its state. A claim shows the earlier claims it builds on, where the paper cites them, and the later claims that build on it; selecting it highlights its chain back toward the centre. Click a level in the drawing to highlight every claim at that level.
- **Papers or claims.** The switch in the header shows the claims themselves on the map, at their paper's date and field.
- **Search and list.** Find papers by author, title, journal or year and claims by their text; *List* shows the view as a sortable table.
- **Help everywhere.** Every control has an ⓘ that opens its entry in the help (also the key `?`), with a search, and this changelog behind the version chip.
- **On every screen.** Beside the map on a desktop, sliding over it on a tablet, a sheet from the bottom on a phone; light and dark as your system is set.
