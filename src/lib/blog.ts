/**
 * Client-side reads of the blog manifest.
 *
 * Unlike case studies and work experience, posts are not in Supabase and are
 * never fetched — `src/data/blogPosts.json` is generated from the MDX
 * frontmatter at build time by `scripts/blog-manifest.mjs`, so everything here
 * is a synchronous read with no loading state to render around.
 *
 * If your editor reports this import as missing on a fresh clone, the manifest
 * has simply not been generated yet; `npm run dev` or `npm run build` writes it.
 */
import manifest from '../data/blogPosts.json';

export interface Post {
  slug: string;
  /** Always `/blog/${slug}` — precomputed so callers never build it by hand. */
  path: string;
  title: string;
  description: string;
  /** ISO day, `YYYY-MM-DD`. */
  date: string;
  category: string;
  categorySlug: string;
  tags: string[];
  /** Parallel to `tags`; `tagSlugs[i]` is the slug of `tags[i]`. */
  tagSlugs: string[];
  cover: string | null;
  coverAlt: string | null;
  draft: boolean;
  readingTime: number;
}

export interface Taxonomy {
  name: string;
  slug: string;
  count: number;
}

/**
 * The cast is deliberate. Left inferred, `resolveJsonModule` would type these
 * from whichever posts happen to exist on disk — `category` would narrow to the
 * literal categories currently published, and an empty blog would narrow it to
 * `never`. `RoutePath` sets that trap on purpose for routes; here it would be
 * an accident that breaks the build the first time a post is deleted.
 */
export const POSTS = manifest.posts as Post[];
export const CATEGORIES = manifest.categories as Taxonomy[];
export const TAGS = manifest.tags as Taxonomy[];

/** Posts are stored newest-first by the manifest generator. */
export function allPosts(): Post[] {
  return POSTS;
}

export function getPost(slug: string | undefined): Post | undefined {
  return slug ? POSTS.find((p) => p.slug === slug) : undefined;
}

export function postsByCategory(categorySlug: string): Post[] {
  return POSTS.filter((p) => p.categorySlug === categorySlug);
}

export function postsByTag(tagSlug: string): Post[] {
  return POSTS.filter((p) => p.tagSlugs.includes(tagSlug));
}

export function findCategory(slug: string | undefined): Taxonomy | undefined {
  return slug ? CATEGORIES.find((c) => c.slug === slug) : undefined;
}

export function findTag(slug: string | undefined): Taxonomy | undefined {
  return slug ? TAGS.find((t) => t.slug === slug) : undefined;
}

/**
 * Up to `limit` other posts, most-related first: shared tags outrank a shared
 * category, and ties fall back to recency (which the source order already gives).
 */
export function relatedPosts(post: Post, limit = 3): Post[] {
  return POSTS.filter((p) => p.slug !== post.slug)
    .map((p) => ({
      post: p,
      score: p.tagSlugs.filter((t) => post.tagSlugs.includes(t)).length * 2 + (p.categorySlug === post.categorySlug ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.post);
}

/** `2026-08-14` → `14 Aug 2026`. Fixed locale: the date must read the same for
 *  every visitor, and must match what the prerendered HTML already painted. */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d} ${months[m - 1]} ${y}`;
}
