import { useState } from 'react';
import { Search } from 'lucide-react';
import FeaturedPost from '../components/blog/FeaturedPost';
import PostRow from '../components/blog/PostRow';
import { usePageMeta } from '../hooks/usePageMeta';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { trackEvent } from '../lib/analytics';
import { CATEGORIES, allPosts } from '../lib/blog';

const ALL = 'All';

/**
 * The writing index: the newest post, then category chips and a search box
 * over a plain list of the rest.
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

  const q = query.trim().toLowerCase();
  const [newest] = posts;
  const filtering = active !== ALL || q !== '';
  // The newest post already leads the page, so the unfiltered list skips it.
  // Any filter or search looks through everything.
  const visible = posts.filter(
    (p) =>
      (filtering || posts.length === 1 || p !== newest) &&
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
        <div ref={headerRef} className="px-6 pt-10 pb-8 md:pt-16 md:pb-10">
          <h1 className="text-[clamp(2.25rem,6vw,4.5rem)] font-bold leading-none tracking-tight uppercase">
            Notes From The Work.
          </h1>
          <p className="mt-5 max-w-2xl font-read text-lg md:text-xl text-[#444] leading-relaxed">
            Plain advice on design and websites, and notes from products I have designed and built.
          </p>
        </div>

        {newest && <FeaturedPost post={newest} />}
      </section>

      {posts.length > 0 && (
        <section className="site-shell border-b-2 border-[#0a0a0a]">
          <div className="px-6 py-5 flex flex-col lg:flex-row lg:items-center gap-4">
            <div className="chip-scroll -mx-6 px-6 flex-1 min-w-0">
              {chips.map((chip) => {
                const isActive = active === chip.name;
                return (
                  <button
                    key={chip.slug}
                    type="button"
                    onClick={() => filter(chip.name)}
                    aria-pressed={isActive}
                    className={`font-read text-base border-2 border-[#0a0a0a] px-4 min-h-11 inline-flex items-center transition-colors ${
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
                className="w-full min-h-11 border-2 border-[#0a0a0a] bg-white pl-11 pr-4 font-read text-base placeholder:text-[#666]"
              />
            </label>
          </div>
        </section>
      )}

      <section className="site-shell border-b-2 border-[#0a0a0a]">
        {visible.length === 0 ? (
          <div className="px-6 py-16">
            <h2 className="heading-section">Nothing here yet</h2>
            <p className="mt-4 max-w-md font-read text-lg text-[#444] leading-relaxed">
              {posts.length === 0
                ? 'The first post is still being written. In the meantime, the case study is the longest thing on this site.'
                : q
                  ? `No posts match “${query.trim()}”. Try a different word or clear the search.`
                  : 'No posts in that category yet. Try another filter.'}
            </p>
          </div>
        ) : (
          visible.map((post) => <PostRow key={post.slug} post={post} />)
        )}
      </section>
    </main>
  );
}
