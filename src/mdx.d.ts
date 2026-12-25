/**
 * Types for the MDX modules in `src/content/blog/`.
 *
 * Declared locally rather than pulled from `mdx/types`: `@types/mdx` is only a
 * transitive dependency of `@mdx-js/rollup`, and `tsconfig.json` pins
 * `"types": ["node"]`, so its ambient declarations are not loaded anyway.
 *
 * Frontmatter is deliberately not typed here. It is read at build time by
 * `scripts/_blog.mjs` into `src/data/blogPosts.json` — the bundle only ever
 * needs the rendered body.
 */
declare module '*.mdx' {
  import type { ComponentType, ReactNode } from 'react';

  /** Tag-name or component-name overrides passed to a rendered MDX body. */
  export type MDXComponentMap = Record<string, ComponentType<{ children?: ReactNode; [prop: string]: unknown }>>;

  const MDXContent: ComponentType<{ components?: MDXComponentMap }>;
  export default MDXContent;
}
