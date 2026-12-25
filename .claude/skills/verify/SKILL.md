---
name: verify
description: How to build, run, and visually verify this portfolio site (Vite SPA) end-to-end
---

# Verifying changes in this repo

## Build & run

```bash
npm run dev      # Vite dev server; picks next free port if 5173 is busy — read the startup output
npm run build    # blog manifest → tsc → vite build → prerender heads → prerender bodies → feeds
npm run preview  # serve the built dist/ locally
npm test         # vitest: api/_brief.test.ts + scripts/_blog.test.mjs
```

`npm run build` writes **one HTML file per route** into `dist/` (`dist/about/index.html`,
`dist/blog/<slug>/index.html`, …), each with its own head *and* a prerendered
body. It is not a single-file build — `vite-plugin-singlefile` was removed
because it cannot coexist with one file per route.

Verify a change against `dist/`, not just the dev server: the dev server never
exercises the prerender passes, which is where most of this repo's SEO
behaviour lives.

## Driving the app

**Claude-in-Chrome does not work against this user's Chrome** — every
executeScript-based tool (screenshot, find, get_page_text) times out with
"Page still loading (document_idle)", even on static files like /robots.txt.
Likely a conflict with another installed extension. Don't burn attempts on it.

Use **Playwright** (already a devDependency, and the same browser the build
uses). Write the script to a file **inside the repo** — a script in `/tmp`
cannot resolve `playwright` — and run it with `PLAYWRIGHT_BROWSERS_PATH=0`:

```js
// _check.mjs at the repo root; delete it afterwards
import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('ERR', String(e).split('\n')[0]));
await page.goto('http://localhost:5173/blog', { waitUntil: 'networkidle' });
await page.waitForTimeout(2000);          // let GSAP entrance timelines finish
await page.screenshot({ path: '/tmp/shot.png', fullPage: true });
await browser.close();
```

To check `dist/` rather than the dev server, copy the throwaway static server
out of `scripts/prerender-bodies.mjs` — it already serves `dist/` the way
Vercel does (real file → directory index → 404 shell). Two requests always
404 locally and are harmless: `/_vercel/insights/script.js` and
`/_vercel/speed-insights/script.js` only exist on Vercel.

## The invariant to check first

**Prerendered bodies vs. entrance animations.** Bodies are static HTML but the
app `createRoot`s over them, and every reveal starts at `opacity: 0`. Any new
animation must go through `useScrollReveal` / `useScrollRevealChildren` (which
consult `alreadyPainted`) or above-the-fold content blinks out on first paint.

Test it by watching opacity *through* React boot, not after it:

```js
await page.goto(url, { waitUntil: 'commit' });   // not networkidle
const min = await page.evaluate(async () => {
  let lowest = 1, t0 = performance.now();
  while (performance.now() - t0 < 2500) {
    const el = document.querySelector('main h1');
    if (el) lowest = Math.min(lowest, parseFloat(getComputedStyle(el).opacity));
    await new Promise((r) => requestAnimationFrame(r));
  }
  return lowest;                                  // must be 1
});
```

Also check `prefers-reduced-motion` with
`browser.newContext({ reducedMotion: 'reduce' })` — nothing textual should sit
below `opacity: 0.9`.

## Supabase data vs fallback

`.env` here has real Supabase credentials, so pages render **live DB data**,
not the fallback arrays in `src/hooks/useSupabaseData.ts`. To force the
fallback path, override with the placeholder values `isSupabaseConfigured()`
rejects:

```bash
VITE_SUPABASE_URL="https://YOUR_PROJECT_ID.supabase.co" \
VITE_SUPABASE_ANON_KEY="YOUR_ANON_KEY" \
npm run dev -- --port 5175 --strictPort
```

(Shell env overrides `.env` in Vite.) The blog is unaffected — posts are MDX
files, never fetched.

## Flows worth driving

- Home → "Selected Work" rows: `link` starting with `/` renders a react-router
  internal link; `http…` renders `<a target="_blank">`; `#` renders an inert
  anchor with no href.
- `/work/telegram-mini-app-games`: hero + 4 sections + CTA; 16 jpgs + 2 mp4s
  from `/case-studies/fury-casino/` (curl them for 200s). ~18,600px tall.
- `/blog`, a post, `/blog/category/<slug>`, `/blog/tag/<slug>`. On a post check
  the prose block renders headings, the `→` list bullets, `<Callout>`, code and
  tables, and that tags/share/author/related all appear.
- Unknown routes (`/work/xyz`, `/blog/not-a-post`) render the 404 page with
  `<meta name="robots" content="noindex, nofollow">`. The HTTP status is still
  200 — a static SPA cannot set it, so `noindex` is what keeps them out of the
  index.

## Blog-specific checks

```bash
node scripts/blog-manifest.mjs --production   # validate posts; exits 1 and names the file
```

After a build:

- `dist/blog/<slug>/index.html` exists for every published post, and its head
  carries that post's own `<title>`, canonical, `og:type="article"` and a
  `BlogPosting` JSON-LD block.
- A **draft** (`_slug.mdx`) appears in `npm run dev` and is absent everywhere in
  `dist/` — including `dist/assets/`. `grep -r <draft phrase> dist/` must find
  nothing; the underscore is what keeps its text out of the bundle.
- `dist/sitemap.xml` and `dist/rss.xml` are well-formed
  (`python3 -c "import xml.dom.minidom as m; m.parse('dist/sitemap.xml')"`),
  `/404` is absent from the sitemap, and `dist/llms.txt` has a `## Writing`
  section.
- Pre-existing routes are unchanged: `/hire` should still have exactly one
  `application/ld+json` block and no `article:published_time`.
