import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Post } from '../../lib/blog';
import { formatDate } from '../../lib/blog';
import PostCover from './PostCover';

const INTERVAL_MS = 7000;

/**
 * The featured strip at the top of /blog: the newest posts, one at a time,
 * cover on the left and the title on the right, with dots to switch.
 *
 * It always starts on the newest post, so the prerendered HTML and the first
 * client render agree. Auto-advance pauses while the strip is hovered or has
 * focus, and never runs for reduced-motion users.
 */
export default function FeaturedPosts({ posts }: { posts: Post[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || posts.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % posts.length), INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [paused, posts.length]);

  const post = posts[index];
  if (!post) return null;

  return (
    <div
      className="bg-[#0a0a0a] text-white p-4 md:p-6 lg:p-8"
      aria-roledescription="carousel"
      aria-label="Featured posts"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="grid gap-6 md:gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12">
        <Link to={post.path} tabIndex={-1} aria-hidden="true" className="block">
          <PostCover post={post} size="lg" />
        </Link>

        <div className="flex flex-col py-1 lg:py-2" aria-live={paused ? 'polite' : 'off'}>
          <div className="flex flex-wrap items-center gap-x-2 font-mono text-[11px] uppercase tracking-widest label-mono-invert">
            <span>{post.category}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={post.date}>{formatDate(post.date)}</time>
          </div>

          <h2 className="mt-4 text-[clamp(1.75rem,3.6vw,3.25rem)] font-bold uppercase leading-[0.95] tracking-tight [text-wrap:balance]">
            {post.title}
          </h2>

          <p className="mt-5 max-w-md text-sm md:text-base text-white/70 leading-relaxed font-light">
            {post.description}
          </p>

          <Link
            to={post.path}
            className="group mt-6 inline-flex items-center gap-2 self-start font-mono text-xs uppercase tracking-widest min-h-11"
          >
            Read
            <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
          </Link>

          {posts.length > 1 && (
            <div className="mt-auto pt-8 flex items-center gap-1">
              {posts.map((p, i) => (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Show post ${i + 1} of ${posts.length}: ${p.title}`}
                  aria-current={i === index}
                  className="group/dot inline-flex items-center justify-center min-h-6 min-w-6 px-1"
                >
                  <span
                    className={`block h-2 transition-all duration-300 ${
                      i === index ? 'w-10 bg-white' : 'w-2 bg-white/40 group-hover/dot:bg-white/70'
                    }`}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
