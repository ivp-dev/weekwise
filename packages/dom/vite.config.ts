import { resolve } from "path";
import dts from "vite-plugin-dts";
import { defineConfig } from "vitest/config";

import { workspaceAliases } from "../../vite.aliases";

export default defineConfig(({ command }) => ({
  resolve: { alias: command === "serve" ? workspaceAliases : {} },
  build: {
    lib: {
      entry: resolve(__dirname, "src/index.ts"),
      formats: ["es", "cjs"],
      fileName: (format) => (format === "es" ? "index.js" : "index.cjs"),
    },
    rollupOptions: { external: [/^@weekwise\//] },
    cssCodeSplit: false,
    sourcemap: true,
  },
  plugins: [dts({ rollupTypes: true, tsconfigPath: "./tsconfig.build.json" })],
  test: {
    globals: true,
    environment: "jsdom",
    include: ["tests/**/*.test.ts"],
  },
}));
