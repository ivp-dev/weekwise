import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

import { workspaceAliases } from "../../../vite.aliases.ts";

export default defineConfig(({ command }) => ({
  resolve: { alias: command === "serve" ? workspaceAliases : {} },
  build: {
    lib: {
      entry: resolve(import.meta.dirname, "src/index.ts"),
      formats: ["es", "cjs"],
      fileName: (format) => (format === "es" ? "index.js" : "index.cjs"),
    },
    rollupOptions: { external: [/^@weekwise\//], output: { exports: "named" } },
    sourcemap: true,
  },
  test: {
    globals: true,
    // Temporal is built into Node from 26: older runtimes have nothing to test it on
    include: typeof globalThis.Temporal === "undefined" ? [] : ["tests/**/*.test.ts"],
    passWithNoTests: true,
  },
}));
