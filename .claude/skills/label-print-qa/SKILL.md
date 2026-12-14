---
name: label-print-qa
description: Checklist for checking a label layout change in dist/studio.html before it ships - card size, both orientations, page breaks, allergen marks, long dish names, print preview. Use after any edit to label CSS, setSize(), fit(), fitFaces(), marksHTML() or faceHTML().
---

# Label print QA

Run this after any change that can affect how a label looks or prints. Report each
step as PASS or FAIL with what you saw. Do not skip a step because the change "looks small":
the page-split bug came from page margins.

## Setup

1. `node scripts/check.mjs` passes.
2. Serve the site: `python -m http.server 8765 --directory dist` and open `http://localhost:8765/studio.html`.
3. Put these test dishes in the list:
   - `Naan` (short name, no tags)
   - `Butter Chicken` with Halal, Dairy, Spicy
   - `Grilled Atlantic Salmon with Lemon Dill Cream Sauce` with Fish, Dairy, Gluten-Free (long name)
   - one dish with every tag ticked (worst case for the tag row)

## Checks

1. **Card size.** For each size in the Card size menu, the on-screen face matches the size named
   (`--cw` x `--ch` on `:root`). In print, portrait cards and any card wider than 3.7 in
   (`2*w > 7.4`) come out at 90%: a 5.8 x 4.1 in face prints at about 5.22 x 3.69 in.
   The two smallest presets (3.6 x 2.5 and 3.5 x 2) print at true size.
2. **Both orientations.**
   - Landscape `5.8 x 4.1`: page rule is `A4 landscape`, 8mm margin, two cards stacked top and bottom.
   - Portrait `4.1 x 5.8`: `#preview` has class `sw`, text reads bottom-to-top, page rule is `A4`
     portrait, 8mm margin, two cards side by side.
3. **Page breaks.** `.card` still has `break-inside: avoid`. In print preview, with 4 dishes the
   count is 2 pages for either A4 two-per-page size, and no label is cut by a page edge.
   Two cards plus margins must fit the page: landscape 2 x 3.69 in high inside 7.64 in;
   portrait 2 x 3.69 in wide inside 7.64 in.
4. **Fold and cut lines.** Each card shows the dashed "fold here" line between its two faces, and
   both faces show the same dish.
5. **Allergen marks present.** Every ticked tag appears on both faces. On MCC Classic and Maison
   the allergens read as one line, "Contains: Fish, Dairy". On the other designs each tag is a
   letter in a circle with its caption. Check one light design, one dark design (Pavilion Noir)
   and Classic Black & White.
6. **Long dish names.** The long name and the all-tags dish stay inside the face border in both
   orientations and at the smallest size (3.5 x 2). `fitFaces()` should shrink the tags first,
   then the name. Nothing is clipped and nothing overlaps the logo.
7. **Print preview.** Open the browser print dialog for landscape and portrait. Only the cards
   print (no top bar, no side rail), colours and backgrounds are present, and for the two
   A4 two-per-page sizes the page count is dishes / 2 rounded up.

## Report

List the steps with PASS/FAIL, the design and size each failure was seen on, and the line in
`dist/studio.html` you believe is responsible. A change is not ready while any step fails.
A check on screen is not a substitute for one real printed page when margins or scale changed.
