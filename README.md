# weekwise

[![CI](https://github.com/ivp-dev/weekwise/actions/workflows/ci.yml/badge.svg)](https://github.com/ivp-dev/weekwise/actions/workflows/ci.yml)

📖 **[Documentation and live examples on weekwise.dev](https://weekwise.dev)**

Day, week, month, year and agenda calendar with drag-and-drop event management, for React or plain DOM.

![The weekwise icon opens into a week calendar, events are dragged and resized, the calendar comes apart into its named parts, shows three days, a column for each person and the agenda, turns into a month and folds back into the icon](.github/assets/weekwise.webp)

- **Five views**: day and week on a timeline, month as a grid, the year as twelve months with a
  mark on each busy day, the agenda as a list; a toolbar to navigate and switch views, and a date picker popover.
- **Direct manipulation**: drag events to another day or time, resize them by their edges
  (into other days too), draw new events on the timeline, stretch multi-day events in the month view.
- **Multi-day events**: an event across midnight is drawn in every day it covers; in the
  month view it is one bar across its days.
- **All-day events**: with `eventAllDayResolver` holidays and trips get a row above the
  timeline; drag them along it, stretch them, or move events between the row and the timeline.
- **Recurring events**: with `eventRecurrenceResolver` an event repeats by a rule or by RRULE
  text (daily, weekly on given days, monthly on a day or the nth weekday, yearly); the
  callbacks say which occurrence changed, and helpers change this one, the following ones or all.
- **Resources**: with `resources` the day and week views show a column for each person, room or
  machine; drag events between them. An event may belong to several.
- **The days you need**: `days` shows a few in a row in place of the week, `hiddenDays` leaves out
  weekends.
- **Your data stays yours**: the calendar never changes the events; it reports what the user did.
- **Any date library, any date type**: the UI talks to dates only through an adapter. Adapters
  for date-fns, Day.js and Luxon work with `Date`; the Temporal adapter with
  `Temporal.ZonedDateTime`. Your own library takes one class.
- **Time zones**: with the Temporal or Luxon adapter the calendar shows any IANA time zone:
  days start at its midnight, wherever the user is.
- **Localized by one setting**: the adapter's locale sets formats, names, the first day of the
  week and the interface language, for any locale.
- **Accessible**: every event is moved, resized and deleted by the keyboard, changes are
  announced, and each view in each theme is checked with axe.
- **Themeable** with CSS variables; styles live in a cascade layer, so your CSS always wins.
- TypeScript, SSR and the Next.js App Router, React 18 and 19.

## For AI assistants

The weekwise MCP server gives Claude, ChatGPT and other MCP clients exact calendar arithmetic and a
calendar in the chat where the user picks a time. Add it as a custom connector by URL, no sign-in:

```text
https://mcp.weekwise.dev
```

or run it locally: `claude mcp add weekwise -- npx -y @weekwise/mcp`. See
[AI agents](https://weekwise.dev/guides/ai-agents/); in the MCP Registry as `io.github.ivp-dev/weekwise`.

## Packages

| Package | Description |
| --- | --- |
| [`@weekwise/react`](packages/react) | React calendar component. |
| [`@weekwise/dom`](packages/dom) | The same calendar without a framework, rendered with plain DOM. |
| [`@weekwise/adapter-date-fns`](packages/adapters/date-fns) | `DateAdapter` backed by date-fns. |
| [`@weekwise/adapter-dayjs`](packages/adapters/dayjs) | `DateAdapter` backed by Day.js. |
| [`@weekwise/adapter-luxon`](packages/adapters/luxon) | `DateAdapter` backed by Luxon, with a time zone option. |
| [`@weekwise/adapter-temporal`](packages/adapters/temporal) | `DateAdapter` of `Temporal.ZonedDateTime`, in any time zone. No dependencies. |
| [`@weekwise/core`](packages/core) | Framework-agnostic core: the `DateAdapter` contract, types, event layout. No dependencies. You rarely install it yourself. |
| [`@weekwise/dnd`](packages/dnd) | Store over native HTML drag and drop, with optional React bindings. Independent of the calendar, usable in any project. |
| [`@weekwise/agent-tools`](packages/agent-tools) | Calendar tools for AI agents: free slots, conflicts, exact dates, as JSON Schema definitions and functions. |
| [`@weekwise/mcp`](packages/mcp) | MCP server with those tools and a calendar in the chat to pick a time. Hosted at `https://mcp.weekwise.dev`. |

```text
@weekwise/react ─┬─> @weekwise/core <── @weekwise/adapter-date-fns ──> date-fns
                 └─> @weekwise/dnd
@weekwise/dom ───> @weekwise/core
```

The UI packages never import a date library: you pass them an adapter.

## Quick start

### React

```bash
npm install @weekwise/react @weekwise/adapter-date-fns date-fns
```

```tsx
import { useState } from "react";
import Calendar, { DateLocalizationProvider } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";
import "@weekwise/react/styles.css";

type Event = { id: string; title: string; start: Date; end: Date };

export function Schedule({ initial }: { initial: Event[] }) {
  const [events, setEvents] = useState(initial);

  return (
    <DateLocalizationProvider adapter={DateFnsAdapter}>
      <Calendar
        items={events}
        eventKeyResolver={(event) => event.id}
        eventTimeFrameResolver={(event) => ({ start: event.start, end: event.end })}
        onEventChange={(event, start, end) =>
          setEvents((prev) => prev.map((e) => (e.id === event.id ? { ...e, start, end } : e)))
        }
        onEventCreate={(start, end) =>
          setEvents((prev) => [...prev, { id: crypto.randomUUID(), title: "New event", start, end }])
        }
        renderEvent={(event) => event.title}
      />
    </DateLocalizationProvider>
  );
}
```

Full props, localization and Next.js notes: [`packages/react`](packages/react/README.md).

### Without a framework

```bash
npm install @weekwise/dom @weekwise/adapter-date-fns date-fns
```

```ts
import { createCalendar } from "@weekwise/dom";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";
import "@weekwise/dom/styles.css";

let events: Event[] = [];

const calendar = createCalendar<Event>(container, {
  adapter: new DateFnsAdapter(),
  items: events,
  eventKeyResolver: (event) => event.id,
  eventTimeFrameResolver: (event) => ({ start: event.start, end: event.end }),
  renderEvent: (event) => event.title,
  onEventChange(event, start, end) {
    events = events.map((e) => (e.id === event.id ? { ...e, start, end } : e));
    calendar.update({ items: events });
  },
});
```

Full options, the instance API and styling: [`packages/dom`](packages/dom/README.md).

## Core concepts

### Events are your own objects

`items` is an array of anything. Two resolvers tell the calendar how to read it:

- `eventKeyResolver(item)` returns a unique, stable key;
- `eventTimeFrameResolver(item)` returns `{ start: Date; end: Date }`.

`renderEvent` gives an event's text, or a whole card of your own, in React and in the DOM
package; the calendar positions it.

### The calendar is controlled

Moving, resizing or creating an event does not change `items`. The calendar calls a callback
and waits for new `items`; if you don't apply the change, the event snaps back. This is the
place for validation, server calls and undo.

| Callback | When |
| --- | --- |
| `onEventChange(item, start, end, { allDay, occurrence })` | An event was moved or resized; `allDay` says whether it is all-day after the change, `occurrence` which occurrence of a recurring event it was. |
| `onEventCreate(start, end, { allDay })` | A new range was drawn on the timeline or along the row of all-day events, or a day was double-clicked. |
| `onEventEdit(item, occurrence?)`, `onEventDelete(item, occurrence?)` | Double-click or <kbd>Enter</kbd> on an event, and <kbd>Delete</kbd> on a focused event. |
| `onChangeView(view)`, `onChangeViewValue(date, view)` | The user switched the view or navigated. |

The view (`"day" | "week" | "month"`) and the visible date can be controlled
(`view`, `viewValue`) or, in React, left to the calendar (`defaultView`, `defaultViewValue`).

### Interactions

| Gesture | Result |
| --- | --- |
| Drag on an empty part of a day | creates an event |
| Drag an event | moves it to another day and/or time; the timeline scrolls near its edges |
| Drag the top or bottom edge (day/week) | changes the start or end, into other days too |
| Drag the left or right edge (month) | stretches the event over more or fewer days |
| Drag a bar of the all-day row, by its middle or its edges | moves or stretches the event by days; dropped on the timeline it becomes an hour |
| Drop an event of the timeline in the all-day row | makes it an all-day event |
| Arrow keys on a focused event | moves the focus to another event |
| <kbd>Alt</kbd> + arrows on a focused event | moves it by a day or a `timeStep`, in the month view by a day or a week |
| <kbd>Alt</kbd> + <kbd>Shift</kbd> + arrows on a focused event | moves its end by the same |
| <kbd>Esc</kbd> during a drag | cancels it |

Edits snap to `timeStep` minutes, an option of each view (15 by default). `timeFrame: { hourMin, hourMax }` limits
the visible hours and keeps edits inside them, `getIsDayDisabled(date)` blocks creating and
dropping on a day, and `disabled` turns every interaction off.

### Dates and localization

The calendar never formats, computes or even reads dates itself: an adapter does. Its date
type is the one the calendar takes and gives: `Date` with the date-fns, Day.js and Luxon
adapters, `Temporal.ZonedDateTime` with the Temporal one. Any other library works through the
`DateAdapter` interface ([how to write one](packages/core/README.md)).

```tsx
import { TemporalAdapter } from "@weekwise/adapter-temporal";

const adapter = new TemporalAdapter({ locale: "en-US", timeZone: "America/New_York" });

<DateLocalizationProvider adapter={adapter}>
  <Calendar
    items={meetings}
    eventTimeFrameResolver={(m) => ({ start: m.start, end: m.end })} // Temporal.ZonedDateTime
    onEventChange={(m, start, end) => save(m.id, start, end)} // Temporal.ZonedDateTime too
    renderEvent={(m) => m.title}
  />
</DateLocalizationProvider>
```

The adapter's locale localizes everything at once: month and weekday names, date and time
formats, the first day of the week (override it with `startWeek`) and the interface text.

```ts
import { de } from "date-fns/locale/de";

new DateFnsAdapter({ locale: de });
```

The visible words ("Today", "Day", "Week", "Month") come from the browser's `Intl` data,
so every locale gets them. The screen-reader labels of the navigation buttons and the "+3 more"
label have built-in translations for English, Russian, Ukrainian, German, French, Spanish,
Portuguese, Italian, Dutch, Polish, Turkish, Chinese, Japanese and Korean; other languages get `Intl` wording for the month arrows and "+3", and English for
the rest. Change any string with `messages`. Switching the adapter at
runtime re-renders the calendar in the new language and keeps the visible period.
Date formats can be overridden per adapter ([date-fns formats](packages/adapters/date-fns/README.md#formats)).

### Styling

Import the package stylesheet, then adjust it at the level you need:

1. **Theme variables** on the container or `:root`: `--ww-accent`, `--ww-event-bg`,
   `--ww-event-text`, `--ww-now`, `--ww-surface`, `--ww-radius` and more
   ([full list](packages/dom/README.md#styling)). Both UI packages use the same variables.
2. **Per event**: `renderEvent` returns the whole card. With the class `ww-event-card` it has the
   calendar's look, and variables set on it recolor one event.
3. **Your own CSS rules**: the built-in styles are in the `weekwise` cascade layer, so any
   unlayered CSS overrides them regardless of specificity.

### SSR

`@weekwise/react` renders on the server and hydrates without mismatches; browser-only parts
(drag and drop, popovers, the "now" line) appear after hydration. It ships with
`"use client"` for the Next.js App Router. See [Next.js](packages/react/README.md#nextjs).

## Development

This is a [pnpm](https://pnpm.io) workspace.

```bash
pnpm install
pnpm dev:react    # React component playground (Ladle)
pnpm dev:dom      # DOM demo page
pnpm dev:docs     # the weekwise.dev site (builds the packages first)
pnpm test         # unit tests in every package (Vitest)
pnpm test:e2e     # end-to-end tests (Playwright; E2E_REACT_PORT / E2E_DOM_PORT for other ports)
pnpm build        # build every package
pnpm typecheck    # TypeScript check in every package
pnpm lint         # oxlint, type-aware (pnpm lint:fix to autofix)
```

```text
packages/
  core/               @weekwise/core
  adapters/date-fns/  @weekwise/adapter-date-fns
  dnd/                @weekwise/dnd
  react/              @weekwise/react
  dom/                @weekwise/dom
apps/
  docs/               weekwise.dev: Astro Starlight site with live examples
internals/            not published: on the packages' public exports, as their users get them
  react-stories/      the React stories (Ladle)
  dom-demo/           the DOM demo page
  e2e/                end-to-end tests of both, on the stories and the demo (Playwright)
```

- `pnpm install` sets up a pre-commit hook that lints the staged files
  (`lint-staged` + `oxlint --fix`) and blocks the commit on errors.
- Dependency versions live in the `catalog` of `pnpm-workspace.yaml`: packages refer to them
  as `catalog:`, so every package uses the same version.
- In development and tests, packages import each other straight from source
  (paths in `tsconfig.base.json`, aliases in `vite.aliases.ts`), so nothing has to be built
  first. A new workspace package needs an entry in both.
- Logic shared by the UI packages goes into `@weekwise/core`, which stays free of
  frameworks and date libraries.

## Documentation site

`apps/docs` is the [weekwise.dev](https://weekwise.dev) site, built with
[Starlight](https://starlight.astro.build). Its live examples import the packages from the
workspace, so the site always shows the current code. Pages are MDX files in
`apps/docs/src/content/docs`; demos are in `apps/docs/src/components/demos`.

It is deployed by Cloudflare Workers Builds from the repository: build command
`pnpm --filter "@weekwise/docs..." build`, deploy command `npx wrangler deploy`, which serves
`apps/docs/dist` as static assets (see `wrangler.jsonc`).

## Publishing

Publish with pnpm, which swaps `workspace:^` and `catalog:` for real versions:

```bash
pnpm release      # build, typecheck, test, then pnpm -r publish --access public
```

## License

[MIT](LICENSE)
