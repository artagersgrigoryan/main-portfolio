import type { Post } from '../../lib/blog';
import { formatDate } from '../../lib/blog';

/** Category, date and reading time in one plain line. */
export default function PostMeta({ post, className = 'text-[#666]' }: { post: Post; className?: string }) {
  return (
    <p className={`font-read text-sm ${className}`}>
      {post.category}
      <span aria-hidden="true"> · </span>
      <time dateTime={post.date}>{formatDate(post.date)}</time>
      <span aria-hidden="true"> · </span>
      {post.readingTime} min read
    </p>
  );
}
