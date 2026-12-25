import { Link } from 'react-router-dom';
import type { Post } from '../../lib/blog';
import PostMeta from './PostMeta';

/**
 * One line of the writing list: title first, then what it is about, then the
 * small print. Titles keep their written case — a list of sentences in capitals
 * has to be deciphered rather than scanned.
 */
export default function PostRow({ post }: { post: Post }) {
  return (
    <Link
      to={post.path}
      className="post-row group flex flex-col-reverse md:flex-row md:items-start gap-5 md:gap-10 px-6 py-8 md:py-10 border-b-2 border-[#0a0a0a] last:border-b-0"
    >
      <div className="flex-1 min-w-0">
        <h2 className="max-w-3xl text-2xl md:text-3xl font-bold leading-[1.2] tracking-tight [text-wrap:balance] group-hover:underline decoration-2 underline-offset-4">
          {post.title}
        </h2>
        <p className="mt-3 max-w-2xl font-read text-base md:text-lg text-[#333] leading-relaxed">
          {post.description}
        </p>
        <PostMeta post={post} className="mt-4 text-[#666]" />
      </div>

      {post.cover ? (
        <img
          src={post.cover}
          alt={post.coverAlt ?? ''}
          width={1600}
          height={900}
          loading="lazy"
          decoding="async"
          className="w-full h-auto md:w-72 lg:w-96 shrink-0 border-2 border-[#0a0a0a]"
        />
      ) : (
        <span
          aria-hidden="true"
          className="hidden md:block text-2xl leading-[1.4] transition-transform duration-300 group-hover:translate-x-1"
        >
          →
        </span>
      )}
    </Link>
  );
}
