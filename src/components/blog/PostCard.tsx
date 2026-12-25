import { Link } from 'react-router-dom';
import type { Post } from '../../lib/blog';
import { formatDate } from '../../lib/blog';
import PostCover from './PostCover';

/**
 * One tile of the /blog grid: cover on top, meta and title underneath.
 *
 * Carries `.post-row` so it inherits the list's dim-the-others hover from
 * `src/index.css` (and its focus ring) without a new class.
 */
export default function PostCard({ post }: { post: Post }) {
  return (
    <Link to={post.path} className="post-row post-card group flex flex-col border-2 border-[#0a0a0a] bg-white p-3">
      <PostCover post={post} />

      <div className="flex flex-col flex-1 px-2 pt-5 pb-3">
        <div className="flex flex-wrap items-center gap-x-2 font-mono text-[11px] uppercase tracking-widest text-[#666]">
          <time dateTime={post.date}>{formatDate(post.date)}</time>
          <span aria-hidden="true">·</span>
          <span>{post.readingTime} min read</span>
        </div>

        {/* The generated cover already shows the title; repeat it visibly only
            under a real cover image. Screen readers always get it here. */}
        <h3 className={`${post.cover ? '' : 'sr-only '}mt-3 text-xl font-bold uppercase leading-tight tracking-tight [text-wrap:balance]`}>
          {post.title}
        </h3>

        <p className="mt-3 text-sm text-[#444] leading-relaxed font-light line-clamp-3">{post.description}</p>

        <span className="mt-auto pt-5 inline-block font-mono text-[11px] uppercase tracking-widest transition-transform duration-500 ease-out lg:group-hover:translate-x-2">
          Read →
        </span>
      </div>
    </Link>
  );
}
