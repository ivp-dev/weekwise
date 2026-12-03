# weekwise

[![CI](https://github.com/ivp-dev/weekwise/actions/workflows/ci.yml/badge.svg)](https://github.com/ivp-dev/weekwise/actions/workflows/ci.yml)

Day, week and month calendar with drag-and-drop event management. The calendar
is split into a framework-agnostic core, pluggable date adapters and UI packages.

## Packages

| Package | Description |
| --- | --- |
| [`@weekwise/core`](packages/core) | Framework-agnostic core: `DateAdapter` contract, types, layout utilities. No dependencies. |
| [`@weekwise/adapter-date-fns`](packages/adapters/date-fns) | `DateAdapter` implementation backed by date-fns. |
| [`@weekwise/react`](packages/react) | React calendar component. |
| [`@weekwise/dom`](packages/dom) | Framework-free calendar rendered with plain DOM. |
| [`@weekwise/dnd`](packages/dnd) | Store over native HTML drag and drop, with optional React bindings. Does not depend on the calendar, so it works in any project. |

The UI packages never depend on a date library: you pick an adapter, or write
your own against `DateAdapter`.

**Localization** is set in one place, the adapter's locale
(`new DateFnsAdapter({ locale: ru })`). It sets date formats, month and weekday
names, the first day of the week and the interface language together. Built-in interface
translations: en, ru, de, fr, es, it, nl, zh; any other language via `messages`.

## Quick start

React:

```bash
npm install @weekwise/react @weekwise/adapter-date-fns date-fns
```

See [`packages/react`](packages/react/README.md) for usage and props.

Without a framework:

```bash
npm install @weekwise/dom @weekwise/adapter-date-fns date-fns
```

See [`packages/dom`](packages/dom/README.md) for usage, options and theming.

## Development

This is a [pnpm](https://pnpm.io) workspace.

```bash
pnpm install
pnpm dev          # React component playground (Ladle)
pnpm dev:dom      # DOM demo page
pnpm test         # unit tests in every package (Vitest)
pnpm test:e2e     # end-to-end tests (Playwright)
pnpm build        # build every package
pnpm typecheck    # TypeScript check in every package
pnpm lint         # oxlint, type-aware (pnpm lint:fix to autofix)
```

`pnpm install` sets up a pre-commit hook that lints the staged files
(`lint-staged` + `oxlint --fix`) and blocks the commit on errors.
Dependency versions live in the `catalog` of `pnpm-workspace.yaml`: packages
refer to them as `catalog:`, so every package uses the same version.

In development and tests, packages import each other straight from source, so
there is no need to build `@weekwise/core` first.

## Publishing

Publish with pnpm, which swaps `workspace:^` for real versions:

```bash
pnpm release      # build, typecheck, test, then pnpm -r publish --access public
```

## License

MIT
