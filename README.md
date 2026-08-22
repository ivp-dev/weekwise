# react-schedule-calendar

A day, week and month calendar component for React with drag-and-drop event management.

## Features

- **Day / Week / Month views** with a toolbar for navigation and view switching
- **Drag and drop** events between days with auto-scroll
- **Resize events** to change their duration
- **Click and drag on the timeline** to create new events
- **Date navigator popover** for jumping to a specific day/week (built with floating-ui)
- **React 18+** support
- Written in TypeScript with zero internal dependencies

## Installation

```bash
npm install react-schedule-calendar
```

Import the stylesheet in your app:

```tsx
import "react-schedule-calendar/styles.css";
```

## Usage

Wrap your app (or the calendar) in a `DateLocalizationProvider`:

```tsx
import { useState } from "react";
import Calendar, {
  DateLocalizationAdapter,
  DateLocalizationProvider,
} from "react-schedule-calendar";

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
    <DateLocalizationProvider adapter={DateLocalizationAdapter}>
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

## Props

| Prop                        | Type                                          | Description                                                        |
| --------------------------- | --------------------------------------------- | ------------------------------------------------------------------ |
| `view`                      | `"day" \| "week" \| "month"`                  | Controlled current view.                                            |
| `defaultView`               | `"day" \| "week" \| "month"`                  | Initial view (defaults to `"week"`).                                |
| `viewValue`                 | `Date`                                        | Controlled visible date.                                            |
| `defaultViewValue`          | `Date`                                        | Initial visible date (defaults to today).                           |
| `startWeek`                 | `0 \| 1 \| ... \| 6`                          | First day of the week (defaults to `1`, Monday).                    |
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
| `children`                  | `(item, view) => ReactNode`                   | Renders an event item.                                              |

Any other props are spread onto the root `div`.

## Next.js

The calendar renders entirely on the client and ships with a `"use client"`
directive, so it works out of the box with the Next.js App Router. Import it as
usual — no need to wrap it in your own client component:

```tsx
import Calendar, {
  DateLocalizationAdapter,
  DateLocalizationProvider,
} from "react-schedule-calendar";
import "react-schedule-calendar/styles.css";
```

The component is SSR-safe: it renders on the server and only mounts
browser-only features (drag and drop, popovers, the "now" timeline) on the
client after hydration.

## Localization

The calendar relies on the `DateLocalizationProvider` context for all date
operations. Provide `DateLocalizationAdapter` (powered by `date-fns`) or extend
the adapter to customize formats and languages.

## Development

```bash
npm install
npm run ladle:serve   # component playground (Ladle)
npm test              # unit tests (Vitest)
npm run test:e2e      # end-to-end tests (Playwright)
npm run build         # library build + type declarations
npm run typecheck     # TypeScript check
```

## License

MIT