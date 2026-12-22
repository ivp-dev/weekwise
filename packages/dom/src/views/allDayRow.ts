import {
  EVENT_SLOT_ATTRIBUTE,
  getAllDaySlot,
  getColumnEventResources,
  getColumnRuns,
  arrangeAllDayRow,
  getKeptEvent,
  canCoverDates,
  getExternalAllDayDrop,
  getExternalDropDays,
  dropInAllDayRow,
  getChangedEventPreview,
  getEventTimeFrameFromInfo,
  isPastDay,
  moveEventResource,
  resizeEventDays,
  TOUCH_HOLD_DELAY,
  type CalendarDate,
  type ColumnResource,
  type EventChangeInfo,
  type EventData as CoreEventData,
  type EventKey,
  type EventMap,
  type MonthBar as CoreMonthBar,
} from "@weekwise/core";

import { pickDropOperation, type DropItem } from "@weekwise/dnd";

import { blockTouchScroll, chevron, h, setDragCursor, trackPointer } from "../dom";
import {
  bindEventShortcuts,
  dragCursorOf,
  draggedEvent,
  draggedFromElsewhere,
  eventDragItems,
  parseKey,
  resourceAttributes,
  resourceOf,
  type ViewContext,
} from "./context";
import { createMonthPlacement } from "./placement";

type EventData = CoreEventData<unknown, CalendarDate>;
type MonthBar = CoreMonthBar<unknown, CalendarDate>;

/** Lanes the row shows until it is expanded; past them, each day counts the events it hides. */
export const ALL_DAY_COLLAPSED_LANES = 2;

const DAY_MINUTES = 24 * 60;
/** A bar of an event in the row: the store's drag source, and what a press or a shortcut acts on. */
const EVENT_SELECTOR = ".ww-allday__event[data-key]";

/** A change of an event: its day and the minutes into it, as `ctx.changeEvent` takes it. */
export type DayChange = { date: CalendarDate; info: EventChangeInfo };

/** The row of all-day events. */
export interface AllDayRow {
  element: HTMLElement;
}

/** What the row draws: the events, and what a gesture in progress shows. */
type Shown = {
  eventMap: EventMap<unknown, CalendarDate>;
  /** The event whose edge is dragged. */
  resizingKey?: EventKey;
  /** The event a drag shows where it would go. */
  movingKey?: EventKey;
  /** The event of the row dragged onto the timeline: the timeline shows it there. */
  draggingKey?: EventKey;
  /** An event of the timeline drawn where it would go. */
  previewKey?: EventKey;
  /** The days of a new event drawn along the row, by index, and the resource it is drawn for. */
  draft?: { days: [number, number]; resource: ColumnResource };
};

/**
 * The row of all-day events above the timeline of the day and week views: each event is one
 * bar across its days there, or one in each of its columns of resources. Past {@link ALL_DAY_COLLAPSED_LANES} lanes the row collapses, with
 * "+N more" under each day; its label expands it. Bars are dragged to other days, stretched by
 * their edges or dragged onto the timeline; drawing along the row (or a double click) makes a
 * new all-day event. The row is a drop target of the calendar's store too: an event of the
 * timeline dropped on it becomes all-day.
 */
export function renderAllDayRow(ctx: ViewContext, days: CalendarDate[]): AllDayRow {
  const { dateUtils, columns } = ctx;

  const canCreate = (day: CalendarDate | undefined): day is CalendarDate =>
    day !== undefined && !ctx.disabled && !ctx.isDayDisabled(day);
  // a time frame keeps events out of the past, as on the timeline
  const canDrop = (day: CalendarDate | undefined): day is CalendarDate =>
    canCreate(day) && !(ctx.preventOutBoundsChanges && isPastDay(dateUtils, day));

  const placement = createMonthPlacement(ctx);

  const label = h("div", { class: "ww-allday__label" });
  const cells = columns.map(({ date: day }, idx) =>
    h("div", {
      class: "ww-allday__cell",
      style: { "--ww-column": idx + 2 },
      "data-index": idx,
      "data-today": dateUtils.isToday(day),
    })
  );
  const row = h("div", { class: "ww-allday", "data-all-day-row": true }, label, cells);

  /** The event of the row being dragged, and the day it was grabbed by. */
  let moving: { event: EventData; grabbed: CalendarDate } | null = null;

  /** `base` plus the classes of a bar: continued from / into other days, and its gesture. */
  const barClass = (bar: MonthBar, shown: Shown) =>
    [
      "ww-allday__event",
      !bar.isStart && "ww-allday__event--continued-before",
      !bar.isEnd && "ww-allday__event--continued-after",
      bar.key === shown.resizingKey && "ww-allday__event--resizing",
      bar.key === moving?.event.key && "ww-allday__event--moving",
      bar.key === shown.draggingKey && "ww-allday__event--dragging",
      bar.key === shown.previewKey && "ww-allday__event--preview",
    ]
      .filter(Boolean)
      .join(" ");

  let shown: Shown = { eventMap: ctx.eventMap };
  // The bar a gesture started on. A touch sends all its events to the element it started on, and
  // they reach the document only while that element is in it: the bars drawn during the gesture
  // leave this one in place, hidden, until the gesture ends.
  let held: HTMLElement | null = null;
  const release = () => {
    held?.remove();
    held = null;
  };
  // what a dragged event was last drawn as, so a move within the same day draws nothing again
  let drawn = "";

  let bars: readonly MonthBar[] = [];
  const countLanes = (bars: readonly MonthBar[]) => bars.reduce((count, bar) => Math.max(count, bar.lane + 1), 0);

  /** (Re)draws the label, the bars, "+N more" and the draft from `next`. */
  const draw = (next: Shown) => {
    shown = next;
    row
      .querySelectorAll<HTMLElement>(
        ":scope > .ww-allday__event, :scope > .ww-allday__more, :scope > .ww-allday__draft"
      )
      .forEach((element) => {
        if (element !== held) {
          element.remove();
          return;
        }
        element.style.display = "none";
        element.removeAttribute("data-key");
      });

    const full = arrangeAllDayRow(next.eventMap, dateUtils, days, Number.POSITIVE_INFINITY, undefined, columns);
    const laneCount = countLanes(full.bars);
    const collapsible = laneCount > ALL_DAY_COLLAPSED_LANES;
    const collapsed = collapsible && !ctx.allDayExpanded;
    // what is changed is in sight, and in its lane
    const kept = getKeptEvent(0, next.resizingKey, next.movingKey ?? ctx.heldEventKey, ctx.pinnedLanes);
    const maxLanes = collapsed ? ALL_DAY_COLLAPSED_LANES : Number.POSITIVE_INFINITY;
    const layout = arrangeAllDayRow(next.eventMap, dateUtils, days, maxLanes, kept, columns);
    bars = layout.bars;
    const lanes = collapsed ? ALL_DAY_COLLAPSED_LANES : Math.max(countLanes(layout.bars), 1);
    row.classList.toggle("ww-allday--resizing", next.resizingKey !== undefined);
    const hasHidden = collapsed && layout.hidden.some((count) => count > 0);
    row.style.gridTemplateRows = `repeat(${lanes}, var(--_ww-all-day-lane))${hasHidden ? " var(--_ww-all-day-more)" : ""}`;

    // the label expands a row that hides events, and collapses it again
    label.replaceChildren(
      collapsible
        ? h(
            "button",
            {
              type: "button",
              class: "ww-allday__toggle",
              "aria-expanded": String(ctx.allDayExpanded),
              onclick: () => ctx.setAllDayExpanded(!ctx.allDayExpanded),
            },
            ctx.messages.allDay,
            chevron(
              ctx.allDayExpanded ? "ww-allday__toggle-icon ww-allday__toggle-icon--expanded" : "ww-allday__toggle-icon"
            )
          )
        : ctx.messages.allDay
    );

    for (const bar of layout.bars) {
      const preview = bar.key === next.previewKey;
      const resizable = !ctx.disabled && !preview;
      row.append(
        h(
          "div",
          {
            class: barClass(bar, next),
            style: { "--ww-column": bar.column + 2, "--ww-span": bar.span, "--ww-row": bar.lane + 1 },
            // where an event of the timeline would go: not the event itself
            ...(preview
              ? { "aria-hidden": "true" }
              : {
                  role: "button",
                  tabindex: 0,
                  "data-key": String(bar.key),
                  ...resourceAttributes(columns[bar.column].resource),
                  [EVENT_SLOT_ATTRIBUTE]: getAllDaySlot(bar),
                }),
          },
          ctx.renderEventContent(bar, {
            isStart: bar.isStart,
            isEnd: bar.isEnd,
            allDay: true,
            // moved or resized: where it would be
            preview: getChangedEventPreview(dateUtils, next.eventMap.get(bar.key), ctx.eventMap.get(bar.key)),
          }),
          resizable &&
            bar.isStart &&
            h("div", { class: "ww-allday__resize ww-allday__resize--start", "data-edge": "start" }),
          resizable && bar.isEnd && h("div", { class: "ww-allday__resize ww-allday__resize--end", "data-edge": "end" })
        )
      );
    }

    if (collapsed) {
      layout.hidden.forEach((count, idx) => {
        if (count === 0) return;
        row.append(
          h(
            "button",
            {
              type: "button",
              class: "ww-allday__more",
              style: { "--ww-column": idx + 2, "--ww-row": lanes + 1 },
              onclick: () => ctx.setAllDayExpanded(true),
            },
            ctx.messages.more(count)
          )
        );
      });
    }

    if (next.draft) {
      const [from, to] = next.draft.days;
      const runs = getColumnRuns(columns, next.draft.resource, Math.min(from, to), Math.max(from, to));
      for (const { column, span } of runs) {
        row.append(h("div", { class: "ww-allday__draft", style: { "--ww-column": column + 2, "--ww-span": span } }));
      }
    }
  };
  draw(shown);

  /** `eventMap` with `event` moved by `change`, as an all-day event. */
  const withChange = (event: EventData, change: DayChange | null) => {
    if (!change) return ctx.eventMap;
    const [start] = getEventTimeFrameFromInfo(dateUtils, change.date, change.info);
    return new Map(ctx.eventMap).set(event.key, {
      ...event,
      date: dateUtils.getStartOfDay(start),
      duration: change.info.duration,
      allDay: true,
      resources: change.info.resources ?? event.resources,
    });
  };

  /** The column under the pointer, or the nearest one. */
  const columnAt = (x: number) => {
    let best = 0;
    let bestDistance = Infinity;
    cells.forEach((cell, idx) => {
      const rect = cell.getBoundingClientRect();
      const distance = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
      if (distance < bestDistance) {
        best = idx;
        bestDistance = distance;
      }
    });
    return columns[best];
  };

  let session: ReturnType<typeof trackPointer> | null = null;
  ctx.onCleanup(() => session?.abort());

  // Stretch an event into other days by the left or right edge of its bar.
  const startResize = (down: PointerEvent, element: HTMLElement, event: EventData, edge: "start" | "end") => {
    let change: DayChange | null = null;
    const cleanup = () => {
      document.documentElement.classList.remove("ww-cursor-ew-resize");
      setDragCursor(null);
      release();
      session = null;
    };

    session = trackPointer(down, 2, {
      onStart: () => {
        held = element;
        const lane = bars.find((bar) => bar.key === event.key)?.lane;
        if (lane !== undefined) ctx.pinLanes({ key: event.key, lane, weeks: [] });
        document.documentElement.classList.add("ww-cursor-ew-resize");
      },
      onMove: (e) => {
        const day = columnAt(e.clientX).date;
        const next = placement.canStartOn(day) ? resizeEventDays(dateUtils, event, edge, day) : null;
        const allowed = placement.canStartOn(day) && (!next || placement.fits(next.date, next.info, event));
        setDragCursor(allowed ? null : "not-allowed");
        // where it cannot go, the event keeps the last days it could have
        if (!allowed) return;
        change = next;
        draw({ eventMap: withChange(event, change), resizingKey: event.key });
      },
      onEnd: () => {
        cleanup();
        if (change) ctx.changeEvent(event.key, change.date, change.info);
        ctx.refresh();
      },
      onCancel: () => {
        cleanup();
        draw({ eventMap: ctx.eventMap });
      },
    });
  };

  // Drag an event along the row by days, by whichever of its days it was grabbed, or onto the
  // timeline, where it becomes an hour: a bar is a drag source of the calendar's store, the row
  // one of its drop targets.
  const { registerDragSource, registerDropTarget } = ctx.dnd.getState();
  // what a drop on the row does
  let drop: ((items: DropItem[]) => void) | null = null;

  /** Draws the dragged event where it would go in the day under `x`; returns the change, or null. */
  const showDrop = (event: EventData, x: number) => {
    const { date: day, resource } = columnAt(x);
    const own = moving?.event.key === event.key;
    const resources = moveEventResource(event.resources, ctx.grabbedResource, resource);
    // an event of the row keeps the day it was grabbed by under the pointer
    const change = canDrop(day)
      ? dropInAllDayRow(dateUtils, event, own && moving ? moving.grabbed : event.date, day, resources)
      : null;
    const key = change ? `${dateUtils.toMillis(change.date)}:${change.info.duration}:${resource}` : "";
    if (drawn !== key) {
      draw(
        change
          ? { eventMap: withChange(event, change), movingKey: event.key, previewKey: own ? undefined : event.key }
          : { eventMap: ctx.eventMap }
      );
    }
    drawn = key;
    drop = change ? () => ctx.changeEvent(event.key, change.date, change.info) : null;
    return change;
  };

  /**
   * Shows the days from the one under `x` that a drag from elsewhere would become an all-day event
   * of: an all-day event of another calendar keeps its days, anything else covers one.
   */
  const showExternal = (x: number) => {
    const { dayIndex: index, date: day, resource } = columnAt(x);
    const data = draggedFromElsewhere(ctx);
    const resources = getColumnEventResources(resource);
    const info = { ...getExternalAllDayDrop(data), ...(resources && { resources }) };
    const span = getExternalDropDays(data);
    // an all-day event of another calendar lands on every day it covers
    const can = canDrop(day) && canCoverDates(dateUtils, day, info, canCreate);
    const key = can ? `external:${index}:${span}:${resource}` : "";
    const last = Math.min(index + span, days.length) - 1;
    if (drawn !== key)
      draw(
        day && key ? { eventMap: ctx.eventMap, draft: { days: [index, last], resource } } : { eventMap: ctx.eventMap }
      );
    drawn = key;
    drop = can && day ? (items) => ctx.dropExternal(day, info, items) : null;
    return drop !== null;
  };

  if (!ctx.disabled) {
    ctx.onCleanup(
      registerDragSource(row, {
        selector: EVENT_SELECTOR,
        getItems: (source) => eventDragItems(ctx, source),
        getAllowedDropOperations: () => ["move"],
        onDragStart: ({ source, x }) => {
          const event = ctx.eventMap.get(parseKey(source, ctx));
          if (!event) return;
          moving = { event, grabbed: columnAt(x).date };
          ctx.grabbedResource = resourceOf(source, ctx);
          held = source;
          row.querySelectorAll<HTMLElement>(EVENT_SELECTOR).forEach((bar) => {
            if (bar.dataset.key === source.dataset.key) bar.classList.add("ww-allday__event--moving");
          });
          setDragCursor("grabbing");
        },
        onDragMove: () => setDragCursor(dragCursorOf(ctx)),
        onDragEnd: ({ dropOperation }) => {
          moving = null;
          drawn = "";
          setDragCursor(null);
          release();
          if (dropOperation === "cancel") draw({ eventMap: ctx.eventMap });
          else ctx.refresh();
        },
      })
    );

    ctx.onCleanup(
      registerDropTarget(row, {
        data: { allDayRow: true },
        getDropOperationForPoint: (types, allowed, { x }) => {
          if (ctx.acceptsExternalDrop(types)) return showExternal(x) ? pickDropOperation(allowed, "copy") : "cancel";
          const event = types.has(ctx.eventDragType) ? draggedEvent(ctx) : undefined;
          return event && showDrop(event, x) ? "move" : "cancel";
        },
        onDropExit: () => {
          drop = null;
          // an event of the row over the timeline: the timeline shows it, the row marks its bar
          const key = moving ? "timeline" : "";
          if (drawn !== key)
            draw(moving ? { eventMap: ctx.eventMap, draggingKey: moving.event.key } : { eventMap: ctx.eventMap });
          drawn = key;
        },
        onDrop: ({ items }) => drop?.(items),
      })
    );
  }

  // Draw a new all-day event along the row, from one day to another.
  const startCreate = (down: PointerEvent) => {
    const { dayIndex: from, resource } = columnAt(down.clientX);
    if (!canCreate(days[from])) return;
    const resources = getColumnEventResources(resource);
    let to = from;

    session = trackPointer(
      down,
      4,
      {
        onMove: (e) => {
          const index = columnAt(e.clientX).dayIndex;
          // the draft does not reach into a day that cannot be edited
          if (canCreate(days[index])) to = index;
          draw({ eventMap: ctx.eventMap, draft: { days: [from, to], resource } });
        },
        onEnd: () => {
          session = null;
          draw({ eventMap: ctx.eventMap });
          const day = days[Math.min(from, to)];
          const duration = (Math.abs(to - from) + 1) * DAY_MINUTES;
          if (day) ctx.createEvent(day, { from: 0, duration, allDay: true, ...(resources && { resources }) });
        },
        onCancel: () => {
          session = null;
          draw({ eventMap: ctx.eventMap });
        },
      },
      TOUCH_HOLD_DELAY
    );
  };

  // a swipe scrolls the page; a long press moves an event or draws one
  blockTouchScroll(row);
  row.addEventListener("pointerdown", (down) => {
    if (down.button !== 0 || ctx.disabled || session?.isTracking()) return;
    const target = down.target as Element;
    if (target.closest(".ww-allday__label, .ww-allday__more")) return;

    const element = target.closest<HTMLElement>(EVENT_SELECTOR);
    const event = element ? ctx.eventMap.get(parseKey(element, ctx)) : undefined;
    if (element && event) {
      const handle = target.closest<HTMLElement>(".ww-allday__resize");
      // a press on a bar but its edges is the store's drag
      if (handle) {
        down.preventDefault();
        startResize(down, element, event, handle.dataset.edge === "start" ? "start" : "end");
      }
      return;
    }

    if (target.closest(".ww-allday__cell")) {
      down.preventDefault();
      startCreate(down);
    }
  });

  // Double-click a day to create a one-day event there.
  row.addEventListener("dblclick", (e) => {
    const target = e.target as Element;
    if (target.closest(".ww-allday__event")) return;
    const cell = target.closest<HTMLElement>(".ww-allday__cell");
    const column = cell ? columns[Number(cell.dataset.index)] : undefined;
    if (!column || !canCreate(column.date)) return;
    const resources = getColumnEventResources(column.resource);
    ctx.createEvent(column.date, {
      from: 0,
      duration: DAY_MINUTES,
      allDay: true,
      ...(resources && { resources }),
    });
  });

  bindEventShortcuts(row, EVENT_SELECTOR, ctx);

  return { element: row };
}
