import { describe, it, expect } from 'vitest';
import {
  slugify,
  parseFilename,
  normalizeDate,
  readingTime,
  postIssues,
  collectPosts,
  taxonomies,
  blogRouteMeta,
  CATEGORIES,
} from './_blog.mjs';

/** A minimal valid file, so each test can vary exactly one thing. */
function file(filename, front = {}, body = 'Some body copy that is long enough.') {
  const data = {
    title: 'A Post',
    description: 'A description of the post.',
    date: '2026-09-04',
    category: 'Craft',
    ...front,
  };
  const yaml = Object.entries(data)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`)
    .join('\n');
  return { filename, raw: `---\n${yaml}\n---\n\n${body}\n` };
}

describe('slugify', () => {
  it('lowercases and kebabs', () => {
    expect(slugify('Case Notes')).toBe('case-notes');
    expect(slugify('Data Viz & Charts')).toBe('data-viz-charts');
  });

  it('strips diacritics rather than dropping the letter', () => {
    expect(slugify('Café Résumé')).toBe('cafe-resume');
  });

  it('trims leading and trailing separators', () => {
    expect(slugify('  —Web3—  ')).toBe('web3');
  });

  it('returns empty for input with nothing slug-able', () => {
    expect(slugify('→ ///')).toBe('');
  });
});

describe('parseFilename', () => {
  it('drops .mdx and .md', () => {
    expect(parseFilename('my-post.mdx')).toEqual({ slug: 'my-post', draft: false });
    expect(parseFilename('my-post.md')).toEqual({ slug: 'my-post', draft: false });
  });

  it('treats a leading underscore as draft and strips it from the slug', () => {
    expect(parseFilename('_my-post.mdx')).toEqual({ slug: 'my-post', draft: true });
  });

  it('gives a draft the slug it will publish under, so promoting is a rename', () => {
    expect(parseFilename('_my-post.mdx').slug).toBe(parseFilename('my-post.mdx').slug);
  });
});

describe('normalizeDate', () => {
  it('accepts a YAML Date object', () => {
    expect(normalizeDate(new Date('2026-09-04T00:00:00Z'))).toBe('2026-09-04');
  });

  it('accepts a quoted ISO day', () => {
    expect(normalizeDate('2026-09-04')).toBe('2026-09-04');
  });

  it('rejects anything else', () => {
    expect(normalizeDate('Sept 4 2026')).toBeNull();
    expect(normalizeDate('2026-9-4')).toBeNull();
    expect(normalizeDate(20260904)).toBeNull();
    expect(normalizeDate(new Date('nonsense'))).toBeNull();
  });
});

describe('readingTime', () => {
  it('is at least one minute', () => {
    expect(readingTime('short')).toBe(1);
  });

  it('scales with word count', () => {
    expect(readingTime('word '.repeat(1000))).toBe(5);
  });

  it('does not count fenced code at prose speed', () => {
    const code = '```js\n' + 'const x = 1;\n'.repeat(500) + '```';
    expect(readingTime(code)).toBe(1);
  });
});

describe('postIssues', () => {
  const ok = { title: 'T', description: 'D', date: '2026-09-04', category: 'Craft' };
  const check = (slug, data, body = 'Body.') => postIssues({ slug, data, body });

  it('passes a complete post', () => {
    expect(check('my-post', ok)).toEqual([]);
  });

  it('requires title, description, date and category', () => {
    const issues = check('my-post', {});
    expect(issues).toHaveLength(4);
    expect(issues.join(' ')).toContain('title is required');
    expect(issues.join(' ')).toContain('description is required');
    expect(issues.join(' ')).toContain('date is required');
    expect(issues.join(' ')).toContain('category is required');
  });

  it('rejects a category outside the closed list', () => {
    const issues = check('my-post', { ...ok, category: 'Musings' });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain('Musings');
    expect(issues[0]).toContain(CATEGORIES[0]);
  });

  it('rejects a non-kebab slug', () => {
    expect(check('My_Post', ok)[0]).toContain('kebab-case');
  });

  it('rejects a slug that would collide with an archive route', () => {
    expect(check('tag', ok)[0]).toContain('reserved');
    expect(check('category', ok)[0]).toContain('reserved');
  });

  it('requires coverAlt whenever cover is set', () => {
    const issues = check('my-post', { ...ok, cover: '/blog/my-post/cover.webp' });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain('coverAlt');
  });

  it('accepts cover with coverAlt', () => {
    expect(check('my-post', { ...ok, cover: '/blog/a/c.webp', coverAlt: 'A chart' })).toEqual([]);
  });

  it('requires cover to be root-relative', () => {
    const issues = check('my-post', { ...ok, cover: 'cover.webp', coverAlt: 'x' });
    expect(issues[0]).toContain('root-relative');
  });

  it('caps title and description length', () => {
    expect(check('my-post', { ...ok, title: 'x'.repeat(121) })[0]).toContain('max 120');
    expect(check('my-post', { ...ok, description: 'x'.repeat(201) })[0]).toContain('max 200');
  });

  it('rejects a non-list tags value', () => {
    expect(check('my-post', { ...ok, tags: 'design' })[0]).toContain('must be a list');
  });

  it('rejects an empty body', () => {
    expect(check('my-post', ok, '   ')[0]).toContain('body is empty');
  });

  it('points a leftover `draft` field at the filename convention', () => {
    expect(check('my-post', { ...ok, draft: true })[0]).toContain('underscore');
  });
});

describe('collectPosts', () => {
  it('returns posts newest first', () => {
    const { posts, issues } = collectPosts([
      file('older.mdx', { date: '2026-01-01' }),
      file('newer.mdx', { date: '2026-08-01' }),
    ]);
    expect(issues).toEqual([]);
    expect(posts.map((p) => p.slug)).toEqual(['newer', 'older']);
  });

  it('breaks a same-day tie by slug, not by directory order', () => {
    const { posts } = collectPosts([file('zebra.mdx'), file('apple.mdx')]);
    expect(posts.map((p) => p.slug)).toEqual(['apple', 'zebra']);
  });

  it('excludes drafts by default and includes them on request', () => {
    const files = [file('live.mdx'), file('_wip.mdx')];
    expect(collectPosts(files).posts.map((p) => p.slug)).toEqual(['live']);
    expect(collectPosts(files, { includeDrafts: true }).posts.map((p) => p.slug).sort()).toEqual(['live', 'wip']);
  });

  it('never emits a route for a draft, so its URL stays a real 404', () => {
    const { posts } = collectPosts([file('live.mdx'), file('_wip.mdx')]);
    expect(Object.keys(blogRouteMeta(posts))).not.toContain('/blog/wip');
  });

  it('reports a duplicate slug instead of silently keeping one', () => {
    const { posts, issues } = collectPosts([
      { filename: 'dupe.mdx', raw: file('dupe.mdx').raw },
      { filename: 'dupe.mdx', raw: file('dupe.mdx').raw },
    ]);
    expect(posts).toHaveLength(1);
    expect(issues[0]).toContain('already used');
  });

  it('reports a bad post by filename and keeps collecting the good ones', () => {
    const { posts, issues } = collectPosts([file('good.mdx'), file('bad.mdx', { category: 'Nope' })]);
    expect(posts.map((p) => p.slug)).toEqual(['good']);
    expect(issues).toHaveLength(1);
    expect(issues[0].startsWith('bad.mdx:')).toBe(true);
  });

  it('reports malformed YAML rather than throwing', () => {
    const { posts, issues } = collectPosts([{ filename: 'broken.mdx', raw: '---\ntitle: "unclosed\n---\nBody' }]);
    expect(posts).toEqual([]);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain('broken.mdx');
  });

  it('derives path, slugs and reading time', () => {
    const [post] = collectPosts([file('my-post.mdx', { tags: ['Data Viz', 'Dashboards'] })]).posts;
    expect(post.path).toBe('/blog/my-post');
    expect(post.categorySlug).toBe('craft');
    expect(post.tagSlugs).toEqual(['data-viz', 'dashboards']);
    expect(post.readingTime).toBeGreaterThanOrEqual(1);
    expect(post.cover).toBeNull();
  });
});

describe('taxonomies', () => {
  it('counts categories and tags, most-used first', () => {
    const { posts } = collectPosts([
      file('a.mdx', { category: 'Craft', tags: ['dashboards'] }),
      file('b.mdx', { category: 'Craft', tags: ['dashboards', 'web3'] }),
      file('c.mdx', { category: 'Industry', tags: ['web3'] }),
    ]);
    const { categories, tags } = taxonomies(posts);
    expect(categories).toEqual([
      { name: 'Craft', slug: 'craft', count: 2 },
      { name: 'Industry', slug: 'industry', count: 1 },
    ]);
    expect(tags.map((t) => t.slug)).toEqual(['dashboards', 'web3']);
    expect(tags[0].count).toBe(2);
  });

  it('lists nothing when there are no posts', () => {
    expect(taxonomies([])).toEqual({ categories: [], tags: [] });
  });
});

describe('blogRouteMeta', () => {
  const { posts } = collectPosts([
    file('a.mdx', { tags: ['Data Viz'], cover: '/blog/a/cover.webp', coverAlt: 'A chart' }),
    file('b.mdx', { category: 'Industry' }),
  ]);
  const routes = blogRouteMeta(posts);

  it('emits one route per post plus one per live taxonomy', () => {
    expect(Object.keys(routes).sort()).toEqual([
      '/blog/a',
      '/blog/b',
      '/blog/category/craft',
      '/blog/category/industry',
      '/blog/tag/data-viz',
    ]);
  });

  it('marks posts as articles with a published date', () => {
    expect(routes['/blog/a'].ogType).toBe('article');
    expect(routes['/blog/a'].publishedAt).toBe('2026-09-04');
    expect(routes['/blog/a'].title).toContain('Artagers Grigoryan');
  });

  it('turns a cover into a per-route OG image and an LCP preload', () => {
    expect(routes['/blog/a'].ogImage).toBe('/blog/a/cover.webp');
    expect(routes['/blog/a'].ogImageAlt).toBe('A chart');
    expect(routes['/blog/a'].preloadImage).toEqual({ href: '/blog/a/cover.webp' });
  });

  it('omits image keys entirely for a post with no cover', () => {
    expect(routes['/blog/b'].ogImage).toBeUndefined();
    expect(routes['/blog/b'].preloadImage).toBeUndefined();
  });

  it('gives every route a non-empty description', () => {
    for (const [path, meta] of Object.entries(routes)) {
      expect(meta.description, path).toBeTruthy();
    }
  });

  it('emits no archive routes when there are no posts', () => {
    expect(blogRouteMeta([])).toEqual({});
  });
});
