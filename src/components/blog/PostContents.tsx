import type { PostHeading } from './mdx';

/**
 * "On this page", beside the article from lg up. Hidden on phones, where it
 * would push the first paragraph below the fold.
 */
export default function PostContents({ headings }: { headings: PostHeading[] }) {
  if (headings.length < 3) return null;
  return (
    <nav aria-label="On this page" className="sticky top-24 font-read text-sm">
      <p className="font-semibold text-[#0a0a0a]">On this page</p>
      <ul className="mt-3 space-y-1">
        {headings.map((h) => (
          <li key={h.id}>
            <a href={`#${h.id}`} className="block py-1 leading-snug text-[#666] hover:text-[#0a0a0a] hover:underline">
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
