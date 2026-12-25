import { Children, isValidElement, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

/**
 * The component map handed to every rendered MDX body.
 *
 * Two jobs. It overrides a few intrinsic tags that need markup `.post-prose`
 * cannot supply on its own — a scroll wrapper around tables, router-aware
 * links — and it exposes the capitalised components posts may use without
 * importing anything: `Figure`, `Callout`, `Diagram`.
 *
 * Everything else is plain HTML styled by `.post-prose` in `src/index.css`.
 * Resist adding components that are only a class name; a post should read as
 * prose in the editor too.
 */

type MDXProps = { children?: ReactNode; [key: string]: unknown };

export interface PostHeading {
  id: string;
  text: string;
}

/** The plain text of a heading that may contain `code` or *emphasis*. */
function textOf(node: ReactNode): string {
  return Children.toArray(node)
    .map((n) => (isValidElement<{ children?: ReactNode }>(n) ? textOf(n.props.children) : String(n)))
    .join('');
}

/** Section headings carry an id so the "On this page" list can link to them. */
function Heading2({ children, ...rest }: MDXProps) {
  const id = textOf(children).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return (
    <h2 id={id} {...rest}>
      {children}
    </h2>
  );
}

/** A table wider than the measure scrolls inside its own box — never the page. */
function Table({ children, ...rest }: MDXProps) {
  return (
    <div className="post-table-scroll">
      <table {...rest}>{children}</table>
    </div>
  );
}

/** Internal hrefs go through the router so a link out of a post is a client
 *  navigation, not a full reload that re-downloads the bundle. */
function Anchor({ children, href, ...rest }: MDXProps) {
  const url = typeof href === 'string' ? href : '';
  if (url.startsWith('/')) {
    return (
      <Link to={url} {...rest}>
        {children}
      </Link>
    );
  }
  const external = url.startsWith('http');
  return (
    <a
      href={url}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      {...rest}
    >
      {children}
    </a>
  );
}

/** Images in posts are always below the fold of a long article. */
function Img({ ...rest }: MDXProps) {
  return <img loading="lazy" decoding="async" {...rest} />;
}

// ─── Components available to post authors ─────────────────────────────────────

/**
 * <Figure src="/blog/slug/shot.webp" alt="…" caption="…" />
 * Bare markdown images work too; this one adds the caption.
 */
export function Figure({ src, alt, caption, wide }: MDXProps) {
  return (
    <figure style={wide ? { maxWidth: 'none' } : undefined}>
      <img src={String(src)} alt={String(alt ?? '')} loading="lazy" decoding="async" />
      {caption ? <figcaption>{String(caption)}</figcaption> : null}
    </figure>
  );
}

/**
 * An aside that is not a quote. Reads as a boxed remark rather than the
 * black pull-quote a blockquote gets.
 */
export function Callout({ children, label = 'Note' }: MDXProps) {
  return (
    <aside className="border-2 border-[#0a0a0a] px-6 py-5">
      <p className="mb-1 font-bold text-[#0a0a0a]">{String(label)}</p>
      <div>{children}</div>
    </aside>
  );
}

/**
 * A diagram authored as inline SVG or JSX inside the post. Deliberately not a
 * charting or mermaid dependency: a diagram that ships as markup costs nothing
 * at runtime, and there are not enough of them yet to justify a library.
 */
export function Diagram({ children, caption, label = 'Diagram' }: MDXProps) {
  return (
    <figure className="border-2 border-[#0a0a0a]" style={{ maxWidth: 'none' }}>
      <div className="px-6 pt-5">
        <p className="label-mono">{String(label)}</p>
      </div>
      <div className="px-6 py-6 overflow-x-auto">{children}</div>
      {caption ? (
        <figcaption className="border-t-2 border-[#0a0a0a] px-6 py-3 !mt-0">{String(caption)}</figcaption>
      ) : null}
    </figure>
  );
}

export const mdxComponents = {
  h2: Heading2,
  table: Table,
  a: Anchor,
  img: Img,
  Figure,
  Callout,
  Diagram,
};
