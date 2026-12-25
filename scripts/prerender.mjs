import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blogRouteMeta, ORIGIN, SITE } from './_blog.mjs';

/**
 * Writes one static HTML file per route into dist/.
 *
 * The problem this solves: Vercel rewrites every path to index.html, so before
 * JavaScript runs, /hire and /about were byte-identical to the homepage —
 * same <title>, same description, same canonical pointing at "/". Googlebot
 * renders JS and recovers. Bing, LinkedIn, Slack, X and most LLM crawlers do
 * not, so every page of this site looked like the homepage to all of them.
 *
 * Each generated file carries that route's real title, description, canonical
 * and Open Graph tags in the static HTML. The body still renders client-side —
 * this buys correct metadata for every crawler, not prerendered body copy,
 * which would need a headless browser in the build.
 *
 * Copy comes from two places that cannot disagree with what the app renders:
 * src/data/routeMeta.json for the fixed routes (the same file usePageMeta
 * reads), and the MDX frontmatter via src/data/blogPosts.json for the blog.
 * A blog URL absent from here gets no file, and vercel.json's catch-all serves
 * it the 404 shell — so this list IS the set of real URLs.
 */

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

const routeMeta = JSON.parse(readFileSync(join(ROOT, 'src/data/routeMeta.json'), 'utf8'));
const { posts } = JSON.parse(readFileSync(join(ROOT, 'src/data/blogPosts.json'), 'utf8'));
const shell = readFileSync(join(DIST, 'index.html'), 'utf8');

/** Hand-written fixed routes first, generated blog routes after. */
export const routes = { ...routeMeta, ...blogRouteMeta(posts) };

const PERSON_ID = `${ORIGIN}/#person`;

const escape = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const absolute = (p) => (/^https?:\/\//.test(p) ? p : `${ORIGIN}${p}`);

/** Replaces a tag's content/href in place; appends before </head> if absent. */
function setTag(html, pattern, replacement) {
  return pattern.test(html)
    ? html.replace(pattern, replacement)
    : html.replace('</head>', `    ${replacement}\n  </head>`);
}

function append(html, block) {
  return html.replace('</head>', `    ${block}\n  </head>`);
}

/**
 * The per-route structured data, added alongside (not replacing) the Person +
 * WebSite @graph already in index.html. Blog routes, the case study and
 * /about get one; /, /contact, /hire and /404 carry only the shared graph.
 */
function structuredData(path, meta, url) {
  const crumb = (items) => ({
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: `${ORIGIN}${item.path}`,
    })),
  });

  if (meta.article) {
    return [
      {
        '@type': 'BlogPosting',
        '@id': `${url}#post`,
        headline: meta.article.headline,
        description: meta.description,
        datePublished: meta.article.datePublished,
        dateModified: meta.article.datePublished,
        articleSection: meta.article.category,
        keywords: meta.article.tags.join(', '),
        wordCount: meta.article.readingTime * 200,
        inLanguage: SITE.language,
        author: { '@id': PERSON_ID },
        publisher: { '@id': PERSON_ID },
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        ...(meta.ogImage ? { image: absolute(meta.ogImage) } : {}),
      },
      crumb([
        { name: 'Home', path: '/' },
        { name: 'Writing', path: '/blog' },
        { name: meta.article.headline, path },
      ]),
    ];
  }

  if (meta.collection) {
    return [
      {
        '@type': 'CollectionPage',
        '@id': `${url}#collection`,
        name: meta.collection.name,
        description: meta.description,
        isPartOf: { '@id': `${ORIGIN}/blog#blog` },
      },
      crumb([
        { name: 'Home', path: '/' },
        { name: 'Writing', path: '/blog' },
        { name: meta.collection.name, path },
      ]),
    ];
  }

  // Case studies: a CreativeWork credited to the Person, so the work is
  // attributable to its author rather than being an anonymous page.
  if (meta.caseStudy) {
    return [
      {
        '@type': 'CreativeWork',
        '@id': `${url}#work`,
        name: meta.caseStudy.name,
        headline: meta.title,
        description: meta.description,
        about: meta.caseStudy.about,
        image: absolute(meta.caseStudy.image),
        dateModified: meta.lastmod,
        inLanguage: SITE.language,
        author: { '@id': PERSON_ID },
        creator: { '@id': PERSON_ID },
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      },
      crumb([
        { name: 'Home', path: '/' },
        { name: meta.caseStudy.name, path },
      ]),
    ];
  }

  // The about page is the Person's profile — the type Google reads for
  // "who is this" panels.
  if (path === '/about') {
    return [
      {
        '@type': 'ProfilePage',
        '@id': `${url}#profile`,
        url,
        name: meta.title,
        description: meta.description,
        dateModified: meta.lastmod,
        mainEntity: { '@id': PERSON_ID },
      },
    ];
  }

  if (path === '/blog') {
    return [
      {
        '@type': 'Blog',
        '@id': `${url}#blog`,
        name: SITE.blogTitle,
        description: meta.description,
        inLanguage: SITE.language,
        author: { '@id': PERSON_ID },
        publisher: { '@id': PERSON_ID },
        blogPost: posts.map((p) => ({
          '@type': 'BlogPosting',
          '@id': `${ORIGIN}${p.path}#post`,
          headline: p.title,
          datePublished: p.date,
          url: `${ORIGIN}${p.path}`,
        })),
      },
      crumb([
        { name: 'Home', path: '/' },
        { name: 'Writing', path: '/blog' },
      ]),
    ];
  }

  return null;
}

function render(path, meta) {
  const { title, description, preloadImage, ogImage, ogImageAlt, ogType, publishedAt } = meta;
  const url = path === '/' ? `${ORIGIN}/` : `${ORIGIN}${path}`;
  const t = escape(title);
  const d = escape(description);

  let html = shell;
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${t}</title>`);
  html = setTag(html, /<meta name="description"[^>]*>/, `<meta name="description" content="${d}" />`);
  html = setTag(html, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${url}" />`);
  html = setTag(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${t}" />`);
  html = setTag(html, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${d}" />`);
  html = setTag(html, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${url}" />`);
  html = setTag(html, /<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${t}" />`);
  html = setTag(html, /<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${d}" />`);

  // Articles declare themselves as such and carry their own card image. Without
  // this every post would share the site-wide og-image.png, so a shared link
  // would look identical whichever post it pointed at.
  if (ogType) {
    html = setTag(html, /<meta property="og:type"[^>]*>/, `<meta property="og:type" content="${escape(ogType)}" />`);
  }
  if (ogImage) {
    const img = absolute(ogImage);
    html = setTag(html, /<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${escape(img)}" />`);
    html = setTag(html, /<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${escape(img)}" />`);
  }
  if (ogImageAlt) {
    html = append(html, `<meta property="og:image:alt" content="${escape(ogImageAlt)}" />`);
  }
  if (publishedAt) {
    html = append(html, `<meta property="article:published_time" content="${escape(publishedAt)}" />`);
  }

  // The LCP image, started at parse time. Without this the browser cannot even
  // begin the download until React has booted and created the <img> — 2.8s of
  // pure Load Delay on throttled mobile, and the reason fetchpriority on the
  // element alone did nothing: you cannot prioritise a node that isn't there.
  if (preloadImage) {
    const { href, srcset, sizes } = preloadImage;
    // Blog covers are a single file, not a srcset pair like the hero portrait.
    const responsive = srcset ? ` imagesrcset="${srcset}" imagesizes="${sizes}"` : '';
    html = append(html, `<link rel="preload" as="image" href="${href}"${responsive} fetchpriority="high" />`);
  }

  const graph = structuredData(path, meta, url);
  if (graph) {
    html = append(
      html,
      `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })}</script>`
    );
  }

  // A 404 must never be indexed, whatever else it says.
  if (path === '/404') {
    html = setTag(html, /<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex, nofollow" />');
  }
  return html;
}

let written = 0;
for (const [path, meta] of Object.entries(routes)) {
  const html = render(path, meta);

  // "/" is dist/index.html; "/hire" is dist/hire/index.html, which Vercel
  // serves for /hire before any rewrite is considered. Nested blog paths need
  // no special handling — slice(1) plus a recursive mkdir already covers them.
  const out = path === '/' ? join(DIST, 'index.html') : join(DIST, path.slice(1), 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  written++;
  console.log(`  ${path.padEnd(44)} -> ${out.replace(DIST, 'dist')}  (${(html.length / 1024).toFixed(0)} KB)`);
}
console.log(`prerendered ${written} routes (${Object.keys(routeMeta).length} fixed, ${written - Object.keys(routeMeta).length} blog)`);
