import {
  arrangeMonthWeek,
  getMonthLaneCount,
  getEventTimeFrameFromInfo,
  getMonthGrid,
  getDayKey,
  getDayTarget,
  getWeekdayNames,
  groupEventsByDay,
  resizeEventDays,
  toDayMinutes,
  type CalendarDate,
  type EventData as CoreEventData,
  type EventKey,
  type EventMap,
  type MonthBar as CoreMonthBar,
} from "@weekwise/core";

type MonthBar = CoreMonthBar<unknown, CalendarDate>;
type EventData = CoreEventData<unknown, CalendarDate>;

import { pickDropOperation } from "@weekwise/dnd";

import { blockTouchScroll, h, inheritTheme, setDragCursor, trackPointer } from "../dom";
import { bindEventShortcuts, dragCursorOf, eventDragItems, parseKey, type ViewContext } from "./context";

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
  const days = getMonthGrid(dateUtils, ctx.viewValue, ctx.startWeek);
  const weekDays = Array.from({ length: days.length / 7 }, (_, week) => days.slice(week * 7, week * 7 + 7));

  const canEditDay = (date: CalendarDate) => !ctx.disabled && !ctx.isDayDisabled(date);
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
        style: { "--ww-column": (idx % 7) + 1 },
        "data-index": idx,
        "data-outside": !dateUtils.isSameMonth(day, ctx.viewValue),
        "data-today": dateUtils.isToday(day),
        "data-disabled": ctx.isDayDisabled(day),
        // a day that opens on click is a button, for the keyboard too
        ...(ctx.dayClick && { role: "button", tabindex: 0, "aria-label": dateUtils.format(day, "dateLong") }),
      },
      dayNumber(day),
      dayContent(day)
    )
  );

  const weeks = weekDays.map((_, week) => h("div", { class: "ww-month__week" }, cells.slice(week * 7, week * 7 + 7)));

  // lanes that fit into a week row: a short calendar shows more "+N more" instead of cut bars
  let lanes = MAX_LANES;
  let drawn: { eventMap: EventMap<unknown, CalendarDate>; resizingKey?: EventKey } = { eventMap: ctx.eventMap };

  /** (Re)draws the bars and "+N more" labels of every week from `eventMap`. */
  const drawEvents = (eventMap: EventMap<unknown, CalendarDate>, resizingKey?: EventKey) => {
    // the user's day content takes the place of the bars
    if (ctx.renderMonthDay) return;
    drawn = { eventMap, resizingKey };
    root.style.setProperty("--ww-month-lanes", String(lanes));
    weeks.forEach((week, weekIndex) => {
      week.querySelectorAll(":scope > .ww-month__event, :scope > .ww-month__more").forEach((el) => el.remove());
      const { bars, hidden } = arrangeMonthWeek(eventMap, dateUtils, weekDays[weekIndex], lanes);
      for (const bar of bars) {
        const resizable = !ctx.disabled;
        week.append(
          h(
            "div",
            {
              class: [
                ctx.eventClass(barClass("ww-month__event", bar), bar),
                bar.key === resizingKey && "ww-month__event--resizing",
              ]
                .filter(Boolean)
                .join(" "),
              style: { "--ww-column": bar.column + 1, "--ww-span": bar.span, "--ww-row": bar.lane + 2 },
              role: "button",
              tabindex: 0,
              "data-key": String(bar.key),
              "data-all-day": bar.allDay,
            },
            ctx.renderEventContent(bar, { isStart: bar.isStart, isEnd: bar.isEnd, allDay: bar.allDay }),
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
  const body = h("div", { class: "ww-month__body" }, weeks);
  const root = h(
    "div",
    { class: "ww-month" },
    h(
      "div",
      { class: "ww-month__head" },
      getWeekdayNames(dateUtils, ctx.startWeek).map((name) => h("div", { class: "ww-month__weekday" }, name))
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
  ctx.onCleanup(() => session?.abort());

  // Stretch an event into other days by the left or right edge of its bar.
  const startResize = (down: PointerEvent, key: EventKey, edge: "start" | "end") => {
    const event = ctx.eventMap.get(key);
    if (!event) return;
    let result: ReturnType<typeof resizeEventDays<CalendarDate>> = null;

    const cleanup = () => {
      document.documentElement.classList.remove("ww-cursor-ew-resize");
      setDragCursor(null);
      session = null;
    };

    session = trackPointer(down, 2, {
      onStart: () => {
        document.documentElement.classList.add("ww-cursor-ew-resize");
      },
      onMove: (e) => {
        const index = nearestCellIndex(e.clientX, e.clientY);
        const target = days[index];
        if (!target) return;
        const blocked = !canEditDay(target);
        setDragCursor(blocked ? "not-allowed" : null);
        if (blocked) return;
        result = resizeEventDays(dateUtils, event, edge, target);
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
    startResize(down, event.key, handle.dataset.edge === "start" ? "start" : "end");
  });

  // Drag an event to another day, keeping its time; a multi-day event moves by as many days as it
  // is dragged, by whichever of its days it was grabbed. A bar is a drag source of the calendar's
  // store, each day a drop target.
  const { registerDragSource, registerDropTarget } = ctx.dnd.getState();
  /** The dragged event, the day it was grabbed by, and its ghost under the pointer. */
  let moving: { event: EventData; element: HTMLElement; sourceIndex: number; ghost: HTMLElement } | null = null;
  let over: HTMLElement | null = null;
  const setOver = (cell: HTMLElement | null) => {
    over?.classList.remove("ww-month__day--over");
    over = cell;
    over?.classList.add("ww-month__day--over");
  };

  if (!ctx.disabled) {
    ctx.onCleanup(
      registerDragSource(body, {
        selector: ".ww-month__event[data-key]",
        getItems: (source) => eventDragItems(ctx, source),
        getAllowedDropOperations: () => ["move"],
        onDragStart: ({ source: element, x, y }) => {
          const event = ctx.eventMap.get(parseKey(element, ctx));
          if (!event) return;
          const sourceIndex = cellIndexAt(x, y);
          const rect = element.getBoundingClientRect();
          const cellWidth = cells[sourceIndex]?.getBoundingClientRect().width ?? rect.width;
          const ghost = h(
            "div",
            {
              class: ctx.eventClass(
                event.allDay
                  ? "ww-month__event ww-month__event--ghost ww-month__event--all-day"
                  : "ww-month__event ww-month__event--ghost",
                event
              ),
              "aria-hidden": "true",
            },
            ctx.renderEventContent(event, { isStart: true, isEnd: true, allDay: event.allDay })
          );
          ghost.style.width = `${Math.min(rect.width, cellWidth)}px`;
          inheritTheme(element, ghost);
          document.body.append(ghost);
          element.classList.add("ww-month__event--dragging");
          moving = { event, element, sourceIndex, ghost };
          setDragCursor("grabbing");
        },
        onDragMove: ({ x, y }) => {
          const cursor = dragCursorOf(ctx);
          if (moving) {
            moving.ghost.style.left = `${x + 8}px`;
            moving.ghost.style.top = `${y + 8}px`;
            moving.ghost.classList.toggle("ww-month__event--blocked", cursor === "not-allowed");
          }
          setDragCursor(cursor);
        },
        onDragEnd: ({ dropOperation }) => {
          moving?.ghost.remove();
          moving?.element.classList.remove("ww-month__event--dragging");
          moving = null;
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
          getDropOperation: (types, allowed) => {
            if (!canEditDay(days[index])) return "cancel";
            if (ctx.acceptsExternalDrop(types)) return pickDropOperation(allowed, "copy");
            return types.has(ctx.eventDragType) ? "move" : "cancel";
          },
          onDropMove: () => setOver(cell),
          onDropExit: () => {
            if (over === cell) setOver(null);
          },
          onDrop: ({ items }) => {
            // a drag from elsewhere becomes an all-day event of the day
            if (!moving) {
              ctx.dropExternal(days[index], { from: 0, duration: 24 * 60, allDay: true }, items);
              return;
            }
            const { event, sourceIndex } = moving;
            const target = days[index];
            const source = days[sourceIndex];
            const shift = target && source ? toDayMinutes(dateUtils, source, target) / (24 * 60) : 0;
            if (shift === 0) return;
            ctx.changeEvent(event.key, dateUtils.addDays(dateUtils.getStartOfDay(event.date), shift), {
              from: dateUtils.getHours(event.date) * 60 + dateUtils.getMinutes(event.date),
              duration: event.duration,
            });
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
    if (!canEditDay(date)) return;
    const now = dateUtils.getNow();
    ctx.createEvent(date, {
      from: dateUtils.getHours(now) * 60 + dateUtils.getMinutes(now),
      duration: 60,
    });
  });

  bindEventShortcuts(body, ".ww-month__event", ctx);

  return root;
}
