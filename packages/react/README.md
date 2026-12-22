# @weekwise/react

📖 **[Documentation and live examples](https://weekwise.dev/reference/react/)** on [weekwise.dev](https://weekwise.dev)

Day, week, month, year and agenda calendar for React with drag-and-drop event management.

## Features

- **Day / Week / Month views** with a toolbar for navigation and view switching
- **Drag and drop** events between days with auto-scroll
- **Resize events** to change their duration, into other days too: dragging the bottom edge
  into a later day makes the event run until then, like in macOS Calendar
- **Events across midnight** are drawn in every day they cover
- **Go through events by the arrow keys**: the events are one stop of <kbd>Tab</kbd>
- **Move and resize events by the keyboard**: <kbd>Alt</kbd> + arrows, and with <kbd>Shift</kbd> the end of the event
- **Resources**: a column for each person, room or machine in the day and week views; drag events between them
- **Three days in place of the week**, or a week without its weekend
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
        renderEvent={(event) => event.title}
      />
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
import { fr } from "date-fns/locale/fr";

const adapters = {
  en: new DateFnsAdapter({ locale: enUS }),
  fr: new DateFnsAdapter({ locale: fr }),
  de: new DateFnsAdapter({ locale: de }),
};

function App() {
  const [language, setLanguage] = useState<keyof typeof adapters>("fr");
  return (
    <DateLocalizationProvider adapter={adapters[language]}>
      <Calendar renderEvent={…} />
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
  previousYear: "Ano anterior", nextYear: "Próximo ano", previousYears: "Anos anteriores",
  nextYears: "Próximos anos", chooseMonth: "Escolher mês", chooseYear: "Escolher ano",
  more: (count) => `+${count} mais`,
  earlier: (count) => `Eventos anteriores: ${count}`,
  later: (count) => `Eventos posteriores: ${count}`,
}}>
```

`useMessages()` returns the resolved strings for your own components, e.g. an event editor.
The hour column is 64px wide, enough for 12-hour locales (`en-US`, `zh-CN`); change it with `--ww-time-column`.
Colors, the surface around the card and the "now" line use the same `--ww-*` theme variables as
`@weekwise/dom` (listed in its README).
Ready themes: import `@weekwise/react/themes/fjord.css` (also `paper`, `midnight`) and put
`ww-theme-fjord` on an element around the calendar; your own variables still win. Event content is yours: style it in the render function.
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
| `view`                      | `"day" \| "week" \| "month" \| "year" \| "agenda"`                  | Controlled current view.                                            |
| `defaultView`               | `"day" \| "week" \| "month" \| "year" \| "agenda"`                  | Initial view (defaults to `"week"`, or the first view offered without week). |
| `viewValue`                 | `Date`                                        | Controlled visible date.                                            |
| `defaultViewValue`          | `Date`                                        | Initial visible date (defaults to today).                           |
| `startWeek`                 | `0 \| 1 \| ... \| 6`                          | First day of the week (defaults to the adapter's locale).           |
| `hiddenDays` | `WeekDay[]` | Days of the week the week, month and agenda views leave out, e.g. `[0, 6]` for weekends, and the arrows of the day view go over (see [Days shown](https://weekwise.dev/guides/days/)). |
| `timeFrame`                 | `{ hourMin?: number; hourMax?: number }`      | Visible hour range. When set, edits stay inside it and cannot go into the past, in every view. An event across midnight starts and ends inside it; the hours between are not checked. |
| `allowAcrossMidnight` | `boolean` | Whether the user may take an event across midnight (default `true`). With `false` a resized edge stays in the event's days, a drop from elsewhere across midnight is refused, and in the month view an event at a time of day is not stretched into other days; events across midnight in `items` show and move as they are. |
| `items`                     | `TValue[]`                                    | Event data.                                                         |
| `eventTimeFrameResolver`    | `(item) => { start: Date; end: Date }`        | Resolves an item to its time span.                                  |
| `eventKeyResolver`          | `(item) => string \| number`                  | Resolves an item to a unique key.                                   |
| `eventAllDayResolver`       | `(item) => boolean`| Tells an all-day event: it shows in a row above the timeline (see All-day events). Without it there is no row. |
| `eventRecurrenceResolver`   | `(item) => Recurrence \| string \| null \| undefined` | How an item repeats: a rule or RRULE text (see Recurring events). Each occurrence on screen is an event of its own. |
| `resources` | `CalendarResource[]` | What events belong to, people or rooms: `{ id, title }` each. The day and week views show a column for each with their `resources` option (see [Resources](https://weekwise.dev/guides/resources/)). |
| `eventResourceResolver` | `(item) => ResourceKey \| ResourceKey[] \| null \| undefined` | The id of the resource an item belongs to, or of several. |
| `disabled`                  | `boolean`                                     | Read-only mode: no event can be created, moved, resized, opened (double click, Enter) or deleted (Delete), and nothing dragged from outside is taken. Navigating and switching views still work. To lock only some days, use `getIsDayDisabled`.                                              |
| `scrollable`                | `boolean`                                     | Makes the timeline scrollable.                                      |
| `getIsDayDisabled`          | `(date: Date) => boolean`                     | Disables a day for event creation/drop.                             |
| `onEventChange`             | `(item, start, end, { allDay, occurrence, resources }) => void` | Called when an event is moved or resized. `allDay` says whether it is all-day after the change; `occurrence` which occurrence of a recurring event it was. `resources`, in a calendar with `resources`, is everything it belongs to after the change. |
| `onEventCreate`             | `(start, end, { allDay, resources }) => void`            | Called when a new event is drawn on the timeline or along the row of all-day events, or a day is double-clicked. `resources`: what its column is of, in a calendar with `resources`. |
| `acceptExternalDrop`        | `(types) => boolean`                          | Whether the calendar takes a drag from elsewhere, by its types (`types.has(type)`): an item of the page dragged with the `dragAndDrop` store, an event of another calendar (`WEEKWISE_EVENT_TYPE`), or text or files from another app. Without it the calendar takes none. |
| `onExternalDrop`            | `({ start, end, allDay, resources, items }) => void`     | Called when something `acceptExternalDrop` took is dropped: on the timeline it lasts `externalDropDuration` from the step under the pointer, on a day of the month or of the row of all-day events it is all-day. An event of another calendar on the same store keeps its length (on the timeline, with the point it was grabbed at under the pointer, across midnight into the days after), its days, and on a month day its time; it is not cut to fit, so it is refused where it would start or end outside a time frame or reach a disabled day. Read `items` with `getText(type)` or `getFile()`. |
| `externalDropDuration`      | `number`                                      | Minutes a drop from elsewhere lasts on the timeline (defaults to `60`); an event of another calendar keeps its own. |
| `renderExternalDrop` | `(drag, view, part) => ReactNode` | Content of a drag from elsewhere where it would land, on the timeline or on a day of the month, drawn as a moved event is, in every day it reaches. `drag` is `{ types, event }`, `event` the `WEEKWISE_EVENT_TYPE` data of another calendar's event or `null`; `part.preview` is where it would be. Where it cannot land it is drawn blocked under the pointer. Returning nothing highlights the place instead, only where it can land. |
| `dragAndDrop`               | `DragAndDropApi`                              | The page's drag and drop store (`createDragAndDropApi({ input: "pointer" })`), taken on mount: the page's drag sources drop on the calendar, its events on the page's drop targets. Defaults to a store of its own. |
| `onEventDelete`             | `(item, occurrence?) => void`                 | Delete or Backspace was pressed on a focused event; `occurrence` for a recurring event. |
| `onEventEdit`               | `(item, occurrence?) => void`                 | An event was double-clicked or Enter was pressed on it; `occurrence` for a recurring event. |
| `onChangeView`              | `(view) => void`                              | Called when the view changes.                                       |
| `onChangeViewValue`         | `(viewValue, currentView) => void`            | Called when the visible date changes.                               |
| `pointerPreviewFormat`      | `(from, to) => ReactNode`                     | Customizes the drag/resize preview label.                           |
| `renderEvent`               | `(item, view, part) => ReactNode`             | Renders an event's card; defaults to its key. An element is the whole card, with the calendar's look if it has the class `ww-event-card`; text is shown in the calendar's card. `part` (`{ isStart, isEnd, allDay, occurrence?, preview? }`) says whether the card continues from / into another day, to flatten its edges there, whether the event is all-day, which occurrence of a recurring event it is, and, while the event is moved or resized, where it would be (`preview`: `{ start, end, allDay }`), to show its new time. |
| `views`                     | `{ day?, week?, month?, year?, agenda? }`                     | Options of the views (see Views).                                                      |
| `renderDateNavigator` | `() => ReactNode` | Your content in place of the toolbar's date navigator, e.g. a sidebar (see Date navigator). |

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
| `day`   | `{ timeStep, hourHeight, hideMinMaxTime, resources }`. `timeStep`: minutes that drawing, moving and resizing an event snap to (defaults to `15`). `hourHeight`: height of an hour in pixels (defaults to `60`, `44` in a compact calendar, `40` in a narrow one). `hideMinMaxTime`: hides the hours outside `timeFrame`. `resources`: `true` for a column for each of the calendar's `resources`. |
| `week`  | The same as for `day`, with `days` as well, and `resources` is the order of the columns: `"byDay"`, each day split between the resources, or `"byResource"`, each resource with its week. `days`: shows as many days in a row in place of the week, from any day; the arrows go by as many. |
| `month` | `{ renderDay, onDayClick, timeStep }`. `renderDay(date, items)`: content of a day in place of its event bars, e.g. a count; gets the events that touch the day. `onDayClick(date)`: a day was clicked, or Enter or Space was pressed on it; with it the day cells are buttons. `timeStep`: minutes that the start of an event created by a double click is rounded up to (defaults to `15`). |
| `year`  | `{ renderDay, onDayClick }`: see Year view. |
| `agenda` | `{ period, emptyDays }`: see Agenda. |

Every view is offered: day, week, month, year and agenda. To offer only some, use `CalendarBase` (see Choosing views).

`renderDay`'s items are of your event type, inferred from `items`. A new `views` object on each
render is fine: nothing needs memoizing.

## Choosing views

`Calendar` offers day, week, month, year and agenda, and has all of them in your bundle. To offer only some, use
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
tabs always go day, week, month, year, agenda. A `view` that is not offered shows as week, or as the first view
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

## Agenda

The events of a month as a list, day by day, opened at today. `Calendar`
offers it, with its options in `views.agenda`; with `CalendarBase`, `agendaView()` adds it:

```tsx
import { CalendarBase, agendaView, dayView } from "@weekwise/react";

<CalendarBase<Event>
  defaultView="agenda"
  items={events}
  renderEvent={(event) => event.title}
  views={{ day: dayView(), agenda: agendaView({ period: "week" }) }}
/>;
```

The calendar writes the time of each event beside its card, and an event of several days is listed
in each of them. A date opens in the day view, else the week view. The arrow keys go through the
events, and with Alt they move the focused one; events are not dragged here.

| Option      | Value                                                                                                      |
| ----------- | ---------------------------------------------------------------------------------------------------------- |
| `period`    | `"month"` or `"week"`: what it lists, and how far the arrows of the toolbar go (defaults to `"month"`).    |
| `emptyDays` | `true` lists the days without events too; without it only today is listed when empty.                      |

## Date navigator

The toolbar's date navigator is the period's heading, a button with the date picker in a popover.
`renderDateNavigator` puts your content in its place, built from the calendar's parts:
`DateNavigator` (the heading, with its popover or alone with `picker={false}`) and `DatePicker`
(the date picker, always open). Both follow the calendar: the date picker is at its view (days to
pick a day in the day view, a week in the week view, months in the month view, years in the year
view, its month or week in the agenda), shows the period it shows, and a pick moves the calendar there. Its title zooms out.

A sidebar: the heading alone, and the date picker in a column of yours, rendered with
`createPortal` in the calendar's element, which its `ref` gives you. There it is a column beside the
calendar, as tall as it, with its theme and font.

```tsx
import { Calendar, DateNavigator, DatePicker } from "@weekwise/react";

function SidebarNavigator() {
  const calendar = useContext(CalendarElement); // from <Calendar ref={setCalendar} />
  return (
    <>
      <DateNavigator picker={false} />
      {calendar &&
        createPortal(
          <aside className="my-sidebar">
            <button>New event</button>
            <DatePicker compact />
            <CalendarList />
          </aside>,
          calendar
        )}
    </>
  );
}

<Calendar<Event>
  ref={setCalendar}
  items={events}
  renderEvent={(event) => event.title}
  renderDateNavigator={() => <SidebarNavigator />}
/>;
```

A sidebar that slides in: a button of yours before `<DateNavigator />`, and `<DatePicker compact
onPick={close} />` in a drawer of yours (e.g. a `<dialog>`) in the calendar's element.

| `DateNavigator` prop | Value                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `picker`             | `boolean`: opens the date picker in a popover. `false`: the heading alone. Defaults to `true`. |
| `renderHeading`      | `(date, view) => ReactNode`: the heading, in place of the period's.                       |

| `DatePicker` prop | Value                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------- |
| `compact`         | `boolean`: smaller, its title before the arrows, e.g. for a column. Defaults to `false`.      |
| `onPick`          | `() => void`: a date was picked, after the calendar moved there, e.g. to close your drawer.  |
| `className`       | `string`                                                                                      |

An element of yours in the calendar's element is `--ww-sidebar-width` wide (248px) with 16px after
it; the calendar's rules for it have no weight, so a width or margin of yours wins. A `<dialog>` or
a `[popover]` takes no column.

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
      <Calendar renderEvent={(event) => event.title} />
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
