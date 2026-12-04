# @weekwise/react

📖 **[Documentation and live examples](https://weekwise.dev/reference/react/)** on [weekwise.dev](https://weekwise.dev)

Day, week and month calendar for React with drag-and-drop event management.

## Features

- **Day / Week / Month views** with a toolbar for navigation and view switching
- **Drag and drop** events between days with auto-scroll
- **Resize events** to change their duration, into other days too: dragging the bottom edge
  into a later day makes the event run until then, like in macOS Calendar
- **Events across midnight** are drawn in every day they cover
- **Click and drag on the timeline** to create new events
- **Date navigator popover** for jumping to a specific day/week (built with floating-ui)
- **Pluggable date library**: the calendar talks to dates only through an adapter
- **React 18+** support, written in TypeScript

## Installation

The calendar needs a date adapter. The official one is built on date-fns:

```bash
npm install @weekwise/react @weekwise/adapter-date-fns date-fns
```

Import the stylesheet in your app:

```tsx
import "@weekwise/react/styles.css";
```

## Usage

Wrap your app (or the calendar) in a `DateLocalizationProvider` and give it an adapter:

```tsx
import { useState } from "react";
import Calendar, { DateLocalizationProvider } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";
import "@weekwise/react/styles.css";

type Event = {
  id: string;
  title: string;
  start: Date;
  end: Date;
};

const events: Event[] = [
  {
    id: "1",
    title: "Standup",
    start: new Date(2024, 4, 13, 9, 0),
    end: new Date(2024, 4, 13, 9, 30),
  },
];

function App() {
  const [items, setItems] = useState(events);

  return (
    <DateLocalizationProvider adapter={DateFnsAdapter}>
      <Calendar
        items={items}
        eventTimeFrameResolver={(event) => ({ start: event.start, end: event.end })}
        eventKeyResolver={(event) => event.id}
        onEventChange={(event, start, end) => {
          setItems((prev) =>
            prev.map((item) =>
              item.id === event.id ? { ...item, start, end } : item
            )
          );
        }}
      >
        {(event) => <div>{event.title}</div>}
      </Calendar>
    </DateLocalizationProvider>
  );
}
```

`adapter` accepts either a class (`DateFnsAdapter`) or a ready instance
(`new DateFnsAdapter({ locale: fr })`). Create the instance outside the component, or memoize it,
so the context value stays stable.

## Localization

One setting localizes everything: the adapter's locale. It drives month and weekday names,
date/time formats, the first day of the week and the interface text (buttons, labels).
The visible words ("Today", "Day", "Week", "Month") come from the browser's `Intl` data,
so every locale gets them. The screen-reader labels of the navigation buttons and the "+3 more"
label have built-in translations for English, Russian, Ukrainian, German, French, Spanish,
Portuguese, Italian, Dutch, Polish, Turkish, Chinese, Japanese and Korean; other languages get `Intl` wording for the month arrows and "+3", and English for
the rest.

```tsx
import { de } from "date-fns/locale/de";
import { enUS } from "date-fns/locale/en-US";
import { ru } from "date-fns/locale/ru";

const adapters = {
  en: new DateFnsAdapter({ locale: enUS }),
  ru: new DateFnsAdapter({ locale: ru }),
  de: new DateFnsAdapter({ locale: de }),
};

function App() {
  const [language, setLanguage] = useState<keyof typeof adapters>("ru");
  return (
    <DateLocalizationProvider adapter={adapters[language]}>
      <Calendar>{…}</Calendar>
    </DateLocalizationProvider>
  );
}
```

Switching the adapter re-renders the calendar in the new language and keeps the visible
period (the week is re-aligned if the new locale starts it on another day).

Change single strings, or polish a language without a built-in translation, with `messages`:

```tsx
<DateLocalizationProvider adapter={ptAdapter} messages={{
  today: "Hoje", day: "Dia", week: "Semana", month: "Mês",
  previous: "Anterior", next: "Próximo", chooseDate: "Escolher data",
  previousMonth: "Mês anterior", nextMonth: "Próximo mês", chooseView: "Visualização",
  more: (count) => `+${count} mais`,
  earlier: (count) => `Eventos anteriores: ${count}`,
  later: (count) => `Eventos posteriores: ${count}`,
}}>
```

`useMessages()` returns the resolved strings for your own components, e.g. an event editor.
The hour column is 64px wide, enough for 12-hour locales (`en-US`, `zh-CN`); change it with `--ww-time-column`.
Colors, the surface around the card and the "now" line use the same `--ww-*` theme variables as
`@weekwise/dom` (listed in its README). Event content is yours: style it in the render function.
The part of an event that continues from or into another day has `data-continues-before` /
`data-continues-after` on its element, e.g. to square its corners there.
A day/week event is a size container named `ww-event`, so content can fit short events (15
minutes is 11px high in a compact calendar) with a container query:

```css
@container ww-event (max-height: 25px) {
  .my-event { display: flex; align-items: center; padding-block: 0; line-height: 1; }
  .my-event__time { display: none; }
}
```

## Props

| Prop                        | Type                                          | Description                                                        |
| --------------------------- | --------------------------------------------- | ------------------------------------------------------------------ |
| `view`                      | `"day" \| "week" \| "month"`                  | Controlled current view.                                            |
| `defaultView`               | `"day" \| "week" \| "month"`                  | Initial view (defaults to `"week"`).                                |
| `viewValue`                 | `Date`                                        | Controlled visible date.                                            |
| `defaultViewValue`          | `Date`                                        | Initial visible date (defaults to today).                           |
| `startWeek`                 | `0 \| 1 \| ... \| 6`                          | First day of the week (defaults to the adapter's locale).           |
| `timeStep`                  | `number`                                      | Minutes per timeline step (defaults to `15`).                       |
| `timeFrame`                 | `{ hourMin?: number; hourMax?: number }`      | Visible hour range. When set, changes are constrained to the range. |
| `hideMinMaxTime`            | `boolean`                                     | Hides time outside the `timeFrame`.                                 |
| `items`                     | `TValue[]`                                    | Event data.                                                         |
| `eventTimeFrameResolver`    | `(item) => { start: Date; end: Date }`        | Resolves an item to its time span.                                  |
| `eventKeyResolver`          | `(item) => string \| number`                  | Resolves an item to a unique key.                                   |
| `disabled`                  | `boolean`                                     | Disables interactions.                                              |
| `scrollable`                | `boolean`                                     | Makes the timeline scrollable.                                      |
| `getIsDayDisabled`          | `(date: Date) => boolean`                     | Disables a day for event creation/drop.                             |
| `onEventChange`             | `(item, start, end) => void`                  | Called when an event is moved or resized.                           |
| `onEventCreate`             | `(start, end) => void`                        | Called when a new event is created on the timeline.                 |
| `onEventDelete`             | `(item) => void`                              | Called when an event is deleted.                                    |
| `onEventEdit`               | `(item) => void`                              | Called when an event is edited.                                     |
| `onChangeView`              | `(view) => void`                              | Called when the view changes.                                       |
| `onChangeViewValue`         | `(viewValue, currentView) => void`            | Called when the visible date changes.                               |
| `pointerPreviewFormat`      | `(from, to) => ReactNode`                     | Customizes the drag/resize preview label.                           |
| `children`                  | `(item, view, part) => ReactNode`             | Renders an event item. `part` (`{ isStart, isEnd }`) says whether the card continues from / into another day, to flatten its edges there. |

Any other props are spread onto the root `div`.

## Next.js

Works with the App Router (tested with Next.js 16 and React 19, including static
prerendering). The package ships with a `"use client"` directive.

Render the calendar from a **Client Component**: its `children` is a render
function and the `adapter` is a class, and neither can be passed from a Server
Component.

```tsx
// app/schedule/Schedule.tsx
"use client";

import Calendar, { DateLocalizationProvider } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

export default function Schedule() {
  return (
    <DateLocalizationProvider adapter={DateFnsAdapter}>
      <Calendar>{(event) => <div>{event.title}</div>}</Calendar>
    </DateLocalizationProvider>
  );
}
```

```tsx
// app/schedule/page.tsx (a Server Component)
import Schedule from "./Schedule";
import "@weekwise/react/styles.css";

export default function Page() {
  return <Schedule />;
}
```

The calendar renders on the server and hydrates without mismatches: browser-only
parts (drag and drop, popovers, the "now" line) appear after hydration.

Note that a statically prerendered page is rendered at build time, when "today"
may be a different day than when it is viewed. If you show the current week
without a fixed `viewValue`, render the page dynamically
(`export const dynamic = "force-dynamic"`) so the server and the browser agree
on the date.

## Custom date library

Any object implementing the `DateAdapter` interface from `@weekwise/core` works as
an adapter. Adapters for date-fns, Day.js, Luxon and Temporal are ready; see
[`@weekwise/core`](../core/README.md) to write your own.

The calendar's date type follows the adapter: with `@weekwise/adapter-temporal`, `viewValue`,
`eventTimeFrameResolver`, `onEventChange` and the other date props are
`Temporal.ZonedDateTime`s. TypeScript infers it from the props; give it explicitly when it
cannot: `<Calendar<Meeting, Temporal.ZonedDateTime> …>`. Read the adapter in your own
components with `useDateUtils<Temporal.ZonedDateTime>()`.

## License

MIT
