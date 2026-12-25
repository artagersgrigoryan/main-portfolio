import { Link } from 'react-router-dom';
import { trackEvent } from '../../lib/analytics';

/**
 * The byline that closes a post.
 *
 * It is the only CTA on a post page, and deliberately a single compact row: a
 * blog that ends every article with a sales block reads as content marketing.
 * Who wrote it, one line about them, and a way through — the whole site is the
 * pitch already.
 *
 * The avatar is `/author.webp`, a 320px square (8 KB). About.tsx still uses the
 * full-size `/profile.jpg` because it renders it large; loading a 1.7 MB source
 * for a 56px box would be most of a post page's weight.
 */
export default function PostAuthor() {
  return (
    <div className="border-2 border-[#0a0a0a] px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-4">
      <img
        src="/author.webp"
        alt="Artagers Grigoryan"
        width={56}
        height={56}
        loading="lazy"
        decoding="async"
        className="w-14 h-14 shrink-0 border-2 border-[#0a0a0a] object-cover"
      />

      <div className="flex-1 min-w-0">
        <p className="label-mono">Written by</p>
        <p className="mt-1 text-base font-bold uppercase tracking-tight">Artagers Grigoryan</p>
        <p className="mt-1 text-sm text-[#444] leading-snug font-light">
          Product designer for iGaming, Web3 and data-heavy platforms — who also ships the front-end.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Link
          to="/contact"
          className="btn-brutal-filled text-xs py-2 px-4"
          onClick={() => trackEvent('cta_start_project', { location: 'blog_post' })}
        >
          Start a project →
        </Link>
        <Link to="/about" className="btn-brutal text-xs py-2 px-4">
          About
        </Link>
      </div>
    </div>
  );
}
