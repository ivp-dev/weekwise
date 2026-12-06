import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

import { workspaceAliases } from "../../vite.aliases.ts";
import pkg from "./package.json" with { type: "json" };

export default defineConfig(({ command }) => ({
  resolve: { alias: command === "serve" ? workspaceAliases : {} },
  define: { WEEKWISE_MCP_VERSION: JSON.stringify(pkg.version) },
  build: {
    // a Node program, from the oldest Node in "engines": no browser build, only ES modules
    target: "node22",
    lib: {
      entry: { index: resolve(import.meta.dirname, "src/index.ts"), cli: resolve(import.meta.dirname, "src/cli.ts") },
      formats: ["es"],
      fileName: (_, name) => `${name}.js`,
    },
    rolldownOptions: {
      external: [/^@weekwise\//, /^@modelcontextprotocol\//, /^zod(\/|$)/, /^temporal-polyfill(\/|$)/, /^node:/],
    },
    sourcemap: true,
  },
  test: {
    globals: true,
    include: ["tests/**/*.test.ts"],
  },
}));
