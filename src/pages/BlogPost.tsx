import { Suspense, lazy, useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import PostAuthor from '../components/blog/PostAuthor';
import PostShare from '../components/blog/PostShare';
import { mdxComponents } from '../components/blog/mdx';
import { useDocumentMeta } from '../hooks/usePageMeta';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { trackEvent } from '../lib/analytics';
import { formatDate, getPost, relatedPosts } from '../lib/blog';
import NotFound from './NotFound';

/**
 * Post bodies, one lazily-loaded chunk each.
 *
 * Deliberately NOT `{ eager: true }`: an eager glob puts every post into the
 * chunk that loads with the page, which is the same mistake App.tsx records
 * for CaseStudyFury. `scripts/prerender-bodies.mjs` waits for
 * networkidle before snapshotting, so the split does not cost the static HTML.
 *
 * Two globs, because a draft must not merely be unlinked — it must not be
 * compiled. `[!_]*` skips underscored files entirely, and `import.meta.env.DEV`
 * is replaced by the literal `false` in a production build, so Rollup drops the
 * second glob and every draft with it. Written as one glob plus a runtime
 * filter, the draft's full text would sit in dist/assets/ for anyone who looked.
 */
const bodies = {
  ...import.meta.glob('../content/blog/[!_]*.mdx'),
  ...(import.meta.env.DEV ? import.meta.glob('../content/blog/_*.mdx') : {}),
};

function loadBody(slug: string) {
  const entry = Object.entries(bodies).find(
    ([file]) => file.endsWith(`/${slug}.mdx`) || file.endsWith(`/_${slug}.mdx`)
  );
  return entry ? entry[1] : null;
}

export default function BlogPost() {
  const { slug } = useParams<{ slug: string }>();
  const post = getPost(slug);

  const Body = useMemo(() => {
    const loader = post ? loadBody(post.slug) : null;
    return loader ? lazy(loader as () => Promise<{ default: React.ComponentType<Record<string, unknown>> }>) : null;
  }, [post]);

  if (!post || !Body) return <NotFound />;
  return <Article post={post} Body={Body} />;
}

/**
 * Split out so the hooks below never run conditionally — `BlogPost` returns
 * early for an unknown slug, and hooks cannot live above an early return.
 */
function Article({
  post,
  Body,
}: {
  post: NonNullable<ReturnType<typeof getPost>>;
  Body: React.ComponentType<Record<string, unknown>>;
}) {
  useDocumentMeta({
    title: `${post.title} — Artagers Grigoryan`,
    description: post.description,
    path: post.path,
    image: post.cover,
    imageAlt: post.coverAlt,
    type: 'article',
    publishedTime: post.date,
  });

  useEffect(() => {
    trackEvent('blog_post_view', { post: post.slug, category: post.category });
  }, [post.slug, post.category]);

  const footerRef = useScrollReveal<HTMLDivElement>({ y: 32, duration: 0.7 });
  const related = relatedPosts(post);

  return (
    <main className="pt-14">
      <section className="site-shell border-b-2 border-[#0a0a0a]">
        {/* Two ends of one line — back link, category — so it never wraps on
            a phone. Four items in a wrapping row left "2 min read" stranded
            on a second line by itself; date and reading time now sit with
            the title they describe. */}
        <div className="px-6 py-4 border-b-2 border-[#0a0a0a] flex items-center justify-between gap-4">
          <Link to="/blog" className="label-mono hover:text-[#0a0a0a] shrink-0">
            ← Writing
          </Link>
          <Link
            to={`/blog/category/${post.categorySlug}`}
            className="font-mono text-[10px] uppercase tracking-widest border border-[#0a0a0a] px-2 min-h-6 inline-flex items-center whitespace-nowrap hover:bg-[#0a0a0a] hover:text-white transition-colors"
          >
            {post.category}
          </Link>
        </div>

        <div className="px-6 py-10">
          <p className="label-mono mb-5">
            <time dateTime={post.date}>{formatDate(post.date)}</time>
            <span aria-hidden="true"> · </span>
            {post.readingTime} min read
          </p>
          <h1 className="text-[clamp(2rem,5.5vw,4.5rem)] font-bold leading-[1.02] tracking-tight uppercase max-w-5xl">
            {post.title}
          </h1>
          <p className="mt-6 max-w-2xl text-base md:text-lg text-[#444] leading-relaxed font-light">
            {post.description}
          </p>
        </div>

        {post.cover && (
          <div className="px-6 pb-10">
            {/* The LCP image on this page. prerender.mjs emits a preload for it
                from the same frontmatter, so it is already in flight. */}
            <img
              src={post.cover}
              alt={post.coverAlt ?? ''}
              fetchPriority="high"
              decoding="async"
              className="w-full border-2 border-[#0a0a0a]"
            />
          </div>
        )}
      </section>

      {/* Fixed to the right edge of the viewport, so it follows the reader down
          the whole article. Rendered here rather than inside the <article> to
          keep it out of `.post-prose`, whose child rules would size it. */}
      <PostShare post={post} variant="rail" />

      <section className="site-shell border-b-2 border-[#0a0a0a]">
        {/* No reveal on the article body. Prose that fades in is prose the
            reader watches instead of reads. */}
        <article className="post-prose px-6 py-12">
          <Suspense fallback={<p className="text-[#666]">Loading…</p>}>
            <Body components={mdxComponents} />
          </Suspense>
        </article>
      </section>

      <section className="site-shell border-b-2 border-[#0a0a0a]">
        <div ref={footerRef} className="px-6 py-10 space-y-10">
          {post.tags.length > 0 && (
            <div className="flex items-center gap-3">
              <span className="label-mono mr-1 shrink-0">Tagged</span>
              <div className="chip-scroll -mr-6 pr-6 min-w-0">
              {post.tags.map((tag, i) => (
                <Link
                  key={post.tagSlugs[i]}
                  to={`/blog/tag/${post.tagSlugs[i]}`}
                  className="font-mono text-[11px] uppercase tracking-widest border-2 border-[#0a0a0a] px-4 min-h-11 inline-flex items-center hover:bg-[#0a0a0a] hover:text-white transition-colors"
                >
                  {tag}
                </Link>
              ))}
              </div>
            </div>
          )}

          {/* The rail is hidden below lg, where a floating strip would cover
              the text; this is the fallback, and hides itself at lg and up. */}
          <PostShare post={post} variant="row" />
          <PostAuthor />
        </div>
      </section>

      {related.length > 0 && (
        <section className="site-shell border-b-2 border-[#0a0a0a]">
          <div className="px-6 py-6 border-b-2 border-[#0a0a0a]">
            <h2 className="heading-section">Keep reading</h2>
          </div>
          <div className="flex flex-col md:flex-row">
            {related.map((other, i) => (
              <Link
                key={other.slug}
                to={other.path}
                className={`group flex-1 px-6 py-8 border-[#0a0a0a] ${
                  i < related.length - 1 ? 'border-b-2 md:border-b-0 md:border-r-2' : ''
                }`}
              >
                <p className="label-mono">{other.category}</p>
                <h3 className="mt-3 text-lg font-bold uppercase tracking-tight leading-tight transition-transform duration-500 ease-out md:group-hover:translate-x-1">
                  {other.title}
                </h3>
                <p className="mt-2 text-sm text-[#444] leading-relaxed font-light">{other.description}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
