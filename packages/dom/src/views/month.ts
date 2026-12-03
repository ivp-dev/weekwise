import {
  type DayEventData,
  getDayKey,
  getMonthGrid,
  getWeekdayNames,
  groupEventsByDay,
  toDayMinutes,
} from "@weekwise/core";

import { h, inheritTheme, setDragCursor, trackPointer } from "../dom";
import { bindEventShortcuts, parseKey, type ViewContext } from "./context";

const MAX_VISIBLE_EVENTS = 3;

/** `base` plus the classes of a part of an event that continues from / into another day. */
function partClass(base: string, event: DayEventData): string {
  return [
    base,
    !event.isStart && "ww-month__event--continued-before",
    !event.isEnd && "ww-month__event--continued-after",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Month grid: 6 weeks of day cells with up to three events each. */
export function renderMonthView(ctx: ViewContext): HTMLElement {
  const { dateUtils } = ctx;
  const days = getMonthGrid(dateUtils, ctx.viewValue, ctx.startWeek);
  const eventsByDay = groupEventsByDay(ctx.eventMap, dateUtils);

  const cells = days.map((day, idx) => {
    const events = eventsByDay.get(getDayKey(dateUtils, day)) ?? [];
    return h(
      "div",
      {
        class: "ww-month__day",
        "data-index": idx,
        "data-outside": !dateUtils.isSameMonth(day, ctx.viewValue),
        "data-today": dateUtils.isToday(day),
        "data-disabled": ctx.isDayDisabled(day),
      },
      h("span", { class: "ww-month__day-number" }, dateUtils.getMonthDay(day)),
      events.slice(0, MAX_VISIBLE_EVENTS).map((event) =>
        h(
          "div",
          {
            class: ctx.eventClass(partClass("ww-month__event", event), event),
            role: "button",
            tabindex: 0,
            "data-key": String(event.key),
          },
          ctx.renderEventContent(event)
        )
      ),
      events.length > MAX_VISIBLE_EVENTS &&
        h("span", { class: "ww-month__more" }, ctx.messages.more(events.length - MAX_VISIBLE_EVENTS))
    );
  });

  const weeks = Array.from({ length: days.length / 7 }, (_, week) =>
    h("div", { class: "ww-month__week" }, cells.slice(week * 7, week * 7 + 7))
  );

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

  const canDropOn = (date: Date) => !ctx.disabled && !ctx.isDayDisabled(date);

  const cellIndexAt = (x: number, y: number) =>
    cells.findIndex((cell) => {
      const rect = cell.getBoundingClientRect();
      return x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
    });

  let session: ReturnType<typeof trackPointer> | null = null;
  ctx.onCleanup(() => session?.abort());

  // Drag an event to another day, keeping its time.
  body.addEventListener("pointerdown", (down) => {
    if (down.button !== 0 || ctx.disabled || session) return;
    const element = (down.target as Element).closest<HTMLElement>(".ww-month__event");
    const event = element && ctx.eventMap.get(parseKey(element, ctx));
    if (!element || !event) return;
    // the day the event was grabbed by: a multi-day event moves by the days it is dragged
    const sourceIndex = Number(element.closest<HTMLElement>(".ww-month__day")?.dataset.index);

    let ghost: HTMLElement | null = null;
    let over: HTMLElement | null = null;
    let targetIndex = -1;
    const setOver = (cell: HTMLElement | null) => {
      over?.classList.remove("ww-month__day--over");
      over = cell;
      over?.classList.add("ww-month__day--over");
    };
    const cleanup = () => {
      ghost?.remove();
      setOver(null);
      element.classList.remove("ww-month__event--dragging");
      setDragCursor(null);
      session = null;
    };

    session = trackPointer(down, 4, {
      onStart: () => {
        const rect = element.getBoundingClientRect();
        ghost = h(
          "div",
          { class: ctx.eventClass("ww-month__event ww-month__event--ghost", event), "aria-hidden": "true" },
          ctx.renderEventContent(event)
        );
        ghost.style.width = `${rect.width}px`;
        inheritTheme(element, ghost);
        document.body.append(ghost);
        element.classList.add("ww-month__event--dragging");
        setDragCursor("grabbing");
      },
      onMove: (e) => {
        if (ghost) {
          ghost.style.left = `${e.clientX + 8}px`;
          ghost.style.top = `${e.clientY + 8}px`;
        }
        const index = cellIndexAt(e.clientX, e.clientY);
        targetIndex = index >= 0 && canDropOn(days[index]) ? index : -1;
        setOver(targetIndex >= 0 ? cells[targetIndex] : null);
        ghost?.classList.toggle("ww-month__event--blocked", targetIndex < 0);
        setDragCursor(targetIndex >= 0 ? "grabbing" : "not-allowed");
      },
      onEnd: () => {
        cleanup();
        const target = days[targetIndex];
        const source = days[sourceIndex];
        const shift = target && source ? toDayMinutes(dateUtils, source, target) / (24 * 60) : 0;
        if (shift !== 0) {
          ctx.changeEvent(event.key, dateUtils.addDays(dateUtils.getStartOfDay(event.date), shift), {
            from: dateUtils.getHours(event.date) * 60 + dateUtils.getMinutes(event.date),
            duration: event.duration,
          });
        }
        ctx.refresh();
      },
      onCancel: cleanup,
    });
  });

  // Double-click an empty part of a day to create a one-hour event starting now.
  body.addEventListener("dblclick", (e) => {
    const target = e.target as Element;
    if (target.closest(".ww-month__event")) return;
    const cell = target.closest<HTMLElement>(".ww-month__day");
    if (!cell) return;
    const date = days[Number(cell.dataset.index)];
    if (!canDropOn(date)) return;
    const now = dateUtils.getNow();
    ctx.createEvent(date, {
      from: dateUtils.getHours(now) * 60 + dateUtils.getMinutes(now),
      duration: 60,
    });
  });

  bindEventShortcuts(body, ".ww-month__event", ctx);

  return root;
}
