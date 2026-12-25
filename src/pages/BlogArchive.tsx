import { Link, useParams } from 'react-router-dom';
import PostRow from '../components/blog/PostRow';
import { useDocumentMeta } from '../hooks/usePageMeta';
import { useScrollRevealChildren } from '../hooks/useScrollReveal';
import { findCategory, findTag, postsByCategory, postsByTag } from '../lib/blog';
import NotFound from './NotFound';

interface BlogArchiveProps {
  kind: 'category' | 'tag';
}

/**
 * The archive pages behind /blog/category/:slug and /blog/tag/:slug.
 *
 * One component for both taxonomies: they differ only in which lookup they run
 * and one word of copy. `scripts/_blog.mjs` emits an archive route only for a
 * taxonomy that has posts, so a slug that resolves to nothing here is a genuine
 * 404 rather than an empty-but-valid page.
 */
export default function BlogArchive({ kind }: BlogArchiveProps) {
  const { slug } = useParams<{ slug: string }>();
  const taxonomy = kind === 'category' ? findCategory(slug) : findTag(slug);

  if (!taxonomy) return <NotFound />;
  return <Archive kind={kind} name={taxonomy.name} slug={taxonomy.slug} />;
}

function Archive({ kind, name, slug }: { kind: 'category' | 'tag'; name: string; slug: string }) {
  const posts = kind === 'category' ? postsByCategory(slug) : postsByTag(slug);
  const count = `${posts.length} ${posts.length === 1 ? 'post' : 'posts'}`;

  useDocumentMeta({
    title: `${name} — Writing — Artagers Grigoryan`,
    description:
      kind === 'category'
        ? `Posts filed under ${name}. ${count} on design, build and the work in between.`
        : `Posts tagged ${name}. ${count} from a product designer who ships.`,
    path: `/blog/${kind}/${slug}`,
  });

  const listRef = useScrollRevealChildren<HTMLDivElement>('.post-row', { y: 40, stagger: 0.08 });

  return (
    <main className="pt-14">
      <section className="site-shell border-b-2 border-[#0a0a0a]">
        <div className="px-6 py-4 border-b-2 border-[#0a0a0a] flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link to="/blog" className="label-mono">
            ← Writing
          </Link>
          <span className="label-mono">{kind === 'category' ? 'Category' : 'Tag'}</span>
        </div>
        <div className="px-6 py-10">
          <h1 className="text-[clamp(2.25rem,6vw,5rem)] font-bold leading-none tracking-tight uppercase">
            {name}
          </h1>
          <p className="mt-5 label-mono">{count}</p>
        </div>
      </section>

      <section className="site-shell border-b-2 border-[#0a0a0a]">
        <div ref={listRef} className="post-list">
          {posts.map((post, i) => (
            <PostRow key={post.slug} post={post} index={i} />
          ))}
        </div>
      </section>
    </main>
  );
}
