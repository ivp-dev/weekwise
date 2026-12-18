import { defineConfig } from "vitest/config";

// The unit tests of every package in one run, for `pnpm test:ui`: each project is a package with
// its own vite.config.ts (environment, setup files, aliases). `pnpm test` still runs them package
// by package.
export default defineConfig({
  test: {
    projects: ["packages/*/vite.config.ts", "packages/adapters/*/vite.config.ts", "apps/stats/vite.config.ts"],
  },
});
