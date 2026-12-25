import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blogRouteMeta, taxonomies, ORIGIN, SITE } from './_blog.mjs';

/**
 * Writes dist/sitemap.xml and dist/rss.xml, and adds the post list to
 * dist/llms.txt.
 *
 * These used to be hand-maintained files in public/. With posts arriving as
 * files, a hand-written sitemap is a list that silently stops matching the site
 * the first time someone forgets a line — the exact failure the prerender
 * pipeline exists to prevent. So the sitemap is generated from the same routes
 * that produced the HTML, and public/sitemap.xml is gone.
 *
 * `lastmod` for the fixed pages lives in src/data/routeMeta.json next to that
 * route's title and description; posts use their frontmatter date.
 */

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

const routeMeta = JSON.parse(readFileSync(join(ROOT, 'src/data/routeMeta.json'), 'utf8'));
const { posts } = JSON.parse(readFileSync(join(ROOT, 'src/data/blogPosts.json'), 'utf8'));
const blogRoutes = blogRouteMeta(posts);

const BUILD_DAY = new Date().toISOString().slice(0, 10);

const xmlEscape = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** RFC 822, which is what RSS wants — not ISO. Noon UTC so a timezone shift
 *  either way cannot move a post to the day before it was published. */
const rfc822 = (day) => new Date(`${day}T12:00:00Z`).toUTCString();

// ─── sitemap.xml ──────────────────────────────────────────────────────────────

function sitemap() {
  const entries = [];

  for (const [path, meta] of Object.entries(routeMeta)) {
    // The 404 shell is a real file so unknown URLs get correct metadata, but it
    // carries noindex — inviting a crawler to it would argue with that.
    if (path === '/404') continue;
    entries.push({ path, lastmod: meta.lastmod ?? BUILD_DAY });
  }

  for (const post of posts) entries.push({ path: post.path, lastmod: post.date });

  // Archives change whenever a post joins them, so they inherit the newest
  // post they contain rather than claiming the build date.
  const { categories, tags } = taxonomies(posts);
  const newestIn = (predicate) => posts.filter(predicate).map((p) => p.date).sort().pop() ?? BUILD_DAY;
  for (const c of categories) {
    entries.push({ path: `/blog/category/${c.slug}`, lastmod: newestIn((p) => p.categorySlug === c.slug) });
  }
  for (const t of tags) {
    entries.push({ path: `/blog/tag/${t.slug}`, lastmod: newestIn((p) => p.tagSlugs.includes(t.slug)) });
  }

  const urls = entries
    .map(({ path, lastmod }) => {
      const loc = path === '/' ? `${ORIGIN}/` : `${ORIGIN}${path}`;
      return `  <url><loc>${xmlEscape(loc)}</loc><lastmod>${lastmod}</lastmod></url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

// ─── rss.xml ──────────────────────────────────────────────────────────────────

/* Descriptions, not full text. A full-text feed would mean compiling every MDX
   body to HTML in this script — a second renderer that could disagree with the
   one the site uses. The description is the same one the post page shows. */
function rss() {
  const items = posts
    .map((post) => {
      const url = `${ORIGIN}${post.path}`;
      const categories = [post.category, ...post.tags]
        .map((c) => `      <category>${xmlEscape(c)}</category>`)
        .join('\n');
      return [
        '    <item>',
        `      <title>${xmlEscape(post.title)}</title>`,
        `      <link>${url}</link>`,
        `      <guid isPermaLink="true">${url}</guid>`,
        `      <pubDate>${rfc822(post.date)}</pubDate>`,
        `      <description>${xmlEscape(post.description)}</description>`,
        categories,
        '    </item>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  const latest = posts[0]?.date ?? BUILD_DAY;

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${xmlEscape(SITE.blogTitle)}</title>`,
    `    <link>${ORIGIN}/blog</link>`,
    `    <description>${xmlEscape(routeMeta['/blog'].description)}</description>`,
    `    <language>${SITE.language}</language>`,
    `    <lastBuildDate>${rfc822(latest)}</lastBuildDate>`,
    `    <atom:link href="${ORIGIN}/rss.xml" rel="self" type="application/rss+xml" />`,
    items,
    '  </channel>',
    '</rss>',
    '',
  ]
    .filter((line) => line !== '')
    .join('\n');
}

// ─── llms.txt ─────────────────────────────────────────────────────────────────

/**
 * Splices a generated `## Writing` section into the hand-written llms.txt,
 * ahead of `## Optional` (which the format expects to come last). The prose
 * above it stays hand-written — only the post list is derived.
 */
function llmsTxt(source) {
  if (!posts.length) return source;

  const section = [
    '## Writing',
    '',
    ...posts.map((p) => `- [${p.title}](${ORIGIN}${p.path}): ${p.description} Filed under ${p.category}; ${p.readingTime} min read; published ${p.date}.`),
    '',
  ].join('\n');

  const marker = '## Optional';
  if (!source.includes(marker)) return `${source.trimEnd()}\n\n${section}`;
  return source.replace(marker, `${section}\n${marker}`);
}

// ─── Write ────────────────────────────────────────────────────────────────────

writeFileSync(join(DIST, 'sitemap.xml'), sitemap());
writeFileSync(join(DIST, 'rss.xml'), rss());

const llmsPath = join(DIST, 'llms.txt');
if (existsSync(llmsPath)) writeFileSync(llmsPath, llmsTxt(readFileSync(llmsPath, 'utf8')));

const urlCount = sitemap().match(/<url>/g)?.length ?? 0;
console.log(
  `feeds: sitemap.xml (${urlCount} urls), rss.xml (${posts.length} items), llms.txt (+${posts.length} posts)` +
    `\n  blog routes in sitemap: ${Object.keys(blogRoutes).length}`
);
