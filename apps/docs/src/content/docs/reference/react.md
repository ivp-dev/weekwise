---
title: "@weekwise/react"
description: Every prop of the React calendar, and Next.js notes.
sidebar:
  order: 1
---

```tsx
import Calendar, { DateLocalizationProvider, useDateUtils, useMessages } from "@weekwise/react";
import "@weekwise/react/styles.css";
```

## Props


| Prop                        | Type                                          | Description                                                        |
| --------------------------- | --------------------------------------------- | ------------------------------------------------------------------ |
| `view`                      | `"day" \| "week" \| "month"`                  | Controlled current view.                                            |
| `defaultView`               | `"day" \| "week" \| "month"`                  | Initial view (defaults to `"week"`, or the first view offered without week). |
| `viewValue`                 | `Date`                                        | Controlled visible date.                                            |
| `defaultViewValue`          | `Date`                                        | Initial visible date (defaults to today).                           |
| `startWeek`                 | `0 \| 1 \| ... \| 6`                          | First day of the week (defaults to the adapter's locale).           |
| `timeStep`                  | `number`                                      | Minutes per timeline step (defaults to `15`); a view may have its own (see Views). |
| `timeFrame`                 | `{ hourMin?: number; hourMax?: number }`      | Visible hour range. When set, edits stay inside it and cannot go into the past, in every view. An event across midnight starts and ends inside it; the hours between are not checked. |
| `hideMinMaxTime`            | `boolean`                                     | Hides time outside the `timeFrame`.                                 |
| `items`                     | `TValue[]`                                    | Event data.                                                         |
| `eventTimeFrameResolver`    | `(item) => { start: Date; end: Date }`        | Resolves an item to its time span.                                  |
| `eventKeyResolver`          | `(item) => string \| number`                  | Resolves an item to a unique key.                                   |
| `eventAllDayResolver`       | `(item) => boolean`| Tells an all-day event: it shows in a row above the timeline (see All-day events). Without it there is no row. |
| `eventRecurrenceResolver`   | `(item) => Recurrence \| string \| null \| undefined` | How an item repeats: a rule or RRULE text (see Recurring events). Each occurrence on screen is an event of its own. |
| `disabled`                  | `boolean`                                     | Disables interactions.                                              |
| `scrollable`                | `boolean`                                     | Makes the timeline scrollable.                                      |
| `getIsDayDisabled`          | `(date: Date) => boolean`                     | Disables a day for event creation/drop.                             |
| `onEventChange`             | `(item, start, end, { allDay, occurrence }) => void` | Called when an event is moved or resized. `allDay` says whether it is all-day after the change; `occurrence` which occurrence of a recurring event it was. |
| `onEventCreate`             | `(start, end, { allDay }) => void`            | Called when a new event is drawn on the timeline or along the row of all-day events, or a day is double-clicked. |
| `acceptExternalDrop`        | `(types) => boolean`                          | Whether the calendar takes a drag from elsewhere, by its types (`types.has(type)`): an item of the page dragged with the `dragAndDrop` store, an event of another calendar (`WEEKWISE_EVENT_TYPE`), or text or files from another app. Without it the calendar takes none. |
| `onExternalDrop`            | `({ start, end, allDay, items }) => void`     | Called when something `acceptExternalDrop` took is dropped: on the timeline it lasts `externalDropDuration` from the step under the pointer, on a day of the month or of the row of all-day events it is all-day. An event of another calendar on the same store keeps its length (on the timeline, with the point it was grabbed at under the pointer, across midnight into the days after), its days, and on a month day its time; it is not cut to fit, so it is refused where it would start or end outside a time frame or reach a disabled day. Read `items` with `getText(type)` or `getFile()`. |
| `externalDropDuration`      | `number`                                      | Minutes a drop from elsewhere lasts on the timeline (defaults to `60`); an event of another calendar keeps its own. |
| `renderExternalDrop` | `(drag, view, part) => ReactNode` | Content of a drag from elsewhere where it would land, on the timeline or on a day of the month, drawn as a moved event is, in every day it reaches. `drag` is `{ types, event }`, `event` the `WEEKWISE_EVENT_TYPE` data of another calendar's event or `null`; `part.preview` is where it would be. Where it cannot land it is drawn blocked under the pointer. Returning nothing highlights the place instead, only where it can land. |
| `dragAndDrop`               | `DragAndDropApi`                              | The page's drag and drop store (`createDragAndDropApi({ input: "pointer" })`), taken on mount: the page's drag sources drop on the calendar, its events on the page's drop targets. Defaults to a store of its own. |
| `onEventDelete`             | `(item, occurrence?) => void`                 | Called when an event is deleted; `occurrence` for a recurring event. |
| `onEventEdit`               | `(item, occurrence?) => void`                 | Called when an event is edited; `occurrence` for a recurring event. |
| `onChangeView`              | `(view) => void`                              | Called when the view changes.                                       |
| `onChangeViewValue`         | `(viewValue, currentView) => void`            | Called when the visible date changes.                               |
| `pointerPreviewFormat`      | `(from, to) => ReactNode`                     | Customizes the drag/resize preview label.                           |
| `renderEvent`               | `(item, view, part) => ReactNode`             | **Required.** Renders an event item. `part` (`{ isStart, isEnd, allDay, occurrence?, preview? }`) says whether the card continues from / into another day, to flatten its edges there, whether the event is all-day, which occurrence of a recurring event it is, and, while the event is moved or resized, where it would be (`preview`: `{ start, end, allDay }`), to show its new time. |
| `views`                     | `{ day?, week?, month? }`                     | Options of the views (see Views).                                                      |
| `sidebar` | `sidebar({ … })` | A sidebar with a date picker and your content (see Sidebar). |

Any other props are spread onto the root `div`.

## Views

`views` gives the views options. Here the week has 30-minute steps and the month shows a count
of events per day:

```tsx
<Calendar
  items={events}
  renderEvent={(event) => event.title}
  views={{
    week: { timeStep: 30 },
    month: {
      renderDay: (date, items) => (items.length ? `${items.length} events` : null),
      onDayClick: (date) => openDay(date),
    },
  }}
/>
```

| Key     | Value                                                                                                     |
| ------- | --------------------------------------------------------------------------------------------------------- |
| `day`   | `{ timeStep }`: minutes per timeline step in this view, over the calendar's `timeStep`. |
| `week`  | `{ timeStep }`, as for `day`.                                                                  |
| `month` | `{ renderDay, onDayClick }`. `renderDay(date, items)`: content of a day in place of its event bars, e.g. a count; gets the events that touch the day. `onDayClick(date)`: a day was clicked, or Enter or Space was pressed on it; with it the day cells are buttons. |
| `year`  | `{ renderDay, onDayClick }`: see Year view. |

Every view is offered: day, week, month and year. To offer only some, use `CalendarBase` (see Choosing views).

`renderDay`'s items are of your event type, inferred from `items`. A new `views` object on each
render is fine: nothing needs memoizing.

## Choosing views

`Calendar` offers day, week, month and year, and has all of them in your bundle. To offer only some, use
`CalendarBase` with the views you import: it takes the same props, and `views` holds the views
themselves.

```tsx
import { CalendarBase, monthView, weekView } from "@weekwise/react";

<CalendarBase<Event>
  items={events}
  renderEvent={(event) => event.title}
  views={{
    week: weekView({ timeStep: 30 }),
    month: monthView({ renderDay: (date, items) => items.length }),
  }}
/>;
```

Only the views given are offered: here week and month. With one view the switch is hidden. The
tabs always go day, week, month, year. A `view` that is not offered shows as week, or as the first view
offered without week.

`dayView()` and `weekView()` take the day and week options, `monthView()` the month's. Give
`CalendarBase` your event type, `<CalendarBase<Event>>`, and `renderDay`'s items are `Event[]`:
TypeScript does not carry it into the view from `items`. Views made apart from the calendar take it
from their type, `const views: CalendarBaseViews<Event> = { … }`. Leaving the month out saves about
4 KB gzipped; a calendar with only the month, about 9 KB. `styles.css` still holds the styles of
every view.

## Year view

The twelve months side by side, a dot on each day with events, stronger from three. `Calendar`
offers it, with its options in `views.year`; with `CalendarBase`, `yearView()` adds it:

```tsx
import { CalendarBase, dayView, monthView, weekView, yearView } from "@weekwise/react";

<CalendarBase<Event>
  items={events}
  renderEvent={(event) => event.title}
  views={{ day: dayView(), week: weekView(), month: monthView(), year: yearView() }}
/>;
```

A clicked day opens in the day view, else the week view, else the month view, whichever is
offered; a month's name opens the month view. The toolbar goes a year back or forward. One day is in
the tab order, today or 1 January; the arrow keys move between days.

| Option       | Value                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| `renderDay`  | `(date, items) => ReactNode`: the mark under a day's number in place of the dot, e.g. a count. Called for every day; gets the events that touch it. |
| `onDayClick` | `(date) => void`: a day was clicked, or Enter or Space was pressed on it, in place of opening it.         |

## Sidebar

A column beside the calendar with a date picker, and your content around it.
`sidebar()` adds it to `Calendar` or `CalendarBase`; without it the calendar has none, and its code
stays out of your bundle.

```tsx
import { Calendar, sidebar } from "@weekwise/react";

<Calendar<Event>
  items={events}
  renderEvent={(event) => event.title}
  sidebar={sidebar({
    mode: "offcanvas",
    // the date picker (`children`) between your content
    render: ({ children, close }) => (
      <>
        <button onClick={close}>New event</button>
        {children}
        <CalendarList />
      </>
    ),
  })}
/>;
```

`render` gets the date picker as `children`, to place among your content where you like; without
`render` the sidebar is the date picker alone, and a `render` that leaves it out has none. The date picker is at the calendar's view: days to pick a day in the day view, a week in the week
view, months in the month view, years in the year view. It shows the period the calendar shows and
follows it; a pick moves the calendar there. Its title zooms out.

| Option          | Value                                                                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`          | `"static"` (default): always beside the calendar. `"offcanvas"`: slides in over the calendar from a button at the start of the toolbar, and closes on Escape, a press beside it or a day picked. |
| `open`          | `boolean`: whether a sidebar that slides in is shown, controlled with `onOpenChange`.                                                                     |
| `defaultOpen`   | `boolean`: shown at first, when `open` is not given. Defaults to `false`.                                                                                |
| `onOpenChange`  | `(open) => void`: a sidebar that slides in was opened or closed.                                                                                         |
| `render` | `({ children, close }) => ReactNode`: the sidebar's content, with the date picker (`children`) where you place it. `close()` closes a sidebar that slides in. Defaults to the date picker alone. |

`--ww-sidebar-width` sets its width: 248px beside the calendar, 288px when it slides in.

## Next.js

Works with the App Router (tested with Next.js 16 and React 19, including static
prerendering). The package ships with a `"use client"` directive.

Render the calendar from a **Client Component**: its `renderEvent` is a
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
      <Calendar renderEvent={(event) => <div>{event.title}</div>} />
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
[`@weekwise/core`](/guides/date-adapters/#your-own-adapter) to write your own.

The calendar's date type follows the adapter: with `@weekwise/adapter-temporal`, `viewValue`,
`eventTimeFrameResolver`, `onEventChange` and the other date props are
`Temporal.ZonedDateTime`s. TypeScript infers it from the props; give it explicitly when it
cannot: `<Calendar<Meeting, Temporal.ZonedDateTime> …>`. Read the adapter in your own
components with `useDateUtils<Temporal.ZonedDateTime>()`.
