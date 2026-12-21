import { defineConfig } from "vite";

import { workspaceAliases } from "../../vite.aliases.ts";

// Ladle's Vite: @weekwise/react from its sources, so a change shows without a build
export default defineConfig({
  resolve: { alias: workspaceAliases, dedupe: ["react", "react-dom"] },
});
