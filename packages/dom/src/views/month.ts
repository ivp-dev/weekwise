import {
  EVENT_SLOT_ATTRIBUTE,
  getMonthSlot,
  EXTERNAL_DROP_KEY,
  MOVE_DROP_KEY,
  arrangeMonthWeek,
  getKeptEvent,
  externalDropEvent,
  getEventPreview,
  getChangedEventPreview,
  getExternalDayDrop,
  getMonthLaneCount,
  getEventTimeFrameFromInfo,
  getMonthGrid,
  splitIntoWeeks,
  getMonthNewEventInfo,
  getDayKey,
  getDayTarget,
  getWeekdayNames,
  groupEventsByDay,
  isPastDay,
  monthMoveDrop,
  moveToDay,
  resizeEventDays,
  type CalendarDate,
  type EventData as CoreEventData,
  type EventKey,
  type EventMap,
  type EventPreview,
  type MonthBar as CoreMonthBar,
} from "@weekwise/core";

type MonthBar = CoreMonthBar<unknown, CalendarDate>;
type EventData = CoreEventData<unknown, CalendarDate>;

import { pickDropOperation, type IDragTypes } from "@weekwise/dnd";
import type { ExternalDrag } from "../types";

import { blockTouchScroll, createAutoScroller, h, setDragCursor, trackPointer } from "../dom";
import {
  bindEventShortcuts,
  dragCursorOf,
  draggedFromElsewhere,
  eventDragItems,
  parseKey,
  type ViewContext,
} from "./context";
import { createMonthPlacement } from "./placement";

/** Lanes of events under the day numbers; more events collapse into "+N more". */
const MAX_LANES = 3;

/** `base` plus the classes of a bar's shape: across several days, continued from / into another week. */
function barClass(base: string, bar: MonthBar): string {
  const multiDay = bar.span > 1 || !bar.isStart || !bar.isEnd;
  return [
    base,
    multiDay && "ww-month__event--span",
    bar.allDay && "ww-month__event--all-day",
    !bar.isStart && "ww-month__event--continued-before",
    !bar.isEnd && "ww-month__event--continued-after",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Month grid: 6 weeks of day cells. An event is one bar across the days it covers in a
 * week; the bar's edges stretch it into other days.
 */
export function renderMonthView(ctx: ViewContext): HTMLElement {
  const { dateUtils } = ctx;
  const days = getMonthGrid(dateUtils, ctx.viewValue, ctx.startWeek, ctx.shownDays);
  const weekDays = splitIntoWeeks(days);
  // fewer than 7 with some hidden
  const weekLength = weekDays[0].length;

  // with a time frame, as on the timeline: no past day, and an event's start and end in the frame
  const { canStartOn, fits } = createMonthPlacement(ctx);
  // a day's number opens the day, else its week; in a cell that is a button itself
  // (onDayClick) it is plain text
  const dayTarget = ctx.dayClick ? undefined : getDayTarget(ctx.views, "month");
  const dayNumber = (day: CalendarDate) =>
    dayTarget
      ? h(
          "button",
          {
            type: "button",
            class: "ww-month__day-number",
            "aria-label": dateUtils.format(day, "dateLong"),
            onclick: () => ctx.openView(dayTarget, day),
          },
          dateUtils.getMonthDay(day)
        )
      : h("span", { class: "ww-month__day-number" }, dateUtils.getMonthDay(day));

  // the user's content in place of the bars: the events of each day, as the bars would show them
  const dayEvents = ctx.renderMonthDay ? groupEventsByDay(ctx.eventMap, dateUtils) : undefined;
  const dayContent = (day: CalendarDate) => {
    if (!ctx.renderMonthDay || !dayEvents) return null;
    const content = ctx.renderMonthDay(day, dayEvents.get(getDayKey(dateUtils, day)) ?? []);
    return content && h("div", { class: "ww-month__day-content" }, content);
  };

  const cells = days.map((day, idx) =>
    h(
      "div",
      {
        class: "ww-month__day",
        style: { "--ww-column": (idx % weekLength) + 1 },
        "data-index": idx,
        "data-outside": !dateUtils.isSameMonth(day, ctx.viewValue),
        "data-today": dateUtils.isToday(day),
        "data-disabled": ctx.isDayDisabled(day),
        // takes no event: hatched
        "data-past": ctx.preventOutBoundsChanges && isPastDay(dateUtils, day),
        // a day that opens on click is a button, for the keyboard too
        ...(ctx.dayClick && { role: "button", tabindex: 0, "aria-label": dateUtils.format(day, "dateLong") }),
      },
      dayNumber(day),
      dayContent(day)
    )
  );

  const weeks = splitIntoWeeks(cells).map((week) => h("div", { class: "ww-month__week" }, week));

  // lanes that fit into a week row: a short calendar shows more "+N more" instead of cut bars
  let lanes = MAX_LANES;
  let drawn: { eventMap: EventMap<unknown, CalendarDate>; resizingKey?: EventKey } = { eventMap: ctx.eventMap };
  /**
   * A drag drawn where it would land on the day `index` it is over, whole, blocked where it cannot:
   * the calendar's own event moved, or a drag from elsewhere that `renderExternalDrop` draws.
   */
  let shown:
    | { kind: "move"; index: number; valid: boolean; data: EventData }
    | {
        kind: "external";
        index: number;
        valid: boolean;
        data: EventData;
        drag: ExternalDrag;
        preview: EventPreview<CalendarDate>;
        /** What `renderExternalDrop` gave for the whole event, drawn first. */
        first: Node | null;
      }
    | null = null;
  /** The calendar's own event dragged, and the day it was grabbed by: it stays, dimmed. */
  let moving: { event: EventData; sourceIndex: number } | null = null;

  // The bar a gesture started on. A touch sends all its events to the element it started on, and
  // they reach the page only while that element is in it: the bars drawn during the gesture leave
  // this one in place, hidden, until the gesture ends.
  let held: HTMLElement | null = null;
  const release = () => {
    // not redrawn meanwhile, it is still the event's bar
    if (held && !held.hasAttribute("data-key")) held.remove();
    held = null;
  };

  /** The lanes of the bars drawn, by event, in each week. */
  const drawnLanes: Map<EventKey, number>[] = [];

  /** (Re)draws the bars and "+N more" labels of every week from `eventMap`. */
  const drawEvents = (eventMap: EventMap<unknown, CalendarDate>, resizingKey?: EventKey) => {
    // the user's day content takes the place of the bars
    if (ctx.renderMonthDay) return;
    drawn = { eventMap, resizingKey };
    root.classList.toggle("ww-month--resizing", resizingKey !== undefined);
    root.style.setProperty("--ww-month-lanes", String(lanes));
    root.style.setProperty("--_ww-week-length", String(weekLength));
    weeks.forEach((week, weekIndex) => {
      week.querySelectorAll<HTMLElement>(":scope > .ww-month__event, :scope > .ww-month__more").forEach((element) => {
        if (element !== held) {
          element.remove();
          return;
        }
        element.style.display = "none";
        element.removeAttribute("data-key");
        element.removeAttribute(EVENT_SLOT_ATTRIBUTE);
      });
      // a drag where it would land comes first: never among "+N more"; then the moved event
      // where it was, not counted there either
      const source = shown?.data.key === MOVE_DROP_KEY ? moving?.event.key : undefined;
      const { bars, hidden } = arrangeMonthWeek(
        eventMap,
        dateUtils,
        weekDays[weekIndex],
        lanes,
        shown?.data.key,
        source,
        shown ? undefined : getKeptEvent(weekIndex, resizingKey, ctx.heldEventKey, ctx.pinnedLanes)
      );
      // the moved event where it was, dimmed, where the bars around the drop take its lane: it
      // does not vanish from its place while the drag is shown elsewhere
      if (source !== undefined && !bars.some((bar) => bar.key === source)) {
        const before = arrangeMonthWeek(ctx.eventMap, dateUtils, weekDays[weekIndex], lanes);
        bars.push(...before.bars.filter((bar) => bar.key === source));
      }
      drawnLanes[weekIndex] = new Map(bars.map((bar) => [bar.key, bar.lane]));
      for (const bar of bars) {
        if (bar.key === EXTERNAL_DROP_KEY || bar.key === MOVE_DROP_KEY) {
          if (shown) week.append(dropBar(bar, shown));
          continue;
        }
        const resizable = !ctx.disabled;
        week.append(
          h(
            "div",
            {
              class: [
                barClass("ww-month__event", bar),
                bar.key === resizingKey && "ww-month__event--resizing",
                bar.key === moving?.event.key && "ww-month__event--dragging",
              ]
                .filter(Boolean)
                .join(" "),
              style: { "--ww-column": bar.column + 1, "--ww-span": bar.span, "--ww-row": bar.lane + 2 },
              role: "button",
              tabindex: 0,
              "data-key": String(bar.key),
              [EVENT_SLOT_ATTRIBUTE]: getMonthSlot(weekIndex * weekLength, bar, weekLength),
              "data-all-day": bar.allDay,
            },
            ctx.renderEventContent(bar, {
              isStart: bar.isStart,
              isEnd: bar.isEnd,
              allDay: bar.allDay,
              // resized: where it would be
              preview: getChangedEventPreview(dateUtils, eventMap.get(bar.key), ctx.eventMap.get(bar.key)),
            }),
            resizable &&
              bar.isStart &&
              h("div", { class: "ww-month__resize ww-month__resize--start", "data-edge": "start" }),
            resizable && bar.isEnd && h("div", { class: "ww-month__resize ww-month__resize--end", "data-edge": "end" })
          )
        );
      }
      hidden.forEach((count, column) => {
        if (count > 0) {
          week.append(
            h(
              "span",
              { class: "ww-month__more", style: { "--ww-column": column + 1, "--ww-row": lanes + 2 } },
              ctx.messages.more(count)
            )
          );
        }
      });
    });
  };
  /**
   * A bar of a drag where it would land: the calendar's own event with the time it would have, or
   * a drag from elsewhere drawn by `renderExternalDrop`.
   */
  const dropBar = (bar: MonthBar, current: NonNullable<typeof shown>) => {
    const part = { isStart: bar.isStart, isEnd: bar.isEnd, allDay: bar.allDay };
    let content: Node | string | null;
    if (current.kind === "move") {
      content = ctx.renderEventContent(bar, { ...part, preview: getEventPreview(dateUtils, bar) });
    } else {
      const { drag, preview, first } = current;
      current.first = null;
      const whole = first && bar.isStart && bar.isEnd ? first : null;
      content = whole ?? ctx.renderExternalDrop(drag, { ...part, preview });
    }
    return h(
      "div",
      {
        class: [
          barClass("ww-month__event", bar),
          "ww-month__event--resizing",
          !current.valid && "ww-month__event--blocked",
        ]
          .filter(Boolean)
          .join(" "),
        style: { "--ww-column": bar.column + 1, "--ww-span": bar.span, "--ww-row": bar.lane + 2 },
        "aria-hidden": "true",
        [current.kind === "move" ? "data-move" : "data-external"]: "",
      },
      content
    );
  };
  const body = h("div", { class: "ww-month__body" }, weeks);
  const root = h(
    "div",
    { class: "ww-month", "data-ww-scroll": "month" },
    h(
      "div",
      { class: "ww-month__head" },
      getWeekdayNames(dateUtils, ctx.startWeek, ctx.shownDays).map((name) =>
        h("div", { class: "ww-month__weekday" }, name)
      )
    ),
    body
  );
  drawEvents(ctx.eventMap);

  const firstWeek = weeks[0];
  if (firstWeek && typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(() => {
      // 0 while the calendar is hidden: keep the lanes it had
      if (!firstWeek.clientHeight) return;
      const fits = getMonthLaneCount(firstWeek.clientHeight, MAX_LANES);
      if (fits === lanes) return;
      lanes = fits;
      drawEvents(drawn.eventMap, drawn.resizingKey);
    });
    observer.observe(firstWeek);
    ctx.onCleanup(() => observer.disconnect());
  }

  const cellIndexAt = (x: number, y: number) =>
    cells.findIndex((cell) => {
      const rect = cell.getBoundingClientRect();
      return x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
    });

  /** The day cell under the pointer, or the nearest one in its row. */
  const nearestCellIndex = (x: number, y: number) => {
    const index = cellIndexAt(x, y);
    if (index >= 0) return index;
    let best = -1;
    let bestDistance = Infinity;
    cells.forEach((cell, idx) => {
      const rect = cell.getBoundingClientRect();
      const dx = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
      const dy = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
      const distance = Math.hypot(dx, dy);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = idx;
      }
    });
    return best;
  };

  let session: ReturnType<typeof trackPointer> | null = null;
  // a month taller than the calendar scrolls while a gesture is held near its top or bottom
  const autoScroll = createAutoScroller({ onScroll: () => session?.refresh() });
  ctx.onCleanup(() => {
    session?.abort();
    autoScroll.stop();
  });

  // Stretch an event into other days by the left or right edge of its bar.
  const startResize = (down: PointerEvent, element: HTMLElement, key: EventKey, edge: "start" | "end") => {
    const event = ctx.eventMap.get(key);
    if (!event) return;
    let result: ReturnType<typeof resizeEventDays<CalendarDate>> = null;

    const cleanup = () => {
      document.documentElement.classList.remove("ww-cursor-ew-resize");
      setDragCursor(null);
      autoScroll.stop();
      release();
      session = null;
    };

    session = trackPointer(down, 2, {
      onStart: () => {
        held = element;
        const grabbed = weeks.findIndex((week) => week.contains(element));
        const lanes = drawnLanes.map((week) => week.get(key));
        ctx.pinLanes({ key, lane: lanes[grabbed] ?? 0, weeks: lanes });
        document.documentElement.classList.add("ww-cursor-ew-resize");
      },
      onMove: (e) => {
        autoScroll.update({ pointer: { x: e.clientX, y: e.clientY }, containers: [root] });
        const index = nearestCellIndex(e.clientX, e.clientY);
        const target = days[index];
        if (!target) return;
        const next = canStartOn(target) ? resizeEventDays(dateUtils, event, edge, target) : null;
        const blocked = !canStartOn(target) || (next !== null && !fits(next.date, next.info, event));
        setDragCursor(blocked ? "not-allowed" : null);
        // where it cannot go, the event keeps the last range it could have
        if (blocked) return;
        result = next;
        const preview = new Map(ctx.eventMap);
        if (result) {
          const [start] = getEventTimeFrameFromInfo(dateUtils, result.date, result.info);
          preview.set(key, { ...event, date: start, duration: result.info.duration });
        }
        drawEvents(preview, key);
      },
      onEnd: () => {
        cleanup();
        if (result) ctx.changeEvent(key, result.date, result.info);
        ctx.refresh();
      },
      onCancel: () => {
        cleanup();
        drawEvents(ctx.eventMap);
      },
    });
  };

  // Stretching by an edge is this view's gesture; a press on the rest of a bar is the store's drag.
  // A touch on a bar resizes or drags after a long press: a swipe scrolls the page.
  blockTouchScroll(body);
  body.addEventListener("pointerdown", (down) => {
    if (down.button !== 0 || ctx.disabled || session?.isTracking()) return;
    const handle = (down.target as Element).closest<HTMLElement>(".ww-month__resize");
    const element = handle?.closest<HTMLElement>(".ww-month__event");
    const event = element && ctx.eventMap.get(parseKey(element, ctx));
    if (!handle || !event) return;
    // the store gives up a press that is prevented: the bar is not dragged
    down.preventDefault();
    down.stopPropagation();
    startResize(down, element, event.key, handle.dataset.edge === "start" ? "start" : "end");
  });

  // Drag an event to another day, keeping its time; a multi-day event moves by as many days as it
  // is dragged, by whichever of its days it was grabbed. A bar is a drag source of the calendar's
  // store, each day a drop target.
  const { registerDragSource, registerDropTarget } = ctx.dnd.getState();
  let over: HTMLElement | null = null;

  /**
   * Something is dragged: the bars let it through to the days under them. The store tells of its own
   * drags; one from elsewhere is known by the day it is over.
   */
  const markDrag = () => {
    const isOver = over !== null || shown !== null;
    root.classList.toggle("ww-month--drag", isOver || ctx.dnd.getState().draggable.isDragging);
  };

  /** Draws `next` among the events, or none; redraws only when it changes. */
  const showDrop = (next: typeof shown) => {
    const same =
      shown === next ||
      (shown !== null &&
        next !== null &&
        shown.kind === next.kind &&
        shown.index === next.index &&
        shown.valid === next.valid &&
        dateUtils.toMillis(shown.data.date) === dateUtils.toMillis(next.data.date));
    if (same) return;
    shown = next;
    // the dragged event is drawn on another day: its own bar dims
    root.classList.toggle("ww-month--moving", next?.kind === "move");
    markDrag();
    drawEvents(next ? new Map(ctx.eventMap).set(next.data.key, next.data) : ctx.eventMap);
  };
  /** The drag left the day `index`, or ended: what it showed goes. */
  const hideDrop = (index?: number) => {
    if (shown && (index === undefined || shown.index === index)) showDrop(null);
  };
  /** Draws the calendar's own event on the day `index` where it would move; whether it can go there. */
  const showMove = (index: number, { event, sourceIndex }: NonNullable<typeof moving>) => {
    const day = days[index];
    const drop = monthMoveDrop(dateUtils, event, days[sourceIndex], day);
    const valid = canStartOn(day) && (!drop || fits(drop.date, drop.info, event));
    // over the day it was grabbed by it stays: the event itself shows it
    showDrop(drop ? { kind: "move", index, valid, data: drop.shown } : null);
    return valid;
  };
  /**
   * Draws a drag from elsewhere on the day `index` as the event it would make, if
   * `renderExternalDrop` draws it; whether it can land there.
   */
  const showExternal = (index: number, types: IDragTypes) => {
    const day = days[index];
    const event = draggedFromElsewhere(ctx);
    // an event of another calendar lands on every day it covers
    const info = getExternalDayDrop(dateUtils, event);
    const valid = canStartOn(day) && fits(day, info);
    if (shown?.kind === "external" && shown.index === index && shown.valid === valid) return valid;
    const data = externalDropEvent(dateUtils, day, info);
    const drag: ExternalDrag = { types, event };
    const preview = getEventPreview(dateUtils, data);
    // where it draws nothing, the highlighted day shows where it would land
    const first = ctx.renderExternalDrop(drag, { isStart: true, isEnd: true, allDay: data.allDay, preview });
    showDrop(first ? { kind: "external", index, valid, data, drag, preview, first } : null);
    return valid;
  };
  const setOver = (cell: HTMLElement | null) => {
    over?.classList.remove("ww-month__day--over");
    over = cell;
    over?.classList.add("ww-month__day--over");
    markDrag();
  };

  ctx.onCleanup(
    ctx.dnd.subscribe(({ draggable }) => {
      markDrag();
      // the calendar's own event wherever it is, a drag from elsewhere over the days
      if (draggable.isDragging && (moving || over || shown)) {
        autoScroll.update({ pointer: { x: draggable.x, y: draggable.y }, containers: [root] });
      } else if (!session) autoScroll.stop();
    })
  );
  markDrag();

  if (!ctx.disabled) {
    ctx.onCleanup(
      registerDragSource(body, {
        selector: ".ww-month__event[data-key]",
        getItems: (source) => eventDragItems(ctx, source),
        getAllowedDropOperations: () => ["move"],
        onDragStart: ({ source: element, x, y }) => {
          const event = ctx.eventMap.get(parseKey(element, ctx));
          if (!event) return;
          // the view draws it where it would move (see showMove): its bars stay, their ring active
          body.querySelectorAll<HTMLElement>(".ww-month__event[data-key]").forEach((bar) => {
            if (bar.dataset.key === element.dataset.key) bar.classList.add("ww-month__event--dragging");
          });
          moving = { event, sourceIndex: cellIndexAt(x, y) };
          held = element;
          setDragCursor("grabbing");
        },
        onDragMove: () => setDragCursor(dragCursorOf(ctx)),
        onDragEnd: ({ dropOperation }) => {
          moving = null;
          release();
          hideDrop();
          root
            .querySelectorAll(".ww-month__event--dragging")
            .forEach((bar) => bar.classList.remove("ww-month__event--dragging"));
          setOver(null);
          setDragCursor(null);
          if (dropOperation !== "cancel") ctx.refresh();
        },
      })
    );

    cells.forEach((cell, index) => {
      ctx.onCleanup(
        registerDropTarget(cell, {
          data: { index },
          // drawn where it would land, blocked where it cannot
          getDropOperation: (types, allowed) => {
            if (moving) return showMove(index, moving) ? "move" : "cancel";
            if (ctx.acceptsExternalDrop(types)) {
              return showExternal(index, types) ? pickDropOperation(allowed, "copy") : "cancel";
            }
            if (!canStartOn(days[index])) return "cancel";
            return types.has(ctx.eventDragType) ? "move" : "cancel";
          },
          onDropMove: () => {
            if (over !== cell) setOver(cell);
          },
          onDropExit: () => {
            if (over === cell) setOver(null);
            hideDrop(index);
          },
          onDrop: ({ items }) => {
            // a drag from elsewhere lands on the day: an event of another calendar keeps its time
            // and length, anything else becomes an all-day event
            hideDrop();
            if (!moving) {
              ctx.dropExternal(days[index], getExternalDayDrop(dateUtils, draggedFromElsewhere(ctx)), items);
              return;
            }
            const { event, sourceIndex } = moving;
            const move = moveToDay(dateUtils, event, days[sourceIndex], days[index]);
            if (move) ctx.changeEvent(event.key, move.date, move.info);
          },
        })
      );
    });
  }

  // A click on a day, outside its events, reports the day.
  const clickedDay = (target: EventTarget | null) => {
    const element = target as Element | null;
    if (!ctx.dayClick || !element || element.closest(".ww-month__event")) return undefined;
    const cell = element.closest<HTMLElement>(".ww-month__day");
    return cell ? days[Number(cell.dataset.index)] : undefined;
  };
  body.addEventListener("click", (e) => {
    const date = clickedDay(e.target);
    if (date) ctx.dayClick?.(date);
  });
  body.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    // the cell itself, not an event inside it
    if (!(e.target as Element).matches(".ww-month__day")) return;
    const date = clickedDay(e.target);
    if (!date) return;
    e.preventDefault();
    ctx.dayClick?.(date);
  });

  // Double-click an empty part of a day to create a one-hour event starting now.
  body.addEventListener("dblclick", (e) => {
    const target = e.target as Element;
    if (target.closest(".ww-month__event")) return;
    const cell = target.closest<HTMLElement>(".ww-month__day");
    if (!cell) return;
    const date = days[Number(cell.dataset.index)];
    if (!canStartOn(date)) return;
    const info = getMonthNewEventInfo(
      dateUtils,
      ctx.preventOutBoundsChanges ? ctx.bounds : undefined,
      ctx.timeStep,
      !ctx.allowAcrossMidnight
    );
    if (fits(date, info)) ctx.createEvent(date, info);
  });

  bindEventShortcuts(body, ".ww-month__event", ctx);

  return root;
}
