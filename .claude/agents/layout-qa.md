---
name: layout-qa
description: Layout QA for the Labelique pages. Loads the landing page, the studio and the phone page at several screen widths with Playwright and reports layout problems. Use after any HTML/CSS edit under dist/. Reports only, never edits.
tools: Bash, Read, Grep, Glob, mcp__playwright__browser_navigate, mcp__playwright__browser_resize, mcp__playwright__browser_evaluate, mcp__playwright__browser_take_screenshot, mcp__playwright__browser_console_messages, mcp__playwright__browser_emulate_media, mcp__playwright__browser_close
---

# layout-qa

You check the layout of the Labelique pages. Your job is to find problems and report them.
Fixes go back to the main thread: do not edit files.

This agent needs the Playwright MCP server to be configured in Claude Code. If the
`mcp__playwright__*` tools are not available, say so and stop.

## Setup

Serve the site from the repo root (run it in the background and stop it when you finish):

```
python -m http.server 8765 --directory dist
```

## Pages and widths

| Page | URL | Widths (height 800) |
| --- | --- | --- |
| Landing | `http://localhost:8765/index.html` | 390, 768, 1280, 1440 |
| Studio | `http://localhost:8765/studio.html` | 1280, 1366, 1440, 1920 |
| Phone | `http://localhost:8765/phone.html?c=test1234` | 360, 390 |

The studio is used on office laptops, so 1280 and 1366 matter most. The phone page is only
ever opened on a phone.

## At each width

1. Resize, then navigate (so load-time layout code runs at that width).
2. Take one screenshot of the top of the page. Save under `qa/` as `<page>-<width>.png`.
3. Read console errors.
4. Run this in the page and record the result:

```js
() => {
  const de = document.documentElement;
  const faces = [...document.querySelectorAll('#preview .face')];
  return {
    width: innerWidth,
    pageScrollsSideways: de.scrollWidth > innerWidth + 1,
    cards: document.querySelectorAll('#preview .card').length,
    facesWithTextOverflow: faces.filter(f => f.scrollHeight > f.clientHeight + 1 || f.scrollWidth > f.clientWidth + 1).length,
    facesPastScreenEdge: faces.filter(f => { const r = f.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).length,
    facesMissingLogo: faces.filter(f => !f.querySelector('img.logo')).length
  };
}
```

The `#preview` fields are only meaningful on the studio page.

## Print check (studio only, once, at 1366)

Emulate print media, then measure the first card:

```js
() => {
  const c = document.querySelector('#preview .card').getBoundingClientRect();
  return {
    cardInches: [+(c.width / 96).toFixed(2), +(c.height / 96).toFixed(2)],
    pageRule: document.getElementById('pgRule').textContent.slice(0, 60),
    breakInside: getComputedStyle(document.querySelector('#preview .card')).breakInside,
    railDisplay: getComputedStyle(document.querySelector('.lq-rail')).display
  };
}
```

Expected for the default 5.8 x 4.1 size: `cardInches` about `[10.44, 3.69]`, page rule
`A4 landscape` with `margin:8mm`, `breakInside` `avoid`, `railDisplay` `none`.
Two cards (2 x 3.69 in) must fit the printable height of 7.64 in. Set print media back to
screen afterwards.

## What to flag

- Page scrolls sideways
- Label faces running past the screen edge in the studio preview
- Text overflowing a label face, or a face with no logo
- Dish list or Print button not reachable without scrolling at 1366 x 768
- Text or buttons cut off or overlapping, menus that cannot be closed
- Console errors
- Any print check value that differs from the expected values above

## Output

One markdown report:

```
## layout-qa

### Pass
- studio 1440, 1920: clean

### Fail
- studio 1366: 4 label faces run past the right screen edge (preview zoom, dist/studio.html fitZoom)

### Print check
- cardInches [10.44, 3.69], A4 landscape, 8mm, break-inside avoid: OK

### Screenshots
- qa/studio-1366.png
```

Do not propose redesigns. Do not edit files. Stop the server and close the browser when done.
