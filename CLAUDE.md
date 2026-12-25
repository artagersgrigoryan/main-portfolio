# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Start dev server (Vite); picks the next free port if 5173 is taken
                  # `predev` regenerates the blog manifest first
npm run build     # blog manifest → tsc --noEmit → vite build → prerender heads
                  # → prerender bodies → sitemap/RSS/llms.txt
npm run preview   # Preview production build locally
npm test          # vitest run (61 tests: api/_brief.test.ts, scripts/_blog.test.mjs)

npx vitest run scripts/_blog.test.mjs -t "drafts" # single file / single test by name
node scripts/blog-manifest.mjs --production      # validate posts without a full build
```

`CLAUDE.md` and `AGENTS.md` are byte-for-byte identical except for the title and the tool named in the opening line. Edit both together.

## Architecture

**Stack:** React 19 + TypeScript + Vite + Tailwind CSS v4 + Supabase + GSAP + Lenis

This is a personal portfolio site (product designer) with a brutalist black-and-white aesthetic, doubling as a lead-generation funnel (see `docs/superpowers/specs/` and `docs/superpowers/plans/` for the intent behind the current homepage).

### Data Flow

All content (case studies, work experience, contact links) is stored in **Supabase** and fetched via hooks in `src/hooks/useSupabaseData.ts`. Each hook (`useCaseStudies`, `useWorkExperience`, `useContactLinks`) has a static fallback array that renders when Supabase env vars are absent — so the site works without a database configured. The `isSupabaseConfigured()` guard checks for `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

Note that `.env` here holds real credentials, so local runs show **live DB data**, not the fallbacks. To exercise the fallback path, override with the placeholder values `isSupabaseConfigured()` rejects (shell env beats `.env` in Vite):

```bash
VITE_SUPABASE_URL="https://YOUR_PROJECT_ID.supabase.co" \
VITE_SUPABASE_ANON_KEY="YOUR_ANON_KEY" npm run dev
```

### Build Output — content, two prerender passes, feeds

`npm run build` runs five steps: `scripts/blog-manifest.mjs --production`, `tsc --noEmit`, `vite build`, `scripts/prerender.mjs`, `scripts/prerender-bodies.mjs`, then `scripts/generate-feeds.mjs`.

0. **`scripts/blog-manifest.mjs` — content.** Parses `src/content/blog/*.mdx` into `src/data/blogPosts.json`. Runs first because `tsc` needs the file to exist, and exits 1 on any invalid post. See **Blog** below.

1. **`scripts/prerender.mjs` — heads.** Writes one static HTML file per route (`dist/about/index.html`, `dist/hire/index.html`, …), each carrying that route's real title, description, canonical and OG tags, read from `src/data/routeMeta.json` **merged with the generated blog routes**. Without it, Vercel's rewrite made every path byte-identical to the homepage before JS ran — Googlebot renders JS and recovered, but Bing, LinkedIn, Slack and most LLM crawlers did not. It also injects the `<link rel="preload" as="image">` for a route's LCP image when the route gives it a `preloadImage` (the hero portrait's srcset pair, or a post cover), forces `noindex` on `/404`, for blog routes adds a per-route `og:image`/`og:type`/`article:published_time`, and adds a second JSON-LD block to blog routes (`BlogPosting`, `Blog` or `CollectionPage`, each with a `BreadcrumbList`), to case studies (`CreativeWork` + `BreadcrumbList`, from the route's `caseStudy` field in `routeMeta.json`) and to `/about` (`ProfilePage`). `/`, `/contact`, `/hire` and `/404` carry only the shared `Person` + `WebSite` graph from `index.html`, whose `sameAs` must list the same profiles as the `contact_links` table.
2. **`scripts/prerender-bodies.mjs` — bodies.** Serves `dist/` over a throwaway HTTP server the way Vercel does, loads each route in headless Playwright Chromium, forces finished animation state (`opacity: 1`, transforms removed), drops the cursor-following `.work-preview`, and inlines the resulting `#root` innerHTML into that route's HTML — also stamping `<html data-prerendered="true">`. This is **fail-soft on purpose**: no Playwright, no browser, or a per-route error exits 0, leaving the head-only shells in place. A slow deploy beats a failed one. But it is **not silent**: any skipped page prints a `PRERENDER-BODIES WARNING` block in the build log. It was silent once, and every deploy shipped empty bodies for months (Chromium could not launch on Vercel) before an SEO audit noticed. After a deploy, `curl -s https://www.artagers.design/ | grep -c data-prerendered` must print 1. Routes come from the same merged list as the heads pass, and are rendered `CONCURRENCY = 3` at a time — each costs a network-idle wait plus a flat 2.5s settle, and the post count only goes up.

3. **`scripts/generate-feeds.mjs` — feeds.** Writes `dist/sitemap.xml` and `dist/rss.xml` from the same route list, and splices a generated `## Writing` section into `dist/llms.txt`.

`scripts/install-browser.sh` installs Chromium with `PLAYWRIGHT_BROWSERS_PATH=0` (into `node_modules`), because that is the only place Vercel's build image keeps it, and on any machine with `dnf` first installs the system libraries and a font Chromium needs. Vercel builds on Amazon Linux 2023, which ships none of them: without the libraries Chromium dies with `libnspr4.so: cannot open shared object file`, and without a font it launches and then crashes on the first page. The package list came from `ldd` in a clean `amazonlinux:2023` container; reproduce there (`docker run --platform linux/amd64 amazonlinux:2023`) rather than guessing from Vercel logs.

`vercel.json` rewrites only what the filesystem does not match, and sends it to `/404/index.html` so unknown URLs carry 404 metadata and `noindex` in static HTML rather than the homepage's.

`vite-plugin-singlefile` was **removed** — it inlined every asset into one `index.html`, which cannot coexist with one HTML file per route. JS and CSS are now separate cacheable assets shared across routes.

### Prerendered bodies vs. entrance animations

This is the invariant most likely to be broken by an innocent-looking change. Bodies are prerendered but the app still `createRoot`s (not `hydrateRoot`) — React replaces the static DOM on boot. Every entrance animation starts at `opacity: 0`, so run unchanged they would blink out content the visitor is already reading.

`src/lib/entrance.ts` is the contract:
- `alreadyPainted(el)` — true only on a prerendered first load *and* when the element is in the viewport. Animation hooks call it and skip straight to the visible state. Below-the-fold content was never seen, so it keeps its reveal.
- `releaseEntranceGuard()` — called by `ScrollReset` on the first client-side navigation, after which React owns the DOM and every animation behaves normally.

Any new entrance animation must consult `alreadyPainted` the way `useScrollReveal` and `SelectedWork` do, or it will flash on first paint.

### Animation System

Two animation layers are wired together in `src/components/SmoothScroll.tsx`:
- **Lenis** provides smooth-scroll inertia; its rAF loop is driven by GSAP's ticker (not its own) so they stay in sync.
- **GSAP + ScrollTrigger** drives all entrance animations. `src/hooks/useScrollReveal.ts` exports `useScrollReveal` (single element) and `useScrollRevealChildren` (staggered list) — both respect `prefers-reduced-motion` and the prerender guard above.

Elements that animate in must start hidden; use the `.gsap-hidden` CSS class or set `opacity: 0` in the GSAP `fromTo` call.

`SelectedWork.tsx` owns the floating cover preview for the work list: it resolves the active row itself (cursor hit-testing on pointer devices, scroll position on touch) rather than letting rows report hover state — that was the source of a stranded cover. `ProjectRow.tsx` is text-only by design.

### Blog (MDX files, not Supabase)

Posts are `.mdx` files in `src/content/blog/`. There is deliberately **no admin surface for the blog** — publishing is a commit. That is what makes full static prerendering possible: every post exists on disk at build time, so a crawler gets a finished page with no fetching.

**The frontmatter is the only source of truth.** Everything else is derived:

```
src/content/blog/*.mdx  ──►  scripts/_blog.mjs  ──►  src/data/blogPosts.json
   (authoring)               (parse + validate)       (GENERATED, gitignored)
                                                              │
        ┌─────────────────────────────────────────────────────┤
        ▼                    ▼                   ▼            ▼
   src/lib/blog.ts      prerender.mjs      prerender-      generate-
   (the pages)          (heads, JSON-LD)   bodies.mjs      feeds.mjs
```

`src/data/blogPosts.json` is a build artifact. It is written by `scripts/blog-manifest.mjs`, which runs in `predev`, at the head of `build`, and from a watcher plugin in `vite.config.ts` on every change under `src/content/blog/`. On a fresh clone it does not exist yet and your editor will report `src/lib/blog.ts`'s import as missing until `npm run dev` or `npm run build` writes it — that is expected, not a broken checkout. Do not commit it; two hand-maintained descriptions of the same content is exactly the drift `usePageMeta.ts` was written to avoid.

**Frontmatter contract** (validated in `scripts/_blog.mjs`, tested in `scripts/_blog.test.mjs`):

```yaml
---
title: Dashboards people actually read     # required, ≤120
description: One sentence for meta + card. # required, ≤200
date: 2026-07-22                           # required, YYYY-MM-DD
category: Craft                            # required, one of CATEGORIES
tags: [Dashboards, Data Viz]               # optional
cover: /blog/slug/cover.webp               # optional; forces coverAlt
coverAlt: A dense trading dashboard        # required whenever cover is set
---
```

Unlike `scripts/prerender-bodies.mjs`, this validation is **not fail-soft, on purpose**. A post that fails it is left out of the manifest, gets no static HTML, and is answered by the 404 shell — a silent unpublish nothing would report. `npm run build` exits 1 instead.

**Drafts are a filename prefix, not a field.** `_my-post.mdx` is a draft: visible in `npm run dev`, absent from a production build, and published by renaming the file (the slug is the same either way). It has to be the filename because `import.meta.glob` in `BlogPost.tsx` matches `[!_]*.mdx` — with a `draft: true` field the post's full text was still compiled into `dist/assets/` and readable by anyone who looked. A leftover `draft:` field in frontmatter is now a build error pointing at the rename.

**Routes are generated, so `usePageMeta` cannot be used.** `RoutePath` is a literal union of `routeMeta.json`'s keys, so `usePageMeta('/blog/' + slug)` is a type error. `useDocumentMeta(meta)` in the same file takes explicit values instead and is what `BlogPost`/`BlogArchive` call; `usePageMeta` now delegates to it, so the tag list stays single-copy. `blogRouteMeta()` in `scripts/_blog.mjs` emits the `routeMeta`-shaped entries both prerender passes merge over the hand-written ones — one per post, one per category, one per tag, and only for taxonomies that actually have posts.

Two taxonomies, both real routes: `category` (exactly one per post, from a closed list — a typo is a build error rather than a new one-post archive) and `tags` (many, free-form). The category chips on `/blog` filter client-side without touching the URL, because `/blog/category/:slug` already exists as the crawlable version.

Post bodies load through a **non-eager** `import.meta.glob`, one chunk per post. Making it eager would put every post in the chunk that loads with the page — the mistake `App.tsx` records for CaseStudyFury.

`PostShare` renders twice on a post and shows one at a time: a **fixed icon rail** against the right edge of the viewport (`variant="rail"`, `hidden lg:flex`), and an inline row in the footer as the sub-`lg` fallback (`variant="row"`, `lg:hidden`) — the same icons as 44px squares, names in `aria-label`, because labelled buttons wrapped to a second line on a phone. The rail is fixed rather than sticky-in-a-column so it tracks the reader for the whole article, and it is hidden on phones because a floating strip there lands on the words it is meant to help you share. It sits at `z-40`, under the navbar's `z-50` so the mobile menu still covers it. Brand marks are inline SVG — `lucide-react` dropped its brand icons, and the two paths are cheaper than the import.

Adding a post is one file. Adding a *category* means editing `CATEGORIES` in `scripts/_blog.mjs`; nothing else.

**Content direction (decided 2026-12-25).** New posts are written for potential clients, not other designers: tech founders and iGaming companies first, plus a test of plain-English posts for small-business owners with no IT background. The site stays English-only for now; Armenian is reconsidered after seeing how the English posts do.

### Routing & Layout

`src/App.tsx` wraps everything in `<BrowserRouter>` → `<SmoothScroll>` → `<Layout>`. Routes: `/`, `/about`, `/contact`, `/hire`, `/blog`, `/blog/category/:slug`, `/blog/tag/:slug`, `/blog/:slug`, `/work/telegram-mini-app-games`, and `*` → `NotFound`. There is **no `/work/:slug`** — the FURY case study is its own hardcoded route and component (its screenshots are served as WebP via `desktopShot`/`mobileShot` — a 720px and a 1280px copy of each desktop shot; the `.jpg` originals stay only because the structured data's `image` points at one); a second case study means a second route plus a `routeMeta.json` entry (the sitemap now generates itself).

The blog params are the only dynamic routes. Static segments outrank `:slug` in React Router's ranking so `/blog/tag/x` cannot be swallowed, and `tag`/`category` are refused as post slugs anyway. A slug with no post renders `NotFound` — and since no static file was written for it, Vercel serves the 404 shell with `noindex` before React even boots.

`CaseStudyFury` and the three blog pages are `lazy()`-loaded so every mobile visitor does not parse them before the homepage can paint. Keep them out of the main chunk. `ScrollReset` (inside Layout) calls `lenis.scrollTo(0)` on every route change and releases the entrance guard.

`/hire` is the secondary recruiter-facing path (CV, experience, education) — the navbar links to it as "CV", separate from the client-facing "Hire Me →" CTA which targets `/contact`.

Each page calls `usePageMeta('/some-path')` (`src/hooks/usePageMeta.ts`) to set per-route `<title>`, meta description, canonical URL, and Open Graph / Twitter card tags. The copy itself lives in **`src/data/routeMeta.json`**, not in the components — `scripts/prerender.mjs` reads the same file to bake those tags into static HTML at build time, and two sources would drift invisibly (the static tags are the ones crawlers read and the ones you never see in a browser). Adding a fixed route means adding an entry there, including its `lastmod` (which `scripts/generate-feeds.mjs` reads for the sitemap). `RoutePath` is typed from that JSON's keys, so a wrong path is a type error — which is also why blog posts cannot use `usePageMeta`; they call `useDocumentMeta` with explicit values instead.

`src/hooks/useNoIndex.ts` adds `robots: noindex, nofollow` for as long as a page is mounted and restores `index, follow` on unmount — used by `NotFound`. It has to be reversible because one `index.html` serves every route.

All canonical and OG URLs use `https://www.artagers.design`. The apex 308-redirects to www, so naming the apex would point every canonical at a redirect.

### Analytics

`src/lib/analytics.ts` exports `trackEvent`, a thin wrapper around `@vercel/analytics`'s `track()` with a closed `AnalyticsEvent` union (so a typo in an event name is a type error) and swallowed failures (an ad blocker must never break a user flow). Events: `cta_start_project` (every CTA routing to `/contact` — hero, navbar, mobile menu, footer strip, About; each passes a `location` prop), `brief_started`, `brief_submitted`, `telegram_click`, `verify_link_click`, `promptstation_click`, `hire_page_view`, `blog_post_view`, `blog_filter`, `blog_share_click`.

GA4 (`G-YQ33QWSJ7C`) is loaded **directly** by the gtag snippet in `index.html`. There is no Google Tag Manager: the GTM container that used to load it (`GTM-MJHP7PC2`) never had a GA4 tag published, so GA recorded nothing for months. Do not route it back through GTM. SPA route changes are counted by GA4 enhanced measurement's history-change page views (on by default in the GA data stream settings). `scripts/prerender-bodies.mjs` aborts every Google analytics request, or each build would send one fake page view per route.

### Editing content

There is **no admin panel** on the site — it was removed. Case studies, work experience and contact links are edited directly in the Supabase dashboard (Table Editor); blog posts are MDX commits.

Case-study covers may still point at the public Supabase Storage bucket (`covers`); upload replacements through the Supabase dashboard. Keep the bucket write-closed to the anon key — it ships in the client bundle.

### Contact Form & Serverless Function

The contact form in `src/pages/Contact.tsx` is a qualified project brief (name, email, project type, need, timeline, budget, links, message) that POSTs to `/api/contact` — a Vercel serverless function at `api/contact.ts`. Validation and Telegram-message formatting live in `api/_brief.ts` (the `_` prefix keeps Vercel from treating it as its own endpoint), so they can be unit-tested without a request object — see `api/_brief.test.ts`. Import it as `'./_brief.js'`, extension included: `package.json` sets `"type": "module"`, and Node's ESM loader on Vercel will not resolve an extensionless relative import. Without it the function crashes on load (`FUNCTION_INVOCATION_FAILED`) while the dev server works fine — that broke every brief until December 2026. `briefFieldIssues()` is the single source of validation truth: it returns one issue per offending field, the form renders those messages inline under the fields, and `validateBrief` collapses them into the coarse error the API returns (`required` → `tooLong` → `format` → `invalid`, the order the handler has always reported). Changing a rule means changing it once. Field length caps live in `MAX_LENGTHS` (100/200/500/3900 for name/email/links/message); the formatted MarkdownV2 message is also checked against Telegram's combined 4096-character payload limit, since per-field caps can sum past it once escaping adds backslashes. The form sets `noValidate` and renders its own errors — native validation bubbles point at one field at a time and vanish on click. The function reads `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` from `process.env` (server-side only, no `VITE_` prefix) and forwards the formatted brief to a Telegram chat via the Bot API.

### Styling Conventions

- Tailwind CSS v4 (configured via `@tailwindcss/vite` plugin, no `tailwind.config.js`); the theme lives in the `@theme` block at the top of `src/index.css`
- All custom classes are defined in `src/index.css` — layout/system (`.site-shell`, `.border-brutal`, `.border-brutal-thick`, `.btn-brutal`, `.btn-brutal-filled`, `.btn-brutal-primary`, `.btn-brutal-primary-invert`, `.label-mono`, `.heading-section`, `.section-quiet`, `.grid-line-v`, `.grid-line-h`, `.gsap-hidden`) plus component-scoped blocks (`.hero-*`, `.work-row` / `.work-list`, `.post-row`, `.post-grid`, `.offer-tier` / `.offer-arrow`, `.marquee-inner`, `.post-prose`, `.chip-scroll` — the blog filter and post-tag rows: one sideways-swiping line below `md`, wrapping from `md`; each caller sets its own edge bleed). The visual system is frozen — reuse these rather than adding new ones.

`.post-prose` is the one block that styles bare HTML tags, because MDX emits `<p>`/`<h2>`/`<ul>` directly and they cannot carry Tailwind strings. It keeps the site's black pull-quotes, 2px-bordered figures and mono `→` bullets, but is set for reading, not display, and no longer matches `CaseStudyFury.tsx`. `.post-grid` centres the article: one 42rem column, with the "On this page" list (`PostContents`, built from the body's `h2` ids) in a left track from `lg`. Blog titles keep their written case and small labels are sans at 14px, not `.label-mono`; `/blog` is one static newest post plus a plain list (`PostRow`). The carousel and generated covers were removed because they repeated each title and pushed the list down.

**One meta grey.** Small secondary text — dates, reading time, row numbers, captions, placeholders — is `#666` (5.74:1 on white) everywhere. The palette used to carry `#999` (2.85:1), `#bbb` (1.9:1) and `#767676` (4.54:1, no margin) alongside it; all three failed or scraped WCAG AA and are gone. On the black strips that grey inverts to `#b3b3b3` via `.label-mono-invert` — which must stay defined *after* `.label-mono`, since both are single classes and `src/index.css` loads after the Tailwind utilities, so source order is the only thing deciding the colour.

**Reading sizes.** `.post-prose` is IBM Plex Sans (`font-read`), 18px rising to 19px at `md`, line-height 1.65. The 16px floor documented under **Form Fields** is about iOS input zoom and does not apply to body copy. Prose also sets `text-wrap: pretty` on paragraphs and `balance` on headings to kill orphans. Interactive chips (tag links, filter buttons) are `min-h-11` (44px); the dense meta-bar chip is `min-h-6`, WCAG 2.2's 24px floor.

### Form Fields

Every control on the site uses one field system in `src/index.css`: a `.field` box wrapping a `.field-label` and a `.field-input` (plus `.field-select` for dropdowns, `.field-invalid` + `.field-error` for errors, and `.field-stack` to space a form's fields 8px apart). `Contact.tsx` renders this markup — the classes exist because seven copies of the same Tailwind string had already drifted.

Four rules in that block are load-bearing, not cosmetic:

- **The box owns the focus state, the control never does.** `.field:focus-within` draws an inset ring and fills `#f8f8f8`; `.field-input` explicitly sets `outline: none`. An outline on the input nests a black box inside the wrapper's black border, which is what made the old fields look broken. The global `input:focus-visible` rule above it is only for controls that are *not* in a `.field`.
- **The focus ring is `box-shadow: inset`, never a `border-width` change.** Growing a border on focus would shift every field below it down by a pixel.
- **`.field-input` is `font-size: 16px`.** Below 16px, iOS Safari zooms the whole page when a field takes focus.
- **`:-webkit-autofill` is overridden twice over** — an inset box-shadow *and* an absurd `transition-delay` — because either alone has a hole. The `prefers-reduced-motion` block re-asserts the delay with `!important`; its blanket `transition-duration: 0.01ms` would otherwise hand reduced-motion users Chrome's autofill background.
- Fonts: **Space Grotesk** (sans, body), **Space Mono** (mono, labels/buttons) and **IBM Plex Sans** (`font-read`, blog reading text only) — loaded via Google Fonts in `index.html`
- Color palette: near-black `#0a0a0a` on white `#ffffff`

### Homepage Sections

`src/pages/Home.tsx` composes `MarqueeBar`, `SelectedWork` (+ `ProjectRow`), `OfferTiers`, `ProcessSteps`, and `ToolPromo`. The copy for the offer tiers, process steps and tool promo is hardcoded in those components (not Supabase) — they are positioning, not content. `ToolPromo` sends UTM-tagged traffic to PromptStation, a separate codebase.

### Path Alias

`@/` resolves to `src/` (configured in `vite.config.ts` and `tsconfig.json`). `tsconfig.json` type-checks `src`, `api`, and `vite.config.ts` with `strict`, `noUnusedLocals` and `noUnusedParameters` on — an unused import fails the build, not just the lint.

## Environment Variables

```
VITE_SUPABASE_URL=          # client-side, safe to expose
VITE_SUPABASE_ANON_KEY=     # client-side, safe to expose

TELEGRAM_BOT_TOKEN=         # server-side only — never use VITE_ prefix
TELEGRAM_CHAT_ID=           # server-side only — never use VITE_ prefix
```

Copy `.env.example` → `.env`. The SQL schema to bootstrap the database is embedded as a comment block in `src/lib/supabase.ts`. Supabase RLS is configured to allow public reads and authenticated-only writes — the anon key cannot mutate data.

## Static Files (`public/`)

- `favicon.svg` — "AG" SVG favicon
- `robots.txt` — allows everything, references sitemap
- `llms.txt` — plain-text profile summary for AI crawlers (no JS required to read); must stay consistent with the data actually rendered by `src/hooks/useSupabaseData.ts`'s fallback arrays. The `## Writing` section is spliced in at build time from the post list — everything above it is hand-written.
- **`sitemap.xml` and `rss.xml` are generated into `dist/`** by `scripts/generate-feeds.mjs`, not kept here. `public/sitemap.xml` was deleted: a hand-written URL list stops matching the site the first time someone forgets a line, which is the failure the whole prerender pipeline exists to prevent. `lastmod` for the fixed pages lives in `src/data/routeMeta.json` beside that route's title; posts use their frontmatter date; archives inherit the newest post they contain.
- `hero-portrait.webp` / `hero-portrait-sm.webp` — the LCP image pair preloaded via `routeMeta.json`
- `covers/`, `case-studies/fury-casino/` — case study imagery and video
- `blog/<slug>/cover.jpg` — post covers, 1600×900 JPG (it doubles as the link-share image, and WebP support there is uneven), referenced by the `cover` frontmatter field. Style: flat colour, thick black outlines, real product screens where they exist, and almost no text — never the post title

## Stale Docs

`.claude/skills/verify/SKILL.md` was refreshed with the blog build. `STRUCTURE.md` predates the current architecture (it lists a `ProjectCard.tsx` that no longer exists). Trust this file over it; fix it if you touch it.
