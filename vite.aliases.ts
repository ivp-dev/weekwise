import { fileURLToPath } from "node:url";

const pkg = (path: string) => fileURLToPath(new URL(`./packages/${path}`, import.meta.url));

/** Resolve workspace packages to their sources in dev and tests (no prior build needed). */
export const workspaceAliases = {
  "@weekwise/core": pkg("core/src/index.ts"),
  "@weekwise/date-fns": pkg("date-fns/src/index.ts"),
};
