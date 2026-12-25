/**
 * Blog content model — the single source of truth for what a post is.
 *
 * Everything downstream reads this: the manifest generator, both prerender
 * passes, the sitemap/RSS/llms.txt generator, and (via the generated JSON) the
 * client. The `_` prefix keeps it out of Vercel's function directory scanning,
 * matching `api/_brief.ts`, and the pure helpers here are unit-tested the same
 * way `briefFieldIssues()` is.
 *
 * The rule this file enforces: a post that cannot be described completely at
 * build time must fail the build. `scripts/prerender-bodies.mjs` is fail-soft
 * on purpose — a slow deploy beats a failed one — but content validation is
 * the opposite case. A post with a bad slug or a missing description does not
 * degrade; it silently becomes a URL that Vercel answers with the 404 shell,
 * and nothing anywhere reports it.
 */

import matter from 'gray-matter';

// ─── Site constants ───────────────────────────────────────────────────────────

/* The apex 308-redirects to www. Mirrors src/hooks/usePageMeta.ts:8 — that copy
   cannot be imported here (TS module, browser build), so if one changes both do. */
export const ORIGIN = 'https://www.artagers.design';

export const SITE = {
  author: 'Artagers Grigoryan',
  titleSuffix: 'Artagers Grigoryan',
  blogTitle: 'Writing — Artagers Grigoryan',
  language: 'en',
};

export const BLOG_DIR = 'src/content/blog';

/** One category per post. A closed list, so a typo is a build error rather than
 *  a new one-post archive page nobody meant to publish. */
export const CATEGORIES = ['Craft', 'Case Notes', 'Industry'];

/** Slugs that would collide with the archive routes, or with a future one. */
export const RESERVED_SLUGS = new Set(['category', 'tag', 'tags', 'page', 'rss', 'feed']);

const MAX = { title: 120, description: 200, tag: 40 };
const WORDS_PER_MINUTE = 200;

// ─── Primitives ───────────────────────────────────────────────────────────────

export function slugify(value) {
  return String(value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * `my-post.mdx` -> `my-post`; `_my-post.mdx` -> `my-post`, marked draft.
 *
 * Draft-ness is a filename convention rather than a frontmatter flag because a
 * flag cannot be seen by the bundler. `import.meta.glob` in BlogPost.tsx
 * matches `[!_]*.mdx`, so an underscored post's text is never compiled into a
 * chunk at all — with a `draft: true` field it shipped to dist/assets/ and was
 * readable by anyone who guessed the URL. The `_` prefix means the same thing
 * it means for `api/_brief.ts`: present in the repo, not served.
 */
export function parseFilename(filename) {
  const base = filename.replace(/\.mdx?$/, '');
  return base.startsWith('_') ? { slug: base.slice(1), draft: true } : { slug: base, draft: false };
}

/**
 * YAML gives us a Date for an unquoted `2026-09-04` and a string for a quoted
 * one. Both normalise to the same ISO day; anything else is rejected upstream.
 */
export function normalizeDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const d = new Date(`${value.trim()}T00:00:00Z`);
    if (!Number.isNaN(d.getTime())) return value.trim();
  }
  return null;
}

/** Prose minutes. Code fences and JSX tags are not read at prose speed, so they
 *  are stripped rather than counted. */
export function readingTime(body) {
  const prose = String(body)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*_`\-|]/g, ' ');
  const words = prose.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

// ─── Validation ───────────────────────────────────────────────────────────────

/**
 * Returns one message per problem, in the order a reader would fix them.
 * An empty array means the post is publishable.
 */
export function postIssues({ slug, data, body }) {
  const issues = [];
  const d = data || {};

  if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    issues.push(`slug "${slug}" must be lowercase-kebab-case (it comes from the filename)`);
  } else if (RESERVED_SLUGS.has(slug)) {
    issues.push(`slug "${slug}" is reserved — it would collide with a blog route`);
  }

  if (typeof d.title !== 'string' || !d.title.trim()) issues.push('title is required');
  else if (d.title.length > MAX.title) issues.push(`title is ${d.title.length} chars, max ${MAX.title}`);

  if (typeof d.description !== 'string' || !d.description.trim()) issues.push('description is required');
  else if (d.description.length > MAX.description) {
    issues.push(`description is ${d.description.length} chars, max ${MAX.description}`);
  }

  if (d.date === undefined || d.date === null) issues.push('date is required');
  else if (!normalizeDate(d.date)) issues.push(`date "${d.date}" must be YYYY-MM-DD`);

  if (typeof d.category !== 'string' || !d.category.trim()) issues.push('category is required');
  else if (!CATEGORIES.includes(d.category)) {
    issues.push(`category "${d.category}" is not one of: ${CATEGORIES.join(', ')}`);
  }

  if (d.tags !== undefined) {
    if (!Array.isArray(d.tags)) issues.push('tags must be a list');
    else {
      for (const tag of d.tags) {
        if (typeof tag !== 'string' || !tag.trim()) issues.push('tags must all be non-empty strings');
        else if (tag.length > MAX.tag) issues.push(`tag "${tag}" is longer than ${MAX.tag} chars`);
        else if (!slugify(tag)) issues.push(`tag "${tag}" has no slug-able characters`);
      }
    }
  }

  if (d.cover !== undefined) {
    if (typeof d.cover !== 'string' || !d.cover.startsWith('/')) {
      issues.push('cover must be a root-relative path, e.g. /blog/my-post/cover.webp');
    }
    if (typeof d.coverAlt !== 'string' || !d.coverAlt.trim()) {
      issues.push('coverAlt is required whenever cover is set');
    }
  }

  if (d.draft !== undefined) {
    issues.push('drafts are marked by an underscore filename prefix (_my-post.mdx), not a `draft` field');
  }

  if (!String(body || '').trim()) issues.push('post body is empty');

  return issues;
}

// ─── Collection ───────────────────────────────────────────────────────────────

function toPost({ slug, draft, data, body }) {
  const tags = (data.tags || []).map((t) => t.trim());
  return {
    slug,
    path: `/blog/${slug}`,
    title: data.title.trim(),
    description: data.description.trim(),
    date: normalizeDate(data.date),
    category: data.category,
    categorySlug: slugify(data.category),
    tags,
    tagSlugs: tags.map(slugify),
    cover: data.cover || null,
    coverAlt: data.coverAlt || null,
    draft,
    readingTime: readingTime(body),
  };
}

/**
 * @param files {{ filename: string, raw: string }[]}
 * @param includeDrafts {boolean} true in dev, false for a production build
 * @returns {{ posts: object[], issues: string[] }} posts newest first
 */
export function collectPosts(files, { includeDrafts = false } = {}) {
  const issues = [];
  const posts = [];
  const seen = new Map();

  for (const file of files) {
    const { slug, draft } = parseFilename(file.filename);

    let parsed;
    try {
      parsed = matter(file.raw);
    } catch (err) {
      issues.push(`${file.filename}: frontmatter is not valid YAML — ${err.message}`);
      continue;
    }

    const found = postIssues({ slug, data: parsed.data, body: parsed.content });
    if (found.length) {
      for (const issue of found) issues.push(`${file.filename}: ${issue}`);
      continue;
    }

    if (seen.has(slug)) {
      issues.push(`${file.filename}: slug "${slug}" is already used by ${seen.get(slug)}`);
      continue;
    }
    seen.set(slug, file.filename);

    posts.push(toPost({ slug, draft, data: parsed.data, body: parsed.content }));
  }

  const visible = includeDrafts ? posts : posts.filter((p) => !p.draft);

  // Newest first; slug breaks a same-day tie so the order never depends on
  // the filesystem's directory order.
  visible.sort((a, b) => (a.date === b.date ? a.slug.localeCompare(b.slug) : b.date.localeCompare(a.date)));

  return { posts: visible, issues };
}

// ─── Taxonomies ───────────────────────────────────────────────────────────────

function tally(entries) {
  const bySlug = new Map();
  for (const { name, slug } of entries) {
    const hit = bySlug.get(slug);
    if (hit) hit.count += 1;
    else bySlug.set(slug, { name, slug, count: 1 });
  }
  return [...bySlug.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Only taxonomies that actually have posts — an empty archive is a thin page. */
export function taxonomies(posts) {
  return {
    categories: tally(posts.map((p) => ({ name: p.category, slug: p.categorySlug }))),
    tags: tally(posts.flatMap((p) => p.tags.map((name, i) => ({ name, slug: p.tagSlugs[i] })))),
  };
}

// ─── Route generation ─────────────────────────────────────────────────────────

/**
 * Every blog URL that must exist as static HTML, in `routeMeta.json`'s shape
 * plus the extra keys the prerenderer needs for articles.
 *
 * A path missing from here gets no file in `dist/`, and vercel.json's catch-all
 * hands it `/404/index.html` with `noindex` — so this function's output is
 * exactly the set of blog URLs that are real.
 */
export function blogRouteMeta(posts) {
  const routes = {};
  const { categories, tags } = taxonomies(posts);

  for (const post of posts) {
    routes[post.path] = {
      title: `${post.title} — ${SITE.titleSuffix}`,
      description: post.description,
      ogType: 'article',
      publishedAt: post.date,
      ...(post.cover
        ? {
            ogImage: post.cover,
            ogImageAlt: post.coverAlt,
            // Reuses the hero-portrait preload mechanism in prerender.mjs — a
            // post cover is the same LCP problem.
            preloadImage: { href: post.cover },
          }
        : {}),
      article: {
        headline: post.title,
        datePublished: post.date,
        category: post.category,
        tags: post.tags,
        readingTime: post.readingTime,
      },
    };
  }

  for (const c of categories) {
    routes[`/blog/category/${c.slug}`] = {
      title: `${c.name} — Writing — ${SITE.titleSuffix}`,
      description: `Posts filed under ${c.name}. ${c.count} ${c.count === 1 ? 'post' : 'posts'} on design, build and the work in between.`,
      collection: { name: c.name, kind: 'category', count: c.count },
    };
  }

  for (const t of tags) {
    routes[`/blog/tag/${t.slug}`] = {
      title: `${t.name} — Writing — ${SITE.titleSuffix}`,
      description: `Posts tagged ${t.name}. ${t.count} ${t.count === 1 ? 'post' : 'posts'} from a product designer who ships.`,
      collection: { name: t.name, kind: 'tag', count: t.count },
    };
  }

  return routes;
}
