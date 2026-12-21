import { fileURLToPath } from "node:url";

const pkg = (path: string) => fileURLToPath(new URL(`./packages/${path}`, import.meta.url));

/** Resolve workspace packages to their sources in dev and tests (no prior build needed). */
export const workspaceAliases = {
  "@weekwise/core": pkg("core/src/index.ts"),
  "@weekwise/adapter-date-fns": pkg("adapters/date-fns/src/index.ts"),
  "@weekwise/adapter-dayjs": pkg("adapters/dayjs/src/index.ts"),
  "@weekwise/adapter-luxon": pkg("adapters/luxon/src/index.ts"),
  // subpaths go first: a bare "@weekwise/adapter-temporal" alias would also match them
  "@weekwise/adapter-temporal/polyfill": pkg("adapters/temporal/src/polyfill.ts"),
  "@weekwise/adapter-temporal": pkg("adapters/temporal/src/index.ts"),
  // the subpath goes first: a bare "@weekwise/dnd" alias would also match "@weekwise/dnd/react"
  "@weekwise/dnd/react": pkg("dnd/src/react/index.ts"),
  "@weekwise/dnd": pkg("dnd/src/index.ts"),
  // the themes' published paths, from their one source
  "@weekwise/dom/themes": pkg("core/themes"),
  "@weekwise/dom": pkg("dom/src/index.ts"),
  "@weekwise/react/themes": pkg("core/themes"),
  "@weekwise/react": pkg("react/src/index.ts"),
  "@weekwise/agent-tools": pkg("agent-tools/src/index.ts"),
};
