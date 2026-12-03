# Prompt history

The prompts that built and edited the Mechano-Genomics Atlas (this viewer and its `atlas/` source in the private
repository `dermal-rejuvenation`), in the order they were given, quoted as typed.
Under each, in italics, what came of it. Prompts 1–58 were given to Claude Code on 2026-12-01; from 59 on they
come from the Neo ETHZ chat (a few, marked as such, were relayed from a voice call and are not verbatim).
Prompts that only committed, pushed or asked a question without changing
the software are left out (*Commit*, *Push*, *Not yet* and the like); a few quick follow-ups stand without a note,
as they belong to the prompt before. Screenshots that came with a prompt are not included.

## Plan and data source

The plan for the viewer and the `atlas/` source in the private repository (milestone M1: fields, papers, metadata, claims, export).

**1.**

> we started a new repository to create a new "viewer" tool, similar to our previously created viewers. have a look at the plan sketched below, assess and improve where necessary or indicated. I give this task to you, because you know how we setup and designed our viewers, and especially I want to include all nice features we have built in previous tools (e.g. changelog, help system, links to help, layout or UX/UI focus on mobile friendly but also good/efficient for desktop size, etc.). we also need to find a way how to "connect" or export the papers claims etc which currently live in our dermal-rejuvenation private repo. have a look at what we already have, then plan next steps and improvements, and ask me for clarifications.

<details><summary>The plan pasted with it</summary>

Specification: Mechanogenome Atlas viewer (name pending: Mechanogenome Atlas or Mechanogenomics Atlas)
Status: specification only. Nothing is implemented and no repo exists.
1. Purpose
A public, read-only browser for Shivashankar-group papers and the papers they build on. Paper-level relationships are shown spatially. Claim-level relationships sit beneath each paper.
2. Radial layout

* The centre holds the oldest foundational paper, Shiva's first.
* Concentric rings move outward by time. Each paper sits as a node on the ring of its year.
* Ring markers are labelled with the year, every 5 years by default (finer on zoom).
* Sectors divide the circle by research field and project direction.
* Sectors form a hierarchy: a few main fields near the centre, splitting into sub-fields toward the outer rings, like a tree.
* A paper belongs to one sector (its primary field). Cross-field links are drawn as paper-level edges.

3. Zoom levels

* Zoomed out: each node shows only the main author's last name.
* Zoomed in: the label adds the year as a chip, only when there is room and without overlap.
* Further in: more rings and finer sectors appear, and so does more detail.
* Pan and zoom by mouse, trackpad and touch. A reset-view control is always visible.
* Layout is computed deterministically from the data, so the same data gives the same picture.

4. Paper panel

* Clicking a chip opens a side panel: title, authors, year, journal, DOI link, field and sector.
* The panel lists the paper's extracted claims: one paragraph or bullet per claim, denser than an abstract.
* Each claim can be an interactive modelled claim, for example linked to a parameter, a figure or a model element. The exact interaction is open and to be decided.
* Every claim carries its source: section or figure, plus the extraction status.

5. Claim-level knowledge graph

* A claim can name prerequisite claims from earlier papers, the group's or others'.
* Relationships therefore exist at two levels: paper to paper, and claim to claim.
* Selecting a claim highlights its prerequisite chain on the radial map, back toward the centre.
* Rule: a prerequisite points to an earlier or same-year paper. A claim with no sourced prerequisite is marked as a root claim.
* Open point: prior research shows paper graphs are common, but claim-level prerequisite modelling is not. The first version could hold hand-checked claims only, with no automatic extraction.

6. Data model (generated into `data/`, never hand-edited)

* `papers`: key, first author, all authors, year, title, journal, DOI, field path (sector), abstract if public.
* `claims`: id, paper key, text, source location, status (sourced, analogue, placeholder), prerequisite claim ids.
* `fields`: the sector tree, with a label and colour.
* Every value must come from a checked source, as in the other projects.

7. Noindex and publishing

* Public repo, deployed with GitHub Pages (source "GitHub Actions"), `main` only.
* Every HTML page carries `<meta name="robots" content="noindex, nofollow">` from the very first commit, because GitHub Pages ignores `robots.txt` on project sites.
* A CI test (`tests/page.mjs`) fails if any `.html` file lacks the tag. CI runs on each push and deploys only if the tests pass.
* No blocking `robots.txt`, since crawlers would never see the `noindex`. This keeps the page hidden from search but not private.

8. Project setup (pattern of `dermal-rejuvenation-viewer`)

* Single `index.html` (HTML, CSS, JS) with no build step, no dependencies and no CDN, plus generated `data/`.
* `tests/` holds `page.mjs` (script compiles, noindex tag, data present) and a data schema test.
* `.github/workflows/ci.yml`, `.nojekyll`, `README.md`, `CHANGELOG.md`, `LICENSE`, `.gitignore`.
* `AGENTS.md` is the single notes file, with `CLAUDE.md` containing only `@AGENTS.md`. It records the noindex rule and the "public values only" rule.
* Conventions: semantic commits, work on `main`, no PRs, show a diff and wait for approval before committing, and push only on an explicit "push".

9. Open decisions

* Name spelling.
* How a modelled claim interacts.
* Whether claims are hand-curated first or extracted with a model.
* How the data export is generated from the private literature repo.
* Where the repo is created, since my computer has no GitHub login.

</details>

*The plan reviewed and rewritten as `docs/PLAN.md`, with questions on the open decisions.*

**2.** Answers to the four questions on the open decisions:

> **Corpus:** From 1997 (Recommended)
>
> **Export source:** atlas/ in dermal-rejuvenation (Recommended)
>
> **Claims:** Claude drafts, you spot-check (Recommended)
>
> **Re-centring:** Drill-down + inner band (Recommended)

*Recorded as the decisions of 2026-12-01 in `AGENTS.md` and `docs/PLAN.md`.*

**3.**

> Start M1

*Milestone M1 built in the private repository: the field tree, the papers, metadata from Crossref and OpenAlex, the check and the export.*

**4.**

> but also, how about defining/extracting claims and modelling them from the mechano-genomics papers?

*The claim format (a modelled claim on the chain from molecule to tissue) and the pilot claims, drafted from the full texts with their numbers checked by script.*

**5.**

> reconcile: I worked in parallel

*Merged with work done in parallel in the private repository.*

## 0.1.0 — the first version online

**6.**

> I want you to build the plan, get the atlas online as we specced it

*The viewer built and published: radial map, zoom levels, details panel, claims view, search and list, help, changelog, tests and CI with deploy to GitHub Pages.*

## 0.2.0

**7.**

> why does clicking on a a point / label not do anything?

*Fixed: clicks on dots and names did nothing (the hit is now read when the pointer goes down).*

**8.**

> make fields (sector names) clickable too. and the "earlier" label is currently also not clickable, bug?

*Field names on the rim and the band marked *earlier* became clickable.*

## 0.3.0 — fields and centred papers

**9.**

> make the dashed lines start outward, while the line references go inward (as they are already), indicating the dependency direction. correct the AI model in help by listing them all (Claude Opus/Fable, Gemini Carbon/Neon, ChatGPT Astra/Sol, Grok 4.8). make the prototype notification dynamic based on actual counts, omit the "drafted by an AI model and"

*Line direction, the full list of AI models in the help, the prototype note counted from the data.*

**10.**

> no, the reference lines go inwards when its a dependency, outwards when it is a cause for. the dashed / solid is derived from current selection

**11.**

> but not at arrival

**12.**

> Mazmdar is referenced by Fabrikant, at arrival it should come from inside

*Lines leave the earlier work outward and enter the later work from the inside, at both ends.*

**13.**

> * remove tooltip on field link hover.
> * currently, when double clicking Mazumder 2010a (centering), it will only show its field and subfields. but we should still show all later papers referencing it and their tree too. a center does not mean show only that field. lets see what it looks like if we show all references to other fields too, maybe this can be a switch as well.
> * also the bottom drawer make the atlas circle view nearly useless in portrait mode... it should stay either compact or expanded. and the full screen mode is currently not revertible, closable...
> * the earlier zone should only contain depends on references from the centered paper/claim

*No field tooltips; a centred paper shows later work in every field; the phone sheet compact or expanded; the band *earlier* holds only what the centre depends on.*

**14.**

> no I really mean keep references of references; like when a paper/claim is centered, it shall show all future papers/claims that build on it (directly or indirectly); and that should be the default

**15.**

> so when opening the atlas, don't have a centered paper, because it would mean only the later citing papers would show. when clicking on a field, don't center the oldest paper, but put it near there. but if it is clicked, center that paper, and expand to show all later citing papers and fields. that's how we distinguish it; are we focusing a field (or all atlas), or a paper (and all its depending papers). same for claims. the switch might then no longer be necessary, because one can switch in breadcrumb to the containing field.

*Two kinds of view: a field (or the whole atlas) with nothing at the centre, and a centred paper or claim with all later work that builds on it.*

**16.**

> if a paper is selected, and a field / atlas is clicked, the paper/claim remains selected, and is either in the "oldest inner circle", or in the earlier, if not in that field.

*The selection stays when a field opens; outside its field it sits in the band near the centre.*

**17.**

> the outside claims should go in the center (earlier, or outside field), just like papers, right?

**18.**

> clicking on background should unselect the selected paper, and also when clicking it again. only double click centers it

**19.**

> actually, a second click opens the details open fully, thats ok. only background click unselects, and put an (x) to remove paper selection in breadcrumb

*One click selects, the background unselects, a double click centres; an × in the path unselects.*

**20.**

> max length of "fanning out" should be less than half radial distance between source and target. maybe max 1/3, so the line does not go "back", unless the target is truly "back" from a radial/circle perspective... can this be achieved?
>
> *(with a screenshot)*

*A line bends out at most a third of the radial distance between its ends.*

**21.**

> I think clicking in the sector should not focus the field because it can happen by accident.
> two more things I d like to try out to see UX.
> indirect links, faded (1 level). and show links on hover (hide those of current selection)

*Link depth (further steps fainter) and lines on hover tried out.*

**22.**

> hover should highlight the paper title, some info panel in a corner of the view

*A card in the corner of the map for the hovered paper.*

**23.**

> and the dot should get a similar highlight circle, but not same as selected

*A highlight ring for the hovered dot, unlike the selected one.*

**24.**

> actually, lets bring back sector click, but also outer circle background to go one level up. and instead deselect when clicking on selected paper again.

**25.**

> actually, lets use double click on background sector to zoom on that, and outside double click to get back. one click is still deselection. and on field names one click is enough too.

*Double click in a sector opens the field, outside the disc goes up; one click on a field's name opens it.*

**26.**

> let's make the link depth a setting/spinner, default 1 (no indirect links), and each level gets fainter (as now).

*The **Links − 1 +** control, default 1, each further step fainter.*

**27.**

> when a paper is in the center, why do we still see all papers? we should only see its descendents (and ancestors in earlier, or outside field)

**28.**

> Keep all steps

*Answer to the question whether a centred paper shows every step or only the direct ones: every step; the link depth sets only how many steps of lines are drawn.*

**29.**

> ok but then when increasing the link levels they should become visible!

*After asking why nearly the whole atlas shows with Shivashankar 1997 centred: **Links** now reaches as far as the longest chain of the atlas, computed from the data, and further steps stay visible.*

**30.**

> I mean the links

**31.**

> add a switch but make it an override (just two settings, remember)

*A light/dark switch in the header, an override of the system's setting, kept in the browser.*

**32.**

> ok, with all the changes done, do you think we are consistent, do they make sense, from UX perspective?

*A review of the interaction rules, listing five slips and two choices.*

**33.**

> ok I agree with all your fix proposals. and I noticed we can't see the right hand view buttons in a narrow landscape view (the panel covers or takes space)

*The slips fixed (double clicks keep the selection, wording, README), no × beside the centred paper, an icon for **Links**; the controls on the map move aside when the details drawer opens.*

**34.**

> put the links on second row, right hand, below menu button

*The **Links** control in its own row under the menu button.*

**35.**

> rename and align case everywhere: "Mechano-Genomics Atlas" (except file system)

*The name spelled Mechano-Genomics Atlas in both repositories.*

**36.**

> Phones sideways first

*A phone on its side gets the side drawer and a header in one line.*

**37.**

> default links 1

**38.**

> encode settings in query params

**39.**

> yes, store the value

**40.**

> store all settings locally, only override if in query param

**41.**

> include all the settings in link

*Settings (papers/claims, map/list, link depth, light/dark) kept in the browser, carried in every link, the address overriding them.*

## 0.3.1

**42.**

> there is no menu button? then why move to second row if there is enough space, keep first row
>
> *(with a screenshot)*

*The **Links** control back at the right end of the path row where there is no menu button.*

**43.**

> changes like these are patch version

*Fixes after a committed version get a new patch version.*

**44.**

> I still would like to see a minimal "fan out" in these cases (but shorter than original)
>
> *(with a screenshot)*

*Lines between papers of nearly the same date fan out a little again.*

**45.**

> a slight glitch: in the single-molecule to tissue chain, the arrow label sits right on the arrow, so just add a minimal gap of a pixel

*The word on a claim's chain arrow keeps a gap above it.*

**46.**

> in the lists of references or claims, I think we should order desc by date

**47.**

> wait, in the cited by list, it should probably by asc

*Lists in the details run outward in time: what a paper builds on newest first, what builds on it oldest first.*

**48.**

> remove the prototype notice, and pilot mention. this is now the near complete compendium of shiva mechano genomics!

*No prototype note, no talk of a pilot.*

## 0.4.0

**49.**

> not all fields have short names and are hidden unless zoomed in. create meaningful names to fix

*A short name for every field (in the private source), used on the rim and in the path; sub-field names shown wherever they fit.*

**50.**

> find a place (top center?) to draw the current field title in nice font (root: Mechano-Genomics)

**51.**

> (the full title)

*The full name of what the disc shows above it, in a serif face: *Mechano-Genomics* for the whole atlas.*

## 0.4.1

**52.**

> deselecting a paper should clear the highlights of it and references

*Unselecting clears the lines and every highlight, the names' too.*

**53.**

> in the list view, the sort by default for Date should be desc. maybe add ASC|DESC switch using icons

*The list starts newest first; an arrow turns the order round; the order is a setting.*

## 0.5.0

**54.**

> add a screenshot button to the view (icon)

*A camera button that makes a picture of the map.*

**55.**

> on small viewports hide the +- zoom buttons. take picture goes into clipboard. size dots and claims relative to number of incoming references, and make label visibility more likely accordingly.

*No + and − on small screens; the picture copied to the clipboard; dots and claims sized by the references they receive, names of larger dots favoured.*

**56.**

> avoid labels reaching out of the circle and overlapping field titles (but if important, don't just hide label, try opposite side placement). labels shall use slightly more transparency. when dots/claims are overlapping, show bigger one above

*Names stay inside the disc, trying the other side of their dot; a little more see-through; larger dots on top.*

## Documentation

**57.**

> record all prompts in prompt-history.md (use all of this chat history, if they built / edited the software)

*This file.*

**58.**

> ok we should find a way to model references outside of mechano-genomics in the atlas, be it just by showing it in the panel as reference and claim builds on, and navigatable and just showing it in panel. can you add that?
> and regarding the comparable background information, we could add a section in the panel where we reference them even though they are not referenced by the paper or claims themselves, navigatable as well, without appearing in the atlas. would that work for you?

*Works outside the atlas open in the panel only: what a paper or claim builds on there, and a separate background section; neither is on the map or counted.*

## 0.8.0

**59.** *(relayed through the assistant, not verbatim)*

> Click behaviour: a second click on the selected paper or claim centres it, smooth; no double clicks at all; clicking inside the circle unselects, clicking outside keeps the selection and goes back; a field opens only through its label. Prepare the viewer as a general atlas: global root with several top-level fields as siblings, starting focused on Mechano-Genomics; the Atlas crumb goes to the global root.

*A click on the selected one centres it; double clicks are gone; outside the disc goes back, inside unselects; fields open by their name; the atlas can open on one top-level field (`start`).*

**60.** *(relayed through the assistant, not verbatim)*

> Make the logo and the title "Mechano-Genomics Atlas" clickable and a full reset: clear the selection and any outside entry, root focus on Mechano-Genomics, view, mode and depth back to their defaults as if freshly opened, theme back to the system's; also "and links to 1, etc.".

*The logo and the title are a link to the start; a plain click resets everything including the kept settings (read as: the link leads to the default address state); a middle click opens it in a new tab.*

## 0.9.0

**61.** *(given between 59 and 60)*

> in parallel, I want you to align the pre existing claims we extracted for the thesis and dermal-rejuvenation, so we can have one corpus and atlas data that can be used in both applications. identify the steps necessary so we don't break its current usages, maybe keep the keys, and plan the migration. we then also need to analyse the dependencies between papers and claims for all of them.

*The thesis register and the atlas share one corpus: the YAML under `atlas/` is the source, and the old ids still resolve.*

**62.**

> commit I approve all migration decisions. then: 1. domain level: B 2. membership by topic 3. yes separate field 4. skin: use what makes sense, do research 5. yes, for now exclude. 6. order ok, download we will handle separately (you will try first yourself)

*Existing field ids kept; papers join a field by topic; DNA damage is its own field; skin sub-fields taken from the literature; eight papers left out for the time being, the FDA insert among them.*

**63.**

> slightly improve the arrow geometry, by having 1 px distance to target, and also start from and aim to center of circles (but start/end 1px outside)

*In a modelled claim's chain, the arrows start and end 1 px outside the circles, aimed at their centres.*

**64.**

> what? two fields of the same name? dna-damage. DNA damage is separate, with 5 papers.

*DNA damage stays a field of its own, with its five papers.*

**65.**

> ok resolve the circular claim as suggested. 27 legacy overlapping claims: reconcile! keep dermal references from software and slides working, while ensuring we have all claims properly modelled. what's the issue with own-claims citing several papers? how to resolve 4: five rows added? and regarding 2: four rows have no paper: find out where they come from

*Overlapping legacy claims reconciled, without breaking the dermal, slide or thesis references.*

**66.**

> why can a claim not reference multiple claims in multiple papers? that's what a derived / concluding claim is all about! how else should we model that??

*A claim can name several earlier claims, in more than one paper.*

**67.**

> links to 1 = link depth to default of 1 undo the commits and leave them in working tree so the agent working on it can finish yes apply the new laims what S4, sponsor, trade-press row, what is that all about?? why do we have the G18... aliases? what purpose do they serve? are they their own claims from their own paper? just happen to be parallel and comparable with another papers claim? we should extract each papers claims independent if they are already in another, but then we can link if they are comparable, not as dependency though. or what is the case here? read the framework papers

*Each paper's claims are extracted on their own, even when another paper already says something comparable; those are linked as comparable, not as a prerequisite. New claims applied; link depth back to 1.*

**68.**

> ok yes I would like you to clean up the redundancies of G18 etc. but if they are referenced from our work, you need to update and ensure nothing breaks (dermal, slides, thesis, docs, atlas). only if you have a case try to download and import yourself, hand me what you cant in browser tabs yes get H4 done properly

*The G18-style aliases cleaned up, and every reference to them in the dermal model, the slides, the thesis and the atlas updated.*

**69.**

> always check OCR by eye: look at them. fix legacy review

*Legacy review fixed; digits and wording in scanned papers checked against the page images.*

**70.**

> lets drop the FDA part

*The FDA LAVIV insert left out of the atlas.*

**71.**

> it is ok to resolve to our own work in progress thesis claims; they should be modelled along the other claims but kept out of atlas until published

*Own thesis claims are modelled with the rest, but kept out of the atlas until they are published.*

**72.**

> why are they kept out of the export by design? we said we want to now add all to the atlas, except our own thesis claims and the thesis itself

*Every paper of the bibliography is drawn, except the thesis and its own claims.*

**73.**

> what about the 9 external papers? how can they sit outside now that atlas was meant to show all, in sibling fields of mechano-genomics

*The nine papers that had sat only in the panel are now on the map, in sibling fields of Mechano-Genomics; nothing is outside the atlas any more.*

**74.**

> found an important claim: Raghunath 1998 · 1 can you check if there are more claims to extract from that paper, and if any other paper references it or its claims

*Further claims extracted from Raghunath 1998, and the papers that build on them linked.*

**75.**

> also re-verify all claims that say abstract in full text

*Claims that had been read only in the abstract were re-read in the full text.*

**76.**

> parse these papers, identify them, and check which ones we have already, and which ones we need to find and download; do what you can, or open tabs for me. once we have all pdfs, wire them in, model them, extract the claims, and assign fields. finally, add to atlas.

*Further papers identified, claimed, placed in fields and drawn.*

**77.**

> merge as you suggest ok fix, or flag as unresolved for later separate claims that mix finding and interpretation where applicable in these judgment calls, improve note ok

*Duplicate claims of one paper merged (the old address still opens the one they became); a claim that mixed a finding with the authors' interpretation split in two.*

**78.**

> wait stop, lets leave the claim as the paper says, and comment / note what is wrong and correct it

*Where a paper itself is wrong, the claim still says what the paper says, and a comment marked *Caveat* under it says what is wrong.*

**79.**

> Suggest how to resolve: Nine register claims: ids don't match the source_claims beside them. One is a real mismatch: K50 points at wang2025ultrasound.3, but the source is tan1982ultrasound. I reported them and left them as they are. The new duplicate check flags six more possible pairs that I didn't touch: arnalforne .2/.5, lagarrigue .1/.2, roy2024 .1/.10, raghunath .1/.6, garg .1/.2 and afarani .6/.8. docs/claims.md still lists T129, T130, L9 and K3 as separate rows. I'll turn them into pointers if you want.

*The mismatched register ids and the pairs that only look alike were resolved or marked; distinct claims kept separate. The last of this landed in 0.9.1.*

**80.**

> when we make updates in data atlas, such as new papers, new claims, or refined, reference updates etc. that is not functional, but content related, lets update the patch version and mention it in changelog so users are aware of new data additions or changes. group it, dont just list all papers and claims.... new additions in fields ... (cite papers if not too many, otherwise just the biggest)

*A content-only change (new papers, claims, refinements) bumps the patch version and adds a grouped changelog entry; a new feature bumps the minor version.*

## 0.9.2

**81.**

> a colleague suggested to add to each paper description a section goal/aim/gap describing the main research gap that the authors set out to close. formulate it meaningfully (name of section), and go through the newest papers first (to 2020), and extract that information; it could be a new model entry for each paper. then export to atlas and make it visually appear at the top of the paper, below its description, but before the references and claims. Also: is it allowed to show figures of the papers? like if for each paper we extract and show the top paper figure (and optionally even for each claim, or for important claims, that have a figure, and that was not already used in the overall description of paper, or in another claim). so we could model that and store images, and then organize / visualize them in the paper / claim details panel (but avoiding repeating same figure in same panel display). makes sense? we could also do that for the newest papers first (down to 2020).

*Figures of papers from 2020 on, shown in the details, without repeating the same figure in one panel. A Gap and aim section on each paper followed in 0.10.0.*

**82.**

> and we would have to make figures clickable and show fullscreen (and easy to close/go back) because many have details and small font, so we need to keep original good resolution.

*A click on a figure opens it over the whole window at the original resolution, and is easy to close or go back from.*

**83.** *(relayed through the assistant, not verbatim)*

> Extract figures for all papers, but show them from 2020 on. Under a CC BY, CC BY-SA or CC0 licence, show the image in the details (and in the lightbox); otherwise a clickable deep link to the figure on the publisher's page, with no image stored. Show the caption in both cases, in the preview and in the large view.

*Images only where the licence allows it; otherwise a publisher link and the caption.*

**84.** *(relayed through the assistant, not verbatim)*

> Star and unstar papers and claims only with a toggle in the details header (empty or filled), kept in this browser. On the map the star is an extra marker on top of the paper or claim symbol: a golden ring, and a small star after the label, both display-only. Starred labels win when names would overlap. A "★ Starred only" toggle on the map shows only the starred items.

*The ☆ in the details header is the only control; the map shows a golden ring and a small ★ after the label; starred names win collisions; a ★ Starred only toggle sits at the lower left of the map.*

**85.** *(relayed through the assistant, not verbatim)*

> A slim toolbar at the top: Back on the left (it also closes a figure); on the right a history toggle, search, and the other global controls. The starred-only filter sits on the map, not in the toolbar or the details.

*Back at the left of the header; search and the other global controls on the right; the starred-only filter stays on the map.*

## 0.9.3

**86.**

> no lets put recently viewed in the search drop down when it is empty and clicked

*Recently viewed (the last ten papers and claims) opens under the empty search box when it is clicked, focused, or `/` is pressed; the history toggle in the header is gone.*

## 0.9.4

**87.**

> fix the sporadic deploy failure. and cover the test gap

*The Pages deploy waits for the built site before publishing, so it no longer fails just after a successful build; the keyboard of the recently viewed list is tested.*

## 0.10.0

**88.**

> push cleanup defer commit defer? decisions Gap and Aim always (infer) CC-BY image, otherwise deeplink versioning? patch? what do you mean yes, go research glossary, make a proposal with the terms, and how to include it in our model, and how to do UX in atlas features use minor, data patch dropdown is good enough

*Gap and aim is required on every paper, inferred and labelled when the authors do not state it; a figure is an image only under CC BY, otherwise a deep link. New features bump the minor version, data-only changes the patch. A glossary was researched, proposed and then built (0.11.0; the modelled claims were hand-tagged in 0.11.2). The recently viewed dropdown was kept.*

## 0.10.1–0.11.3

**89.**

> continue with gap and aim down to 1997

*Gap and aim filled in for every paper from 1997 to 2026, in batches (0.10.1–0.11.3).*

**90.**

> re-review the items to check, handle me only those that you can't decide

*The flagged items of the first batch re-read against the full texts; three that had been marked inferred were in fact stated (0.10.2), and nothing else needed a decision.*
