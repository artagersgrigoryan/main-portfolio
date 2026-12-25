import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import PostAuthor from '../components/blog/PostAuthor';
import PostContents from '../components/blog/PostContents';
import PostMeta from '../components/blog/PostMeta';
import PostShare from '../components/blog/PostShare';
import { mdxComponents, type PostHeading } from '../components/blog/mdx';
import { useDocumentMeta } from '../hooks/usePageMeta';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { trackEvent } from '../lib/analytics';
import { getPost, relatedPosts } from '../lib/blog';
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

/** Mounts with the lazy body, so its effect runs once the headings exist. */
function BodyReady({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [onReady]);
  return null;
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

  const articleRef = useRef<HTMLElement>(null);
  const [headings, setHeadings] = useState<PostHeading[]>([]);
  const readHeadings = useCallback(() => {
    const found = articleRef.current?.querySelectorAll('h2[id]') ?? [];
    setHeadings(Array.from(found, (h) => ({ id: h.id, text: h.textContent ?? '' })));
  }, []);

  const footerRef = useScrollReveal<HTMLDivElement>({ y: 32, duration: 0.7 });
  const related = relatedPosts(post);

  return (
    <main className="pt-14">
      <section className="site-shell border-b-2 border-[#0a0a0a]">
        <div className="px-6 border-b-2 border-[#0a0a0a]">
          <Link to="/blog" className="font-read text-base font-semibold inline-flex items-center min-h-12 hover:underline">
            ← All posts
          </Link>
        </div>

        {/* The header sits on the article's own column, so the title, the intro
            and the first paragraph share one left edge. */}
        <div className="post-grid px-6 pt-10 pb-10 md:pt-16 md:pb-12">
          <div className="post-grid-main">
            <PostMeta post={post} />
            <h1 className="mt-4 text-[clamp(2.125rem,4.5vw,3.5rem)] font-bold leading-[1.08] tracking-tight [text-wrap:balance]">
              {post.title}
            </h1>
            <p className="mt-5 font-read text-xl md:text-[1.375rem] text-[#444] leading-normal">
              {post.description}
            </p>
          </div>
        </div>

        {post.cover && (
          <div className="post-grid px-6 pb-10 md:pb-12">
            {/* The LCP image on this page. prerender.mjs emits a preload for it
                from the same frontmatter, so it is already in flight. */}
            <img
              src={post.cover}
              alt={post.coverAlt ?? ''}
              fetchPriority="high"
              decoding="async"
              width={1600}
              height={900}
              className="post-grid-main w-full h-auto border-2 border-[#0a0a0a]"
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
        <div className="post-grid px-6 py-10 md:py-14">
          <aside className="hidden lg:block">
            <PostContents headings={headings} />
          </aside>
          <article ref={articleRef} className="post-prose post-grid-main">
            <Suspense fallback={<p className="text-[#666]">Loading…</p>}>
              <Body components={mdxComponents} />
              <BodyReady onReady={readHeadings} />
            </Suspense>
          </article>
        </div>
      </section>

      <section className="site-shell border-b-2 border-[#0a0a0a]">
        <div ref={footerRef} className="post-grid px-6 py-10">
          <div className="post-grid-main space-y-8">
          {post.tags.length > 0 && (
            <div className="flex items-center gap-3">
              <span className="font-read text-sm text-[#666] mr-1 shrink-0">Topics</span>
              <div className="chip-scroll -mr-6 pr-6 min-w-0">
              {post.tags.map((tag, i) => (
                <Link
                  key={post.tagSlugs[i]}
                  to={`/blog/tag/${post.tagSlugs[i]}`}
                  className="font-read text-sm border-2 border-[#0a0a0a] px-4 min-h-11 inline-flex items-center hover:bg-[#0a0a0a] hover:text-white transition-colors"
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
        </div>
      </section>

      {related.length > 0 && (
        <section className="site-shell border-b-2 border-[#0a0a0a]">
          <div className="px-6 py-6 border-b-2 border-[#0a0a0a]">
            <h2 className="text-2xl font-bold tracking-tight">Keep reading</h2>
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
                <PostMeta post={other} />
                <h3 className="mt-3 text-xl font-bold tracking-tight leading-tight [text-wrap:balance] group-hover:underline decoration-2 underline-offset-4">
                  {other.title}
                </h3>
                <p className="mt-3 font-read text-base text-[#444] leading-relaxed">{other.description}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
