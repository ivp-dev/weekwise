import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

import { workspaceAliases } from "../../vite.aliases.ts";

export default defineConfig(({ command }) => ({
  // tests and dev read the workspace packages from their sources
  resolve: { alias: command === "serve" ? workspaceAliases : {} },
  build: {
    lib: {
      entry: {
        index: resolve(import.meta.dirname, "src/index.ts"),
        react: resolve(import.meta.dirname, "src/react/index.ts"),
      },
      formats: ["es", "cjs"],
      fileName: (format, name) => `${name}.${format === "es" ? "js" : "cjs"}`,
    },
    rolldownOptions: {
      external: ["react", "use-sync-external-store/shim/with-selector", /^@weekwise\//],
      output: { exports: "named" },
    },
    sourcemap: true,
  },
  test: {
    globals: true,
    environment: "jsdom",
    include: ["tests/**/*.test.ts"],
  },
}));
