import { useEffect } from 'react';
import routeMeta from '../data/routeMeta.json';

export type RoutePath = keyof typeof routeMeta;

/* The apex 308-redirects to www, so canonicals must name www — a canonical
   pointing at a redirect is a signal that argues with itself. */
export const ORIGIN = 'https://www.artagers.design';

/** The site-wide card image, defined in index.html. Named here too so a page
 *  that set its own can put it back on the way out. */
export const DEFAULT_OG_IMAGE = '/og-image.png';

/** Creates the tag if absent, updates it if present, and leaves it in place on
 *  unmount — the next route's call overwrites it, so there is nothing to clean up. */
function setTag(selector: string, attrs: Record<string, string>) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement(selector.startsWith('link') ? 'link' : 'meta');
    document.head.appendChild(el);
  }
  Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v));
}

/** Article-only tags have to be removable: one index.html serves every route,
 *  so a stale `article:published_time` would follow the reader to the homepage. */
function dropTag(selector: string) {
  document.head.querySelector(selector)?.remove();
}

export interface DocumentMeta {
  title: string;
  description: string;
  /** Root-relative, e.g. `/blog/my-post`. Becomes the canonical and og:url. */
  path: string;
  /** Root-relative image path; falls back to the site-wide card. */
  image?: string | null;
  imageAlt?: string | null;
  type?: 'website' | 'article';
  /** ISO day. Only meaningful when `type` is `article`. */
  publishedTime?: string | null;
}

/**
 * Writes the head tags for one document.
 *
 * Both entry points funnel through here so `setTag`, `ORIGIN` and the tag list
 * stay single-copy — `usePageMeta` for the fixed routes described by
 * `routeMeta.json`, and this directly for blog posts and archives, whose paths
 * are generated and so cannot be a `RoutePath` literal.
 */
export function useDocumentMeta(meta: DocumentMeta): void {
  const { title, description, path, image, imageAlt, type = 'website', publishedTime } = meta;

  useEffect(() => {
    document.title = title;
    const url = `${ORIGIN}${path}`;
    const cardImage = `${ORIGIN}${image || DEFAULT_OG_IMAGE}`;

    setTag('meta[name="description"]', { name: 'description', content: description });
    setTag('link[rel="canonical"]', { rel: 'canonical', href: url });
    setTag('meta[property="og:title"]', { property: 'og:title', content: title });
    setTag('meta[property="og:description"]', { property: 'og:description', content: description });
    setTag('meta[property="og:url"]', { property: 'og:url', content: url });
    setTag('meta[property="og:type"]', { property: 'og:type', content: type });
    setTag('meta[property="og:image"]', { property: 'og:image', content: cardImage });
    setTag('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' });
    setTag('meta[name="twitter:title"]', { name: 'twitter:title', content: title });
    setTag('meta[name="twitter:description"]', { name: 'twitter:description', content: description });
    setTag('meta[name="twitter:image"]', { name: 'twitter:image', content: cardImage });

    if (imageAlt) setTag('meta[property="og:image:alt"]', { property: 'og:image:alt', content: imageAlt });
    else dropTag('meta[property="og:image:alt"]');

    if (type === 'article' && publishedTime) {
      setTag('meta[property="article:published_time"]', {
        property: 'article:published_time',
        content: publishedTime,
      });
    } else {
      dropTag('meta[property="article:published_time"]');
    }
  }, [title, description, path, image, imageAlt, type, publishedTime]);
}

/**
 * Sets the head tags for one of the fixed routes.
 *
 * The copy lives in `src/data/routeMeta.json` rather than here, because
 * `scripts/prerender.mjs` writes the same values into a static HTML file per
 * route at build time. Two sources would drift, and the drift would be
 * invisible — the static tags are the ones crawlers read, and the ones you
 * never see in a browser.
 */
export function usePageMeta(path: RoutePath): void {
  const { title, description } = routeMeta[path];
  useDocumentMeta({ title, description, path });
}
