---
title: CSS variables
description: Every theme variable of the calendar and its default.
sidebar:
  order: 3
---

Both UI packages read the same variables. Set them on the calendar's container or on `:root`.
The colours have a light and a dark default, picked by the page's `color-scheme`: see
[Light and dark](/guides/theming/#light-and-dark).

| Variable | Default | Dark | Used for |
| --- | --- | --- | --- |
| `--ww-accent` | `#4f46e5` | `#818cf8` | Today, the active date in the picker |
| `--ww-accent-soft` | `#eef0ff` | `#27284a` | Hover and drop-target tint |
| `--ww-focus` | `--ww-text` | `--ww-text` | Focus rings, and the outline of an event while it is resized |
| `--ww-now` | `#d93d42` | `#f0575c` | Current time line |
| `--ww-border` | `#ededeb` | `#2a2a2f` | Grid lines |
| `--ww-border-soft` | `#f2f2f0` | `#232327` | Time-step lines inside an hour |
| `--ww-control-border` | `#e4e4e1` | `#35353b` | Outline of toolbar controls |
| `--ww-muted` | `#63636b` | `#a1a1aa` | Secondary text |
| `--ww-text` | `#18181b` | `#f4f4f5` | Text, the active view tab |
| `--ww-bg` | `#fff` | `#18181b` | The calendar card |
| `--ww-surface` | `#f4f4f2` | `#0f0f11` | Around the card, behind the toolbar |
| `--ww-bg-muted` | `#fafaf8` | `#1e1e22` | Days outside the month |
| `--ww-bg-blocked` | `#fafaf8` | `#1e1e22` | Past and disabled time, under its hatching |
| `--ww-bg-blocked-stripe` | `#e8e8e4` | `#2c2c32` | The hatching of past and disabled time |
| `--ww-today-bg` | `#fafaff` | `#1c1c2a` | Today's column, today in the agenda |
| `--ww-event-bg` | `#eef0ff` | `#27284a` | Event background |
| `--ww-event-border` | `#dadffb` | `#3b3c70` | Event border |
| `--ww-event-text` | `#3730a3` | `#c7d2fe` | Event text |
| `--ww-event-dot` | `--ww-event-text` | `--ww-event-text` | The dot of events in the month view and the agenda |
| `--ww-all-day-bg` | `#4f46e5` | `#4338ca` | Bars of all-day events: the row above the timeline, the month view; their mark in the agenda |
| `--ww-all-day-text` | `#fff` | `#fff` | Their text |
| `--ww-spotlight` | `rgba(79, 70, 229, 0.08)` | `rgba(129, 140, 248, 0.14)` | Highlight under a dragged event |
| `--ww-preview-bg` | `#18181b` | `#f4f4f5` | Drag, resize and create time label |
| `--ww-preview-text` | `#fff` | `#18181b` | Its text |
| `--ww-time-column` | `64px` | — | Width of the hour column (`44px` in a compact calendar, `40px` in a narrow one) |
| `--ww-resource-column-width` | `120px` | — | Least width of a column of a [resource](/guides/resources/) (`96px` in a compact calendar); columns that do not fit scroll sideways |
| `--ww-radius` | `18px` | — | Corner radius of the card (`14px` in a compact calendar) |
| `--ww-sidebar-width` | `248px` | — | Width of an element of yours in the calendar's, e.g. a column with the date picker, unless it sets its own |

The hour column is wide enough for 12-hour locales; it grows by itself when a label does not fit.
