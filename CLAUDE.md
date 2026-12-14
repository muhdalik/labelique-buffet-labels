# Labelique

Buffet label maker used by banquet staff at the Mississauga Convention Centre (MCC).
Staff photograph a Banquet Event Order (BEO), a Netlify function asks Gemini to read
the dishes out of it, a person checks the list and ticks the allergen/dietary tags,
then prints fold-over tent cards for the buffet.

## File map

| Path | What it is |
| --- | --- |
| `dist/` | The deployed site. `netlify.toml` publishes this folder. There is no build step: edit these files directly. |
| `dist/studio.html` | The label tool (one file: CSS, HTML, JS, inline base64 logos). Almost all work happens here. |
| `dist/index.html` | Landing page. Links to `studio.html`. |
| `dist/phone.html` | Page the phone opens from the QR code to send a BEO photo. |
| `dist/_headers` | Netlify cache header. |
| `netlify/functions/parse-beo.mjs` | Sends the BEO image/PDF to Gemini, returns `{dishes:[{name,desc}]}`. The only place the Gemini key is used. |
| `netlify/functions/beo-upload.mjs`, `beo-pull.mjs` | Phone-to-computer relay through Netlify Blobs, keyed by a short session code. `beo-pull` deletes the photo after one read. |
| `scripts/check.mjs` | Safety check (keys, front-end/Gemini separation). Run after every change. |
| `label-maker.html`, `design-options.html`, `_ab_preview/`, `assets/` | Earlier prototypes, layout comparison printouts and logo/reference images. Not deployed. Leave as they are. |
| `serve.py` | No-cache static server on port 8080 (serves the folder it is run from). |

## Run locally

- Static pages only (no AI reading): `python -m http.server 8765 --directory dist`, then open `http://localhost:8765/studio.html`.
- With the functions: Netlify CLI, `netlify dev`, with `GEMINI_API_KEY` set in a local `.env` (see `.env.example`).
- `npm install` is only needed for the functions (`@netlify/blobs`).

## Rules

### The Gemini key stays on the server
- `parse-beo.mjs` reads it from `process.env.GEMINI_API_KEY`. Nothing else may.
- No `.html` file may call `generativelanguage.googleapis.com` or contain a key. The browser only calls `/.netlify/functions/parse-beo`.
- Never read, print or commit `.env` files or anything under `.netlify/`. A hook blocks this.

### A person reviews the dish list before printing
- The function prompt tells the model not to guess dietary or allergen tags.
- `aiExtract()` in `studio.html` loads AI results with `tags: []`, so every tag on a printed label was ticked by a person.
- After a read, the studio shows the dishes in the editable list with a "check them, fix anything, tick tags, then print" message. Do not add any path that goes from upload straight to print, and do not auto-fill tags.

### Print layout (all in `dist/studio.html`)
- A card is two identical faces with a fold line between them (`.card` = `.face` + `.fold` + `.face`). Size comes from the CSS variables `--cw` / `--ch`, set by `setSize(w, h)`.
- `setSize()` writes the print rule into `<style id="pgRule">`:
  - default 5.8 x 4.1 in (and any card with `2*w > 7.4`): A4 landscape, 8mm margin, cards printed at 90%, two cards per page one above the other;
  - portrait cards (`h > w`, the `.sw` "sideways" mode where text reads bottom-to-top): A4 portrait, 8mm margin, 90%, two cards side by side;
  - small cards: A4 portrait, 10mm margin, true size.
- The 8mm margin and 90% scale exist so a label never splits across two pages on printers with a wide unprintable edge. Do not reduce the margin or raise the scale without a real print test.
- `.card` has `break-inside: avoid`. Keep it.
- `fit()` sizes the dish name by its length; `fitFaces()` then shrinks tags first and the name last until nothing overflows a face. Any layout change must still pass with a long name.
- Allergen tags (`ct:1` in `TAGS`) print as one "Contains: ..." line on the MCC Classic and Maison designs, and as letter-in-circle marks with a caption on the other designs. Dietary tags (Halal, Vegan, ...) stay separate.
- The screen preview is true size, scaled only by a CSS transform for zoom. Print sizes are set only inside `@media print`.

### Do not touch without being asked
- The 23 design definitions (`THEMED`, the design CSS) and the inline base64 logos.
- `localStorage` key names (prefix `blm_`): the saved dish list, design and size live under them in each browser.
- The prompt in `parse-beo.mjs` (it excludes passed/butler-service items and tells the model not to guess tags).
- The MCC name and logo: approved for this project, do not swap or remove.

## How to verify a change

1. `node scripts/check.mjs` must pass.
2. For anything visual in `studio.html`, follow the `label-print-qa` skill (`.claude/skills/label-print-qa/SKILL.md`).
3. For page layout at different screen widths, run the `layout-qa` subagent.
4. Open the browser print preview for both the landscape and portrait A4 sizes and count the pages: 2 labels per page, none split.

Known gaps are listed in `README.md` under "Known limits". Do not fix them as a side effect of another task.
