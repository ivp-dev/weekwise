import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import type { Plugin } from "vite";

const themes = fileURLToPath(new URL("./packages/core/themes/", import.meta.url));

/**
 * Ships the optional themes of `packages/core/themes` as `dist/themes/<name>.css` of a UI
 * package, as they are: one source for both packages.
 */
export function themesPlugin(): Plugin {
  return {
    name: "weekwise-themes",
    apply: "build",
    generateBundle() {
      for (const file of readdirSync(themes)) {
        if (file.endsWith(".css")) {
          this.emitFile({ type: "asset", fileName: `themes/${file}`, source: readFileSync(themes + file, "utf8") });
        }
      }
    },
  };
}
