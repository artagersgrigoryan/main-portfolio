/** Types for the manifest generator, so `vite.config.ts` can import it under `strict`. */

export interface BlogManifestResult {
  manifest: {
    posts: unknown[];
    categories: unknown[];
    tags: unknown[];
  };
  issues: string[];
}

export declare function buildManifest(options?: { includeDrafts?: boolean }): BlogManifestResult;
export declare function writeManifest(options?: { includeDrafts?: boolean }): BlogManifestResult;
