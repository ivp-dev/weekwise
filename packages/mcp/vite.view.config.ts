import { resolve } from "node:path";
import { defineConfig } from "vite";

import { workspaceAliases } from "../../vite.aliases.ts";

/**
 * The calendar view of show_calendar: one script and one stylesheet, which the server build
 * puts into a single HTML document. It runs in the host's iframe, so everything is bundled,
 * the workspace packages from their sources.
 */
export default defineConfig({
  resolve: {
    // the stylesheet first: the "@weekwise/dom" alias would also match it
    alias: { "@weekwise/dom/styles.css": resolve(import.meta.dirname, "../dom/src/styles.css"), ...workspaceAliases },
  },
  build: {
    outDir: "build/view",
    lib: {
      entry: resolve(import.meta.dirname, "src/calendar/view.ts"),
      formats: ["iife"],
      name: "WeekwiseCalendarView",
      fileName: () => "calendar.js",
      cssFileName: "calendar",
    },
    minify: true,
  },
});
