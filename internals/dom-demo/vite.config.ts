import { defineConfig } from "vite";

import { workspaceAliases } from "../../vite.aliases.ts";

// @weekwise/dom from its sources, so a change shows without a build
export default defineConfig({
  resolve: { alias: workspaceAliases },
});
