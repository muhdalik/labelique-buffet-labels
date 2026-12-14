# Labelique

A buffet label maker for banquet staff at the Mississauga Convention Centre (MCC).

Before an event, someone has to turn the menu on the Banquet Event Order (BEO) into a
tent card for every dish on the buffet, with its dietary and allergen information. Labelique
reads the dishes from a photo or PDF of the BEO, lets a person correct the list and tick the
tags, and prints fold-over cards two to an A4 page.

It is used by the banquet team at MCC. The MCC name and logo appear with the venue's permission.

Live site: https://labelique-mcc.netlify.app

## How it works

1. **Photo.** Staff upload a photo or PDF of the BEO in the studio (`dist/studio.html`), or
   click "Get photo from phone", scan a QR code and take the photo on their phone
   (`dist/phone.html`). The phone photo reaches the computer through two small relay functions
   (`beo-upload`, `beo-pull`) that hold it in Netlify Blobs under a short session code and delete
   it after one read.
2. **Netlify function.** The browser posts the image to `/.netlify/functions/parse-beo`.
   The Gemini API key lives only in that function's environment.
3. **Gemini.** The function sends the image and a fixed prompt to `gemini-2.5-flash`. The prompt
   asks only for dishes that will sit on the buffet, skips passed/butler-service items, and
   tells the model not to guess dietary or allergen tags. Busy responses are retried a few times.
4. **Dish list.** The function returns `{"dishes":[{"name","desc"}]}`. The studio loads the
   names into its editable list with no tags set.
5. **Human review.** A person fixes names, removes anything that should not be there, and ticks
   the tags for each dish (Veg, Vegan, Halal, Gluten-Free, Nuts, Dairy, Shellfish and so on,
   plus custom tags). Every tag on a printed label was set by a person.
6. **Print.** The browser prints the cards. Each card has two identical faces and a fold line,
   so it stands up and reads from both sides of the buffet. There are 23 designs, several card
   sizes, and landscape or portrait orientation.

There is no database and no login. The dish list, design and size are saved in the browser's
`localStorage`.

## Run it locally

Static pages only (everything except AI reading and the phone relay):

```
python -m http.server 8765 --directory dist
```

Then open http://localhost:8765/studio.html.

With the functions, use the Netlify CLI:

```
npm install
cp .env.example .env      # then put your key in .env
netlify dev
```

## Deploy

The site is a static folder plus three functions, deployed on Netlify.

- `netlify.toml` publishes `dist/` and builds functions from `netlify/functions/`. There is no build step.
- Set `GEMINI_API_KEY` in Netlify under Site settings > Environment variables, then deploy.
  A key can be created at aistudio.google.com/apikey.
- Without the key the function returns an error telling you to set it. Typing dishes by hand
  and printing still work.

## How I built it with AI agents

I work banquets at MCC and built this for the team's buffet labels. I built it with AI coding
agents rather than writing the code line by line myself.

- **June 2026: first version with Hermes Agent** (the Nous Research desktop app). This produced
  the first working version. `label-maker.html` and `design-options.html` in this repo date
  from that month.
- **Late June 2026 onward: Claude Code.** The BEO reader function and the phone relay
  (28-30 June), then the portrait and sideways layouts, drag to resize, the landing page
  rework and the print fixes below in July.

What I did myself:

- Wrote the requirements from how the team actually works: what a BEO looks like, which items
  never get a label (anything passed by servers), which card stands we use, that the card must
  read from both sides, and that allergen tags must be a person's decision.
- Directed the agent one change at a time and reviewed what came back before keeping it.
- Had the agent show layout options next to each other before choosing (`_ab_preview/`).
- Tested by printing on real printers and using the labels at work. The banquet team has
  used them at many events since.

## What the agent got wrong and how I caught it

**It stacked the two labels when I had asked for side by side.** The draft put the two labels
on a page top and bottom. I had asked for left and right. When I pointed it out, the agent
laid both layouts out next to each other for me to confirm; that comparison is
`_ab_preview/label-layout-AB.png`.

**Labels split across two pages on a real printer.** The first print layout used the full page
with no margin. On screen it was correct. On paper, the printer's unprintable edge pushed the
bottom of a label onto a second page. The first fix (18 July) was a 5mm margin with cards at
95%. That worked on my printer and still split on my manager's, which has a wider unprintable
edge. The second fix (19 July) is the current one: 8mm margin and 90% scale. The lesson I took
from it is that a print layout is not verified until it has come out of someone else's printer.

**Three card sizes printed smaller than their label said.** The 4 x 2.25, 4.5 x 2.5 and 5 x 3
presets came out at about 3.7 in wide, because a threshold in the code sent them to the wrong
page layout. This did not show on screen. It was found in a review I ran on 16 July, where
print PDFs were measured instead of looked at, and fixed on 18 July (the check `2*w > 10`
became `2*w > 7.4`).

**A custom allergen did not join the "Contains:" line.** If a manager added her own tag, such
as Peanuts, it printed as a separate mark instead of in the allergen line with the built-in
ones. Same review, same fix date: custom tags are now treated as allergens by default.

**The logo wordmark read "Label ique".** A spacing rule split the name in the landing page
navigation. Small, but on every page load. Same review.

**It left the old reader behind.** The first BEO reader worked in the browser with OCR and a
keyword filter, with no AI. It was replaced by the Gemini function, but the old OCR code and a
comment saying "NO AI" are still in `dist/studio.html`. It is unused, and it is on the cleanup
list below.

I chose Gemini for the AI reader because it has a free tier. The Claude API is billed
separately from a Claude subscription, and I wanted the reader to cost nothing to run.

**The layout took many rounds on 8-9 July because paper did not match the screen.** The
agent kept producing a layout that looked right in the browser and came out wrong from the
printer, mostly because of the printer's margins. Describing the problem in words was not
enough. What worked was printing each attempt, taking a photo of the printed page, and giving
the agent the photo with the correction.

## Agent setup in this repo

These files were added in December 2026 when the repo was prepared for publication. They
were not part of the original build. The tool has run as built since July; these files set
out the rules for any further work on it with Claude Code.

- **`CLAUDE.md`** - project instructions: file map, how to run it, the rules (key stays on the
  server, a person reviews before print, print layout rules), what not to touch, how to verify.
- **Hook 1, `PreToolUse`** (`.claude/settings.json` runs `.claude/hooks/protect-files.mjs`) -
  before Claude reads a file, or runs a shell command that prints one (`cat`, `type`, `head`,
  `Get-Content` and similar), the script checks the path. `.env`, `.env.*`, anything under
  `.netlify/`, and files with `token` or `secret` in the name are blocked with exit code 2 and
  a message. `.env.example` is allowed.
- **Hook 2, `PostToolUse`** (runs `node scripts/check.mjs --hook`) - after Claude edits or
  writes a `.html` or `.mjs` file, the check script runs. It fails if a key pattern appears in
  any file git would commit, if an HTML page references the Gemini endpoint or the key, or if
  `parse-beo.mjs` no longer reads the key from `process.env`. On failure Claude sees the reason.
  You can run the same script by hand: `node scripts/check.mjs`.
- **Skill, `.claude/skills/label-print-qa/`** - the checklist for a label layout change: card
  size, both orientations, page breaks, allergen marks, long dish names, print preview.
- **Subagent, `.claude/agents/layout-qa.md`** - loads the three pages at several screen widths
  with Playwright, measures overflow, runs one print-media check, and reports. It does not edit
  files. It needs the Playwright MCP server set up in Claude Code.
- **CI, `.github/workflows/check.yml`** - a GitHub Actions workflow runs `node scripts/check.mjs`
  on every pull request and on every push to `main`, so the same check applies to changes made
  without Claude Code.

The hooks are guardrails against accidents, not a security boundary. A command that reads a
file in a way the script does not recognise is not caught.

## Known limits

- The `parse-beo` function and the phone relay functions have no login or rate limit in front
  of them yet. Adding one is the first item on the list before wider use.
- It runs on the free Gemini tier: a daily read limit, one model with no fallback, and BEO
  images are sent to Google under free-tier terms. It should move to a paid key before wider use.
- No automated tests beyond `scripts/check.mjs`, which GitHub Actions runs on every pull
  request and push to `main`. Layout is not covered by CI: it is checked by the skill, the
  subagent and real prints.
- Large PDFs are sent as they are, with no size check before upload.
- An AI read replaces the current dish list without asking.
- The studio opens with four sample dishes, and an empty row prints as a "Dish name" card.
- Only two designs (MCC Classic, Maison Ivory) print allergens as a full "Contains: ..." line.
  The others use small letter marks with a caption.
- Labels on the main sizes print at 90% of the stated size. This is deliberate (see above).
- At 1366 px wide the studio preview runs past the right edge of the screen.
- A custom tag name is not HTML-escaped when it is drawn on the label. Only the person typing
  it is affected, since nothing is shared between users.
- The upload hint says "drop a photo", but drag and drop is not implemented.
- Unused OCR code and outdated comments remain in `dist/studio.html`.
- The pages are marked `noindex`. The QR library and fonts load from public CDNs.

## Licence

All rights reserved. Shared for portfolio review.
