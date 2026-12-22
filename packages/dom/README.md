# @weekwise/dom

📖 **[Documentation and live examples](https://weekwise.dev/reference/dom/)** on [weekwise.dev](https://weekwise.dev)

Day, week, month, year and agenda calendar with drag-and-drop events, rendered with plain DOM.
No framework, and no date library of its own: you plug one in through an adapter.

## Installation

```bash
npm install @weekwise/dom @weekwise/adapter-date-fns date-fns
```

## Usage

```ts
import { createCalendar } from "@weekwise/dom";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";
import "@weekwise/dom/styles.css";

type Event = { id: string; title: string; start: Date; end: Date };

let events: Event[] = [
  { id: "1", title: "Standup", start: new Date(2024, 4, 13, 9), end: new Date(2024, 4, 13, 9, 30) },
];

const calendar = createCalendar<Event>(document.getElementById("calendar")!, {
  adapter: new DateFnsAdapter(),
  items: events,
  eventKeyResolver: (event) => event.id,
  eventTimeFrameResolver: (event) => ({ start: event.start, end: event.end }),
  renderEvent: (event) => event.title,
  onEventChange(event, start, end) {
    events = events.map((e) => (e.id === event.id ? { ...e, start, end } : e));
    calendar.update({ items: events });
  },
  onEventCreate(start, end) {
    events = [...events, { id: crypto.randomUUID(), title: "New event", start, end }];
    calendar.update({ items: events });
  },
});
```

The calendar fills its container, so give the container a height (or set
`scrollable: true` to scroll the timeline inside it).

The calendar never changes your data itself: callbacks tell you what the user did,
and you pass the new `items` back with `update()`. If you ignore a change, the
event snaps back.

### Interactions

| Gesture | Result |
| --- | --- |
| Drag on an empty part of a day | `onEventCreate` |
| Drag an event | `onEventChange` (new day and/or time) |
| Drag the top or bottom edge of an event | `onEventChange` (new start or end) |
| Double-click an empty month day | `onEventCreate` (one hour, from the next `timeStep` after now) |
| Drag a bar along the row of all-day events, or by its edge | `onEventChange` (new days, `{ allDay: true }`) |
| Drag along the empty row of all-day events, or double-click a day of it | `onEventCreate` (whole days, `{ allDay: true }`) |
| Drop an all-day event on the timeline | `onEventChange` (one hour, `{ allDay: false }`) |
| Drop an event of the timeline in the row of all-day events | `onEventChange` (whole days, `{ allDay: true }`) |
| Drop an item of the page, text or files of another app, or an event of another calendar | `onExternalDrop`, when `acceptExternalDrop` takes it |
| Drag an event onto a drop target of the page (shared `dragAndDrop` store) | the target gets `WEEKWISE_EVENT_TYPE` JSON: `{ key, start, end, allDay, grab? }` (`grab`: minutes from the start to where it was grabbed on the timeline) |
| Double-click an event, or <kbd>Enter</kbd> on it | `onEventEdit` |
| <kbd>Delete</kbd> / <kbd>Backspace</kbd> on a focused event | `onEventDelete` |
| Arrow keys on a focused event | moves the focus to another event |
| <kbd>Alt</kbd> + arrows on a focused event | `onEventChange`: moves it by a day or a `timeStep`, in the month view by a day or a week, in a day with columns of resources to the next one |
| <kbd>Alt</kbd> + <kbd>Shift</kbd> + arrows on a focused event | `onEventChange`: moves its end by the same |
| <kbd>Esc</kbd> during a drag | cancels it |

## Options

| Option | Type | Description |
| --- | --- | --- |
| `adapter` | `DateAdapter` | **Required.** Date adapter, e.g. `new DateFnsAdapter()`. |
| `items` | `TValue[]` | Event data. |
| `eventTimeFrameResolver` | `(item) => { start: Date; end: Date }` | Resolves an item to its time span. |
| `eventKeyResolver` | `(item) => string \| number` | Resolves an item to a unique key. |
| `eventAllDayResolver` | `(item) => boolean` | Tells an all-day event: it shows in a row above the timeline. Without it there is no row. |
| `eventRecurrenceResolver` | `(item) => Recurrence \| string \| null \| undefined` | How an item repeats: a rule or RRULE text (see Recurring events). Each occurrence on screen is an event of its own. |
| `resources` | `CalendarResource[]` | What events belong to, people or rooms: `{ id, title }` each. The day and week views show a column for each with their `resources` option (see [Resources](https://weekwise.dev/guides/resources/)). |
| `eventResourceResolver` | `(item) => ResourceKey \| ResourceKey[] \| null \| undefined` | The id of the resource an item belongs to, or of several. |
| `renderEvent` | `(item, view, part) => string \| Node` | An event's card; defaults to its key. An element is the whole card, with the calendar's look if it has the class `ww-event-card`; text is shown in the calendar's card. Strings are inserted as text, never as HTML. `part` (`{ isStart, isEnd, allDay, occurrence?, preview? }`) says which part of the event is drawn, which occurrence of a recurring event, and, while the event is moved or resized, where it would be (`preview`: `{ start, end, allDay }`), to show its new time. |
| `views` | `{ day?, week?, month?, year?, agenda? }` | Options of the views (see Views). |
| `renderDateNavigator` | `({ dateNavigator, datePicker }) => Node \| string \| null` | Your content in place of the toolbar's date navigator, e.g. a sidebar (see Date navigator). |
| `view` | `"day" \| "week" \| "month" \| "year" \| "agenda"` | Current view (defaults to `"week"`, or the first view offered without week). |
| `viewValue` | `Date` | Visible date (defaults to today). |
| `startWeek` | `0 \| 1 \| … \| 6` | First day of the week (defaults to the adapter's locale). |
| `hiddenDays` | `WeekDay[]` | Days of the week the week, month and agenda views leave out, e.g. `[0, 6]` for weekends, and the arrows of the day view go over (see [Days shown](https://weekwise.dev/guides/days/)). |
| `messages` | `Partial<CalendarMessages>` | Interface strings over the built-in translation (see Localization). |
| `timeFrame` | `{ hourMin?: number; hourMax?: number }` | Visible hour range. When set, edits stay inside it and cannot go into the past, in every view. An event across midnight starts and ends inside it; the hours between are not checked. |
| `allowAcrossMidnight` | `boolean` | Whether the user may take an event across midnight (default `true`). With `false` a resized edge stays in the event's days, a drop from elsewhere across midnight is refused, and in the month view an event at a time of day is not stretched into other days; events across midnight in `items` show and move as they are. |
| `scrollable` | `boolean` | Scrolls the timeline inside the calendar. |
| `disabled` | `boolean` | Disables all interactions. |
| `getIsDayDisabled` | `(date) => boolean` | Disables creating and dropping events on a day. |
| `pointerPreviewFormat` | `(from, to) => string` | Label shown next to the pointer while dragging. |
| `onEventChange` | `(item, start, end, { allDay, occurrence, resources }) => void` | An event was moved or resized; `allDay` says whether it is all-day after the change, `occurrence` which occurrence of a recurring event it was. `resources`, in a calendar with `resources`, is everything it belongs to after the change. |
| `onEventCreate` | `(start, end, { allDay, resources }) => void` | A new event was drawn, or a day was double-clicked. `resources`: what its column is of, in a calendar with `resources`. |
| `acceptExternalDrop` | `(types) => boolean` | Whether the calendar takes a drag from elsewhere, by its types (`types.has(type)`): an item of the page dragged with the `dragAndDrop` store, an event of another calendar (`WEEKWISE_EVENT_TYPE`), or text or files from another app. Without it the calendar takes none. |
| `onExternalDrop` | `({ start, end, allDay, resources, items }) => void` | Something `acceptExternalDrop` took was dropped: on the timeline it lasts `externalDropDuration` from the step under the pointer, on a day of the month or of the row of all-day events it is all-day. An event of another calendar on the same store keeps its length (on the timeline, with the point it was grabbed at under the pointer, across midnight into the days after), its days, and on a month day its time; it is not cut to fit, so it is refused where it would start or end outside a time frame or reach a disabled day. Read `items` with `getText(type)` or `getFile()`. |
| `externalDropDuration` | `number` | Minutes a drop from elsewhere lasts on the timeline (defaults to `60`); an event of another calendar keeps its own. |
| `renderExternalDrop` | `(drag, view, part) => string \| Node \| null` | Content of a drag from elsewhere where it would land, on the timeline or on a day of the month, drawn as a moved event is, in every day it reaches. `drag` is `{ types, event }`, `event` the `WEEKWISE_EVENT_TYPE` data of another calendar's event or `null`; `part.preview` is where it would be. Where it cannot land it is drawn blocked under the pointer. Returning nothing highlights the place instead, only where it can land. |
| `dragAndDrop` | `DragAndDropApi` | The page's drag and drop store (`createDragAndDropApi({ input: "pointer" })`), taken when the calendar is created: the page's drag sources drop on the calendar, its events on the page's drop targets. Defaults to a store of its own. |
| `onEventEdit` | `(item, occurrence?) => void` | An event was double-clicked or Enter was pressed on it; `occurrence` for a recurring event. |
| `onEventDelete` | `(item, occurrence?) => void` | Delete was pressed on an event; `occurrence` for a recurring event. |
| `onChangeView` | `(view) => void` | The user switched the view. |
| `onChangeViewValue` | `(date, view) => void` | The user navigated to another date. |

## Views

`views` gives the views options. Here the week has 30-minute steps and the month shows a count
of events per day:

```ts
const calendar = createCalendar<Event>(element, {
  adapter,
  items: events,
  views: {
    week: { timeStep: 30 },
    month: {
      renderDay: (date, items) => (items.length ? `${items.length} events` : null),
      onDayClick: (date) => calendar.update({ view: "week", viewValue: date }),
    },
  },
});
```

| Key     | Value                                                                                                     |
| ------- | --------------------------------------------------------------------------------------------------------- |
| `day`   | `{ timeStep, hourHeight, hideMinMaxTime, resources }`. `timeStep`: minutes that drawing, moving and resizing an event snap to (defaults to `15`). `hourHeight`: height of an hour in pixels (defaults to `60`, `44` in a compact calendar, `40` in a narrow one). `hideMinMaxTime`: hides the hours outside `timeFrame`. `resources`: `true` for a column for each of the calendar's `resources`. |
| `week`  | The same as for `day`, with `days` as well, and `resources` is the order of the columns: `"byDay"`, each day split between the resources, or `"byResource"`, each resource with its week. `days`: shows as many days in a row in place of the week, from any day; the arrows go by as many. |
| `month` | `{ renderDay, onDayClick, timeStep }`. `renderDay(date, items)`: content of a day in place of its event bars, e.g. a count; gets the events that touch the day. `onDayClick(date)`: a day was clicked, or Enter or Space was pressed on it; with it the day cells are buttons. `timeStep`: minutes that the start of an event created by a double click is rounded up to (defaults to `15`). |
| `year`  | `{ renderDay, onDayClick }`: see Year view. |
| `agenda` | `{ period, emptyDays }`: see Agenda. |

Every view is offered: day, week, month, year and agenda. To offer only some, use `createCalendarBase` (see Choosing views).

`update({ views })` changes their options.

## Choosing views

`createCalendar` offers day, week, month, year and agenda, and has all of them in your bundle. To offer only some,
use `createCalendarBase` with the views you import: it takes the same options, and `views` holds
the views themselves.

```ts
import { createCalendarBase, monthView, weekView } from "@weekwise/dom";

const calendar = createCalendarBase<Event>(element, {
  adapter,
  items: events,
  views: {
    week: weekView({ timeStep: 30 }),
    month: monthView({ renderDay: (date, items) => String(items.length) }),
  },
});
```

Only the views given are offered: here week and month. With one view the switch is hidden. The
tabs always go day, week, month, year, agenda. A `view` that is not offered shows as week, or as the first view
offered without week. `update({ views })` changes them; when the view shown is no longer offered,
it gives way the same way.

`dayView()` and `weekView()` take the day and week options, `monthView()` the month's. With
`createCalendarBase<Event>` the month view gets your event type: `renderDay`'s items are `Event[]`.
Views made apart from it, e.g. for `update({ views })`, take it from their type, `const views:
CalendarBaseViews<Event> = { … }`. Leaving the month out saves about 3 KB gzipped; a calendar with
only the month, about 5 KB. `styles.css` still holds the styles of every view.

## Year view

The twelve months side by side, a dot on each day with events, stronger from three.
`createCalendar` offers it, with its options in `views.year`; with `createCalendarBase`,
`yearView()` adds it:

```ts
import { createCalendarBase, dayView, monthView, weekView, yearView } from "@weekwise/dom";

const calendar = createCalendarBase<Event>(element, {
  adapter,
  items: events,
  views: { day: dayView(), week: weekView(), month: monthView(), year: yearView() },
});
```

A clicked day opens in the day view, else the week view, else the month view, whichever is
offered; a month's name opens the month view. The toolbar goes a year back or forward. One day is in
the tab order, today or 1 January; the arrow keys move between days.

| Option       | Value                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| `renderDay`  | `(date, items) => string | Node | null`: the mark under a day's number in place of the dot, e.g. a count. Called for every day; gets the events that touch it. |
| `onDayClick` | `(date) => void`: a day was clicked, or Enter or Space was pressed on it, in place of opening it.         |

## Agenda

The events of a month as a list, day by day, opened at today. `createCalendar`
offers it, with its options in `views.agenda`; with `createCalendarBase`, `agendaView()` adds it:

```ts
import { agendaView, createCalendarBase, dayView } from "@weekwise/dom";

const calendar = createCalendarBase<Event>(element, {
  adapter,
  items: events,
  view: "agenda",
  views: { day: dayView(), agenda: agendaView({ period: "week" }) },
});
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
`renderDateNavigator` puts your content in its place, built from the calendar's parts it gets:
`dateNavigator()` (the heading, with its popover or alone with `{ picker: false }`) and
`datePicker()` (the date picker, always open). Each is an element that follows the calendar: the
date picker is at its view (days to pick a day in the day view, a week in the week view, months in
the month view, years in the year view, its month or week in the agenda), shows the period it shows, and a pick moves the calendar
there. Its title zooms out. `renderDateNavigator` is called once, as the calendar is made: the
calendar's re-renders keep your content, and update the parts in place.

A sidebar: the heading alone, and the date picker in a column of yours, put in the calendar's
element (`calendar.element`). There it is a column beside the calendar, as tall as it, with its
theme and font.

```ts
import { createCalendar } from "@weekwise/dom";

const column = document.createElement("aside");

const calendar = createCalendar<Event>(element, {
  adapter,
  items: events,
  renderDateNavigator: ({ dateNavigator, datePicker }) => {
    column.append(newEventButton, datePicker({ compact: true }), calendarList);
    return dateNavigator({ picker: false });
  },
});
calendar.element.prepend(column);
```

A sidebar that slides in: return a button of yours with `dateNavigator()` (a `DocumentFragment`),
and put `datePicker({ compact: true, onPick: close })` in a drawer of yours (e.g. a `<dialog>`) in
the calendar's element.

| Option of `dateNavigator()` | Value                                                                                    |
| --------------------------- | ---------------------------------------------------------------------------------------- |
| `picker`                    | `boolean`: opens the date picker in a popover. `false`: the heading alone. Defaults to `true`. |

| Option of `datePicker()` | Value                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------- |
| `compact`                | `boolean`: smaller, its title before the arrows, e.g. for a column. Defaults to `false`.     |
| `onPick`                 | `() => void`: a date was picked, after the calendar moved there, e.g. to close your drawer. |

An element of yours in the calendar's element is `--ww-sidebar-width` wide (248px) with 16px after
it; the calendar's rules for it have no weight, so a width or margin of yours wins. A `<dialog>` or
a `[popover]` takes no column.

## Localization

The adapter's locale localizes the whole calendar: month and weekday names, date/time
formats, first day of the week and interface text.
The visible words ("Today", "Day", "Week", "Month") come from the browser's `Intl` data,
so every locale gets them. The screen-reader labels of the navigation buttons and the "+3 more"
label have built-in translations for English, Russian, Ukrainian, German, French, Spanish,
Portuguese, Italian, Dutch, Polish, Turkish, Chinese, Japanese and Korean; other languages get `Intl` wording for the month arrows and "+3", and English for
the rest. Change any string with `messages`.

```ts
import { de } from "date-fns/locale/de";
import { enUS } from "date-fns/locale/en-US";

const calendar = createCalendar(element, { adapter: new DateFnsAdapter({ locale: de }) });

// switch the language at runtime
calendar.update({ adapter: new DateFnsAdapter({ locale: enUS }) });

// change single strings
calendar.update({ messages: { today: "Now" } });
```

The hour column is 64px wide, enough for 12-hour locales (`en-US`, `zh-CN`); change it with `--ww-time-column`.

## Instance

| Member | Description |
| --- | --- |
| `update(options)` | Merges new options and re-renders. Setting `view` or `viewValue` here does not fire change callbacks. |
| `setView(view)`, `setViewValue(date)` | Change the view or date, like the user would (callbacks fire). |
| `next()`, `prev()`, `today()` | Navigate. |
| `view`, `viewValue` | Current state. |
| `element` | The calendar's root element. |
| `destroy()` | Removes the calendar, its listeners, timers and popovers. |

## Styling

Styles are opt-in: import `@weekwise/dom/styles.css`, or skip it and write your own.
There are three levels of customization.

**Ready themes.** Besides the default indigo, the package ships Fjord (cool slate, teal),
Paper (warm paper, terracotta) and Midnight (always dark, lavender). Import one and put its
class on the calendar's container or any element around it; your own variables still win:

```ts
import "@weekwise/dom/themes/fjord.css"; // .ww-theme-fjord; also paper, midnight
```

**1. Theme variables.** Set them on the container (or `:root`):

```css
#calendar {
  --ww-accent: #7c3aed;      /* today, picker */
  --ww-event-bg: #ede9fe;
  --ww-event-border: #ddd6fe;
  --ww-event-text: #4c1d95;  /* also the dot of month-view events */
  --ww-now: #f97316;         /* "now" line */
  --ww-surface: #fff;        /* around the card; match your page */
}
```

All variables: `--ww-accent`, `--ww-accent-soft`, `--ww-focus`, `--ww-now`, `--ww-border`,
`--ww-border-soft`, `--ww-control-border`, `--ww-muted`, `--ww-text`, `--ww-bg`,
`--ww-surface`, `--ww-bg-muted`, `--ww-bg-blocked`, `--ww-bg-blocked-stripe`, `--ww-today-bg`, `--ww-event-bg`,
`--ww-event-border`, `--ww-event-text`, `--ww-event-dot`, `--ww-all-day-bg`, `--ww-all-day-text`,
`--ww-spotlight`,
`--ww-preview-bg`, `--ww-preview-text`, `--ww-time-column`, `--ww-sidebar-width`, `--ww-radius`.
The date picker popover and drag previews, which render in `document.body`, pick them up from the calendar automatically.

**2. Per-event styling.** An element returned by `renderEvent` is the whole card. With the class
`ww-event-card` it has the calendar's look, and theme variables set on it recolor that event:

```ts
createCalendar(el, {
  // …
  renderEvent(event) {
    const card = document.createElement("div");
    card.className = `ww-event-card event--${event.category}`;
    card.textContent = event.title;
    return card;
  },
});
```

```css
.event--meeting {
  --ww-event-bg: #e3f5f1;
  --ww-event-border: #c9eae2;
  --ww-event-text: #115e59;
}
```

Without that class the card has no styles but yours.

**3. Overriding rules.** Every element has a stable `ww-` class (for example
`.ww-event`, `.ww-month__day`, `.ww-toolbar__view--active`) and state attributes
(`[data-today]`, `[data-outside]`, `[data-disabled]`, `[data-past]`). An event that
crosses midnight is drawn in every day it covers; its parts that continue from or into
another day get `.ww-event--continued-before` / `.ww-event--continued-after`. The built-in
styles live in the `weekwise` [cascade layer](https://developer.mozilla.org/docs/Web/CSS/@layer),
so any of your own CSS overrides them regardless of specificity:

```css
.ww-event-card {
  border-radius: 8px;
  font-weight: 600;
}
```

## License

MIT
