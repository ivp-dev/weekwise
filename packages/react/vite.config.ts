import { defineConfig } from "vitest/config";

import { workspaceAliases } from "../../vite.aliases.ts";

export default defineConfig({
  resolve: { alias: workspaceAliases },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}", "tests/**/*.test.{ts,tsx}"],
    coverage: {
      reporter: ["text", "html"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.stories.{ts,tsx}", "src/global.d.ts"],
    },
  },
});
