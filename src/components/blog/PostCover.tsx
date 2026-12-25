import type { Post } from '../../lib/blog';

interface PostCoverProps {
  post: Post;
  /** `lg` for the featured slot, `sm` for grid cards. */
  size?: 'lg' | 'sm';
}

/**
 * A post's cover. Uses the frontmatter `cover` image when there is one;
 * otherwise renders a typographic card from the post's own title and category,
 * so a post never needs artwork to look finished in the grid.
 *
 * The generated card is decorative — the title it repeats is rendered as real
 * text next to it — so it is hidden from assistive tech.
 */
export default function PostCover({ post, size = 'sm' }: PostCoverProps) {
  const lg = size === 'lg';

  if (post.cover) {
    return (
      <img
        src={post.cover}
        alt={post.coverAlt ?? ''}
        loading={lg ? 'eager' : 'lazy'}
        decoding="async"
        className="w-full aspect-[16/10] object-cover border-2 border-[#0a0a0a] bg-white"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`relative w-full aspect-[16/10] bg-white text-[#0a0a0a] border-2 border-[#0a0a0a] flex flex-col overflow-hidden ${
        lg ? 'p-6 md:p-10 pb-8 md:pb-12' : 'p-5 pb-7'
      }`}
    >
      <div className="flex items-center justify-between gap-4">
        <span className="flex items-baseline gap-2">
          <span className={`font-bold tracking-tight leading-none ${lg ? 'text-3xl md:text-5xl' : 'text-2xl'}`}>
            AG.
          </span>
          <span className={`font-mono uppercase tracking-widest ${lg ? 'text-xs md:text-sm' : 'text-[10px]'}`}>
            Artagers
          </span>
        </span>
        <span
          className={`font-mono uppercase tracking-widest border-2 border-[#0a0a0a] ${
            lg ? 'text-[10px] md:text-xs px-3 py-1' : 'text-[9px] px-2 py-0.5'
          }`}
        >
          Writing
        </span>
      </div>

      <p
        className={`my-auto font-bold uppercase leading-[0.95] tracking-tight [text-wrap:balance] ${
          lg ? 'text-2xl sm:text-3xl md:text-4xl xl:text-5xl' : 'text-lg sm:text-xl line-clamp-3'
        }`}
      >
        {post.title}
      </p>

      <div
        className={`flex items-center justify-between gap-4 font-mono uppercase tracking-widest ${
          lg ? 'text-[10px] md:text-xs' : 'text-[9px]'
        }`}
      >
        <span className="text-[#666]">{post.category}</span>
        <span>artagers.design</span>
      </div>

      <span className={`absolute inset-x-0 bottom-0 bg-[#0a0a0a] ${lg ? 'h-3' : 'h-2'}`} />
    </div>
  );
}
