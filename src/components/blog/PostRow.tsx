import { Link } from 'react-router-dom';
import type { Post } from '../../lib/blog';
import { formatDate } from '../../lib/blog';

interface PostRowProps {
  post: Post;
  index: number;
}

/**
 * One line of the writing list.
 *
 * Follows ProjectRow's anatomy — zero-padded index, big uppercase title that
 * slides on group hover, right-aligned arrow — but not its machinery. The work
 * list's floating cover hit-tests the cursor and hides it; a reading list wants
 * a cover you can actually look at, so it sits inline in the row instead.
 */
export default function PostRow({ post, index }: PostRowProps) {
  return (
    <Link
      to={post.path}
      className="post-row group block px-6 py-8 lg:py-10 border-b-2 border-[#0a0a0a] last:border-b-0"
    >
      <div className="flex flex-col lg:flex-row lg:items-start gap-4 lg:gap-8">
        <span className="font-mono text-xs tracking-widest text-[#666] lg:w-12 shrink-0 lg:pt-2">
          {String(index + 1).padStart(2, '0')}
        </span>

        {post.cover && (
          <div className="lg:w-48 shrink-0 lg:order-last">
            <img
              src={post.cover}
              alt={post.coverAlt ?? ''}
              loading="lazy"
              decoding="async"
              className="w-full border-2 border-[#0a0a0a]"
            />
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-mono text-[10px] uppercase tracking-widest border border-current px-2 py-0.5">
              {post.category}
            </span>
            <time dateTime={post.date} className="font-mono text-[11px] uppercase tracking-widest text-[#666]">
              {formatDate(post.date)}
            </time>
            <span className="font-mono text-[11px] uppercase tracking-widest text-[#666]">
              {post.readingTime} min read
            </span>
          </div>

          <h3 className="mt-3 text-2xl lg:text-3xl xl:text-4xl font-bold uppercase leading-none tracking-tight transition-transform duration-500 ease-out lg:group-hover:translate-x-3">
            {post.title}
          </h3>

          <p className="mt-3 max-w-2xl text-sm text-[#444] leading-relaxed font-light">
            {post.description}
          </p>

          <span className="mt-4 inline-block font-mono text-[11px] uppercase tracking-widest transition-transform duration-500 ease-out lg:group-hover:translate-x-2">
            Read →
          </span>
        </div>
      </div>
    </Link>
  );
}
