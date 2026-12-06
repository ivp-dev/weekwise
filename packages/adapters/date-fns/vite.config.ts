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
    rolldownOptions: { external: ["date-fns", /^date-fns\//, /^@weekwise\//], output: { exports: "named" } },
    sourcemap: true,
  },
  test: {
    globals: true,
    include: ["tests/**/*.test.ts"],
  },
}));
