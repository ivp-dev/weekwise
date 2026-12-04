---
title: "@weekwise/dom"
description: Options and instance API of the framework-free calendar.
sidebar:
  order: 2
---

```ts
import { createCalendar } from "@weekwise/dom";
import "@weekwise/dom/styles.css";

const calendar = createCalendar<Event>(element, options);
```

## Options

| Option | Type | Description |
| --- | --- | --- |
| `adapter` | `DateAdapter` | **Required.** Date adapter, e.g. `new DateFnsAdapter()`. |
| `items` | `TValue[]` | Event data. |
| `eventTimeFrameResolver` | `(item) => { start: Date; end: Date }` | Resolves an item to its time span. |
| `eventKeyResolver` | `(item) => string \| number` | Resolves an item to a unique key. |
| `renderEvent` | `(item, view) => string \| Node` | Event content. Strings are inserted as text, never as HTML. |
| `eventClassName` | `(item) => string \| undefined` | Extra classes for an event element. |
| `view` | `"day" \| "week" \| "month"` | Current view (defaults to `"week"`). |
| `viewValue` | `Date` | Visible date (defaults to today). |
| `startWeek` | `0 \| 1 \| … \| 6` | First day of the week (defaults to the adapter's locale). |
| `messages` | `Partial<CalendarMessages>` | Interface strings over the built-in translation (see Localization). |
| `timeStep` | `number` | Minutes per timeline step (defaults to `15`). |
| `timeFrame` | `{ hourMin?: number; hourMax?: number }` | Visible hour range. When set, edits stay inside it and cannot go into the past. |
| `hideMinMaxTime` | `boolean` | Hides hours outside `timeFrame`. |
| `rowHeight` | `number` | Height of one hour in pixels (defaults to `60`, `44` in a compact calendar, `40` in a narrow one). |
| `scrollable` | `boolean` | Scrolls the timeline inside the calendar. |
| `disabled` | `boolean` | Disables all interactions. |
| `getIsDayDisabled` | `(date) => boolean` | Disables creating and dropping events on a day. |
| `pointerPreviewFormat` | `(from, to) => string` | Label shown next to the pointer while dragging. |
| `onEventChange` | `(item, start, end) => void` | An event was moved or resized. |
| `onEventCreate` | `(start, end) => void` | A new event was drawn. |
| `onEventEdit` | `(item) => void` | An event was double-clicked or Enter was pressed on it. |
| `onEventDelete` | `(item) => void` | Delete was pressed on an event. |
| `onChangeView` | `(view) => void` | The user switched the view. |
| `onChangeViewValue` | `(date, view) => void` | The user navigated to another date. |

## Instance

| Member | Description |
| --- | --- |
| `update(options)` | Merges new options and re-renders. Setting `view` or `viewValue` here does not fire change callbacks. |
| `setView(view)`, `setViewValue(date)` | Change the view or date, like the user would (callbacks fire). |
| `next()`, `prev()`, `today()` | Navigate. |
| `view`, `viewValue` | Current state. |
| `element` | The calendar's root element. |
| `destroy()` | Removes the calendar, its listeners, timers and popovers. |

## Interactions

| Gesture | Result |
| --- | --- |
| Drag on an empty part of a day | `onEventCreate` |
| Drag an event | `onEventChange` (new day and/or time) |
| Drag the top or bottom edge of an event | `onEventChange` (new start or end) |
| Double-click an empty month day | `onEventCreate` (one hour, starting now) |
| Double-click an event, or <kbd>Enter</kbd> on it | `onEventEdit` |
| <kbd>Delete</kbd> / <kbd>Backspace</kbd> on a focused event | `onEventDelete` |
| <kbd>Esc</kbd> during a drag | cancels it |
