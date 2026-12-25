import path from "path";
import { fileURLToPath } from "url";
import mdx from "@mdx-js/rollup";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import rehypeSlug from "rehype-slug";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import { defineConfig, type Plugin } from "vite";
import { writeManifest } from "./scripts/blog-manifest.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BLOG_CONTENT_DIR = path.resolve(__dirname, "src/content/blog");

/**
 * Keeps `src/data/blogPosts.json` in step with `src/content/blog/*.mdx` while
 * the dev server runs, so adding a post does not need a restart.
 *
 * The manifest is a build artifact (gitignored); `predev` writes it once at
 * startup and this keeps it current. Drafts are included in dev and excluded
 * by the production build — that is the only difference between the two.
 */
function blogManifest(): Plugin {
  const regenerate = (file: string) => {
    if (!file.startsWith(BLOG_CONTENT_DIR)) return;
    const { issues } = writeManifest({ includeDrafts: true });
    for (const issue of issues) console.warn(`  ✗ blog: ${issue}`);
  };

  return {
    name: "blog-manifest",
    configureServer(server) {
      server.watcher.add(BLOG_CONTENT_DIR);
      for (const event of ["add", "change", "unlink"] as const) {
        server.watcher.on(event, regenerate);
      }
    },
  };
}

// Note: vite-plugin-singlefile was removed here. It inlined every asset into a
// single index.html, which cannot coexist with one HTML file per route — and
// with several entry points, a shared JS bundle the browser caches once beats
// re-downloading an inlined copy on every route.
// https://vite.dev/config/
export default defineConfig({
  plugins: [
    // MDX must run before the react plugin: it emits JSX that plugin-react then
    // transforms (and gives Fast Refresh to). Reversing the order silently
    // ships untransformed JSX.
    {
      enforce: "pre",
      ...mdx({
        // remark-frontmatter so the `---` block parses as frontmatter instead of
        // rendering as a thematic break; the values themselves are read by
        // scripts/_blog.mjs, not by the bundle.
        remarkPlugins: [remarkFrontmatter, remarkGfm],
        rehypePlugins: [rehypeSlug],
      }),
    },
    react({ include: /\.(jsx|js|mdx|md|tsx|ts)$/ }),
    tailwindcss(),
    blogManifest(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
