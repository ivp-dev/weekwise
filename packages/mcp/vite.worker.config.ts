import { resolve } from "node:path";
import { defineConfig } from "vite";

import pkg from "./package.json" with { type: "json" };

/**
 * The Cloudflare Worker of mcp.weekwise.dev (wrangler.jsonc): one ES module with every
 * dependency bundled, the calendar view included. It is deployed, not published to npm.
 */
export default defineConfig({
  define: { WEEKWISE_MCP_VERSION: JSON.stringify(pkg.version) },
  // a server bundle: package "exports" are resolved for a worker, not a browser
  resolve: { conditions: ["workerd", "worker", "import", "module", "default"] },
  build: {
    outDir: "build/worker",
    target: "es2023",
    ssr: resolve(import.meta.dirname, "src/worker.ts"),
    ssrEmitAssets: false,
    rolldownOptions: { output: { entryFileNames: "worker.js", format: "es" } },
    minify: true,
    sourcemap: true,
  },
  ssr: { target: "webworker", noExternal: true },
});
