import { useState } from 'react';
import { Search } from 'lucide-react';
import FeaturedPosts from '../components/blog/FeaturedPosts';
import PostCard from '../components/blog/PostCard';
import { usePageMeta } from '../hooks/usePageMeta';
import { useScrollReveal, useScrollRevealChildren } from '../hooks/useScrollReveal';
import { trackEvent } from '../lib/analytics';
import { CATEGORIES, allPosts } from '../lib/blog';

const ALL = 'All';
const FEATURED_COUNT = 4;

/**
 * The writing index: a featured strip of the newest posts, then category chips
 * and a search box over a grid of every post.
 *
 * Filtering and search happen client-side without a route change, because the
 * archive routes at /blog/category/:slug already exist as real crawlable pages.
 * This is a reading convenience, not the canonical way to reach a category —
 * which is why it does not touch the URL.
 */
export default function Blog() {
  usePageMeta('/blog');

  const posts = allPosts();
  const [active, setActive] = useState<string>(ALL);
  const [query, setQuery] = useState('');

  const headerRef = useScrollReveal<HTMLDivElement>({ y: 32, duration: 0.7 });
  const featuredRef = useScrollReveal<HTMLDivElement>({ y: 40, duration: 0.8, delay: 0.1 });
  const gridRef = useScrollRevealChildren<HTMLDivElement>('.post-card', { y: 40, stagger: 0.08 });

  const q = query.trim().toLowerCase();
  const visible = posts.filter(
    (p) =>
      (active === ALL || p.category === active) &&
      (!q || [p.title, p.description, p.category, ...p.tags].some((s) => s.toLowerCase().includes(q))),
  );

  const filter = (category: string) => {
    setActive(category);
    if (category !== ALL) trackEvent('blog_filter', { category });
  };

  const chips = [{ name: ALL, slug: 'all', count: posts.length }, ...CATEGORIES];

  return (
    <main className="pt-14">
      <section className="site-shell border-b-2 border-[#0a0a0a]">
        <div className="px-6 py-4 border-b-2 border-[#0a0a0a]">
          <span className="label-mono">Writing</span>
        </div>
        <div ref={headerRef} className="px-6 pt-12 pb-10 md:pt-16">
          <h1 className="text-[clamp(2.75rem,9vw,7.5rem)] font-bold leading-[0.9] tracking-tight uppercase">
            Notes From The Work.
          </h1>
          <p className="mt-6 max-w-2xl text-base md:text-lg text-[#444] leading-relaxed font-light">
            Case notes, craft, and opinions about the industry — written while designing and shipping products
            for iGaming, Web3 and data-heavy platforms.
          </p>
        </div>

        {posts.length > 0 && (
          <div ref={featuredRef} className="px-6 pb-10">
            <FeaturedPosts posts={posts.slice(0, FEATURED_COUNT)} />
          </div>
        )}
      </section>

      {posts.length > 0 && (
        <section className="site-shell border-b-2 border-[#0a0a0a]">
          <div className="px-6 py-5 flex flex-col lg:flex-row lg:items-center gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              {chips.map((chip) => {
                const isActive = active === chip.name;
                return (
                  <button
                    key={chip.slug}
                    type="button"
                    onClick={() => filter(chip.name)}
                    aria-pressed={isActive}
                    className={`font-mono text-[11px] uppercase tracking-widest border-2 border-[#0a0a0a] px-4 min-h-11 inline-flex items-center transition-colors ${
                      isActive ? 'bg-[#0a0a0a] text-white' : 'hover:bg-[#0a0a0a] hover:text-white'
                    }`}
                  >
                    {chip.name}
                    <span className={isActive ? 'text-white/60 ml-2' : 'text-[#666] ml-2'}>{chip.count}</span>
                  </button>
                );
              })}
            </div>

            <label className="relative flex items-center lg:w-80 shrink-0">
              <span className="sr-only">Search posts</span>
              <Search size={16} strokeWidth={2} aria-hidden="true" className="absolute left-4 text-[#666] pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search posts…"
                className="w-full min-h-11 border-2 border-[#0a0a0a] bg-white pl-11 pr-4 text-base placeholder:text-[#666]"
              />
            </label>
          </div>
        </section>
      )}

      <section className="site-shell border-b-2 border-[#0a0a0a]">
        {visible.length === 0 ? (
          <div className="px-6 py-16">
            <h2 className="heading-section">Nothing here yet</h2>
            <p className="mt-4 max-w-md text-base text-[#444] leading-relaxed font-light">
              {posts.length === 0
                ? 'The first post is still being written. In the meantime, the case study is the longest thing on this site.'
                : q
                  ? `No posts match “${query.trim()}”. Try a different word or clear the search.`
                  : 'No posts in that category yet. Try another filter.'}
            </p>
          </div>
        ) : (
          /* Keyed on the filter so the stagger replays when the grid changes —
             on a prerendered first load `alreadyPainted` still short-circuits it.
             The query is left out of the key: replaying per keystroke would strobe. */
          <div key={active} ref={gridRef} className="post-list px-6 py-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {visible.map((post) => (
              <PostCard key={post.slug} post={post} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
