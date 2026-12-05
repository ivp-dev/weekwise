import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

import { workspaceAliases } from "../../vite.aliases.ts";
import pkg from "./package.json" with { type: "json" };

export default defineConfig(({ command }) => ({
  resolve: { alias: command === "serve" ? workspaceAliases : {} },
  define: { WEEKWISE_MCP_VERSION: JSON.stringify(pkg.version) },
  build: {
    // a Node program: no browser build, only ES modules
    target: "node26",
    lib: {
      entry: { index: resolve(import.meta.dirname, "src/index.ts"), cli: resolve(import.meta.dirname, "src/cli.ts") },
      formats: ["es"],
      fileName: (_, name) => `${name}.js`,
    },
    rollupOptions: { external: [/^@weekwise\//, /^@modelcontextprotocol\//, /^zod(\/|$)/, /^node:/] },
    sourcemap: true,
  },
  test: {
    globals: true,
    // the tests run on the Temporal adapter, built into Node from 26: older runtimes skip them
    include: typeof globalThis.Temporal === "undefined" ? [] : ["tests/**/*.test.ts"],
    passWithNoTests: true,
  },
}));
