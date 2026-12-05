import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: resolve(import.meta.dirname, "src/index.ts"),
      formats: ["es", "cjs"],
      // Vite 6+ names library CSS after the package; keep the published "./styles.css" path
      cssFileName: "style",
      fileName: (format) => (format === "es" ? "index.js" : "index.cjs"),
    },
    rollupOptions: {
      external: [
        "react",
        "react/jsx-runtime",
        "react-dom",
        /^@weekwise\//,
        "use-sync-external-store/shim/with-selector",
        "@floating-ui/react-dom",
      ],
      output: {
        banner: '"use client";',
        exports: "named",
      },
    },
    cssCodeSplit: false,
    sourcemap: true,
  },
});
