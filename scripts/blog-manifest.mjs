/**
 * Generates `src/data/blogPosts.json` from the MDX files in `src/content/blog/`.
 *
 * The JSON is a build artifact, not source — it is gitignored, and regenerated
 * by `predev`, `prebuild`, and the dev-server watcher in `vite.config.ts`.
 * Committing it would recreate exactly the drift `src/hooks/usePageMeta.ts`
 * warns about: two hand-maintained descriptions of the same content, where the
 * one crawlers read is the one you never see.
 *
 *   node scripts/blog-manifest.mjs              # drafts included (dev)
 *   node scripts/blog-manifest.mjs --production # drafts excluded, fails on any issue
 */

import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collectPosts, taxonomies, BLOG_DIR } from './_blog.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src/data/blogPosts.json');

function readMdxFiles() {
  const dir = join(ROOT, BLOG_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /\.mdx?$/.test(f))
    .sort()
    .map((filename) => ({ filename, raw: readFileSync(join(dir, filename), 'utf8') }));
}

/**
 * @returns {{ manifest: object, issues: string[] }}
 */
export function buildManifest({ includeDrafts = true } = {}) {
  const { posts, issues } = collectPosts(readMdxFiles(), { includeDrafts });
  const { categories, tags } = taxonomies(posts);
  return { manifest: { posts, categories, tags }, issues };
}

export function writeManifest({ includeDrafts = true } = {}) {
  const { manifest, issues } = buildManifest({ includeDrafts });
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(manifest, null, 2) + '\n');
  return { manifest, issues };
}

// ─── CLI ──────────────────────────────────────────────────────────────────────

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const production = process.argv.includes('--production') || process.env.NODE_ENV === 'production';
  const { manifest, issues } = writeManifest({ includeDrafts: !production });

  if (issues.length) {
    console.error(`\n  ${issues.length} blog post problem${issues.length === 1 ? '' : 's'}:\n`);
    for (const issue of issues) console.error(`    ✗ ${issue}`);
    console.error('');
    /* Deliberately NOT fail-soft, unlike prerender-bodies.mjs. A post that fails
       validation is not written to the manifest, gets no static HTML, and is
       answered by the 404 shell — a silent unpublish. Better to stop the build. */
    if (production) process.exit(1);
    console.error('  (dev build — continuing without the posts above)\n');
  }

  const drafts = manifest.posts.filter((p) => p.draft).length;
  console.log(
    `blog manifest: ${manifest.posts.length} post${manifest.posts.length === 1 ? '' : 's'}` +
      (drafts ? ` (${drafts} draft)` : '') +
      `, ${manifest.categories.length} categories, ${manifest.tags.length} tags`
  );
}
