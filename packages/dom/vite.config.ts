import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

import { workspaceAliases } from "../../vite.aliases.ts";
import { themesPlugin } from "../../vite.themes.ts";

export default defineConfig(({ command }) => ({
  resolve: { alias: command === "serve" ? workspaceAliases : {} },
  plugins: [themesPlugin()],
  build: {
    lib: {
      entry: resolve(import.meta.dirname, "src/index.ts"),
      // the formats come from the outputs below
      // Vite 6+ names library CSS after the package; keep the published "./styles.css" path
      cssFileName: "style",
    },
    rolldownOptions: {
      external: [/^@weekwise\//],
      output: [
        {
          // one file per module: a bundle that imports `createCalendarBase` and some views
          // leaves the other views out
          format: "es",
          preserveModules: true,
          preserveModulesRoot: "src",
          entryFileNames: "[name].js",
          exports: "named",
        },
        // CommonJS is not tree-shaken anyway: one file
        { format: "cjs", entryFileNames: "index.cjs", exports: "named" },
      ],
    },
    // browsers with light-dark(): an older target turns it into lightningcss's polyfill,
    // which needs a color-scheme declared in the same stylesheet
    cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5", "ios17.5"],
    cssCodeSplit: false,
    sourcemap: true,
  },
  test: {
    globals: true,
    environment: "jsdom",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
  },
}));
