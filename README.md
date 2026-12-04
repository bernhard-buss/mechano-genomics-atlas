# Mechano-Genomics Atlas

A radial map of the Shivashankar group's papers in mechano-genomics, of the
earlier and related work they sit in, and of the claims they make. The papers
sit on a disc by publication date, the oldest nearest the centre and later ones
further out, with a ring for every year; sectors follow the research fields and
branch into sub-fields. Click a paper for its details, its gap and aim, a figure
where it has one, its claims and lines to the papers it cites and that cite it;
click it again to centre it, with all later work that builds on it, in every
field. A switch shows the claims themselves on the map, with the chain of
earlier claims each builds on. Related background a paper does not cite is
listed in its details; if that work is in the atlas it can be selected on the
map. A work still outside the atlas, if any, opens in the panel only.

**Open it:** <https://bernhard-buss.github.io/mechano-genomics-atlas/>

Part of the work of Bernhard Buss in the group of Prof. G.V. Shivashankar
(ETH Zurich / Paul Scherrer Institute).

## Status

The atlas holds the group's papers in mechano-genomics and the earlier and
related work they sit in, each with its claims. An author correction is not
drawn, and the author's own unpublished thesis and its claims stay out until
they are published. The claims are drafted by AI models (Claude Opus and Fable,
Gemini Carbon and Neon, ChatGPT Astra and Sol, and Grok 4.8) from the full
texts, their numbers are checked by script against the papers, and they are
reviewed in samples. The page says how each claim was checked (Help › Claims).
Every paper has a short gap and aim (stated, or inferred and marked so). Almost
every paper shows a figure, where the licence allows it, or a link to
the publisher. Images are shown under CC BY, CC BY-SA, CC0, public domain and,
the atlas being non-commercial, CC BY-NC, CC BY-NC-SA and CC BY-NC-ND (those
unmodified), and CC BY-ND (unmodified), each with its credit and licence; all other figures are links. The tree of fields is a draft.

## How it is made

One HTML file (`index.html`: HTML, CSS and JavaScript, no build step, no
dependencies, nothing loaded from elsewhere) and the generated data in `data/`,
exported from a private source (see [data/README.md](data/README.md)). Tests run
with plain Node:

```bash
node tests/page.mjs && node tests/data.mjs && node tests/layout.mjs && node tests/groups.mjs && node tests/smoke.mjs
```

GitHub Actions runs them on every push and deploys the page to GitHub Pages
only if they pass.

## Privacy

The page carries published bibliographic data and claims checked against
published papers, and, where the licence allows it, a figure of the paper
(no lab data, no PDFs, no abstracts). It runs entirely in the browser;
nothing is uploaded and nothing is tracked. It asks search engines
not to index it (`<meta name="robots" content="noindex, nofollow">`); it is
still reachable by anyone who has the address.

## Licence

MIT, © 2026 ETH Zurich and Paul Scherrer Institute (PSI); see [LICENSE](LICENSE).

## Versions

See [CHANGELOG.md](CHANGELOG.md), also shown in the page behind the version
chip. Versions change only with changes you can see or use in the viewer.
