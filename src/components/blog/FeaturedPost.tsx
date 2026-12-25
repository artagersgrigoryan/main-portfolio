import { Link } from 'react-router-dom';
import type { Post } from '../../lib/blog';
import PostMeta from './PostMeta';

/**
 * The newest post, on the black strip at the top of /blog.
 *
 * One post, standing still. It replaced a rotating carousel that printed every
 * title twice and changed the text while someone was reading it.
 */
export default function FeaturedPost({ post }: { post: Post }) {
  return (
    <Link to={post.path} className="group grid gap-6 lg:grid-cols-2 lg:items-center lg:gap-12 bg-[#0a0a0a] text-white px-6 py-6 md:py-10">
      {post.cover && (
        <img
          src={post.cover}
          alt={post.coverAlt ?? ''}
          width={1600}
          height={900}
          fetchPriority="high"
          decoding="async"
          className="w-full h-auto lg:order-last"
        />
      )}
      <div>
      <PostMeta post={post} className="text-[#b3b3b3]" />
      <h2 className="mt-4 max-w-3xl text-[clamp(1.75rem,4vw,3rem)] font-bold leading-[1.1] tracking-tight [text-wrap:balance] group-hover:underline decoration-2 underline-offset-4">
        {post.title}
      </h2>
      <p className="mt-4 max-w-2xl font-read text-lg text-white/80 leading-relaxed">{post.description}</p>
      <span className="mt-6 inline-block font-read text-base font-semibold">Read the post →</span>
      </div>
    </Link>
  );
}
