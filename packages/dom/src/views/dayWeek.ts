import {
  EVENT_SLOT_ATTRIBUTE,
  getTimelineSlot,
  arrangeEventsByDay,
  getDayTarget,
  getRangePreview,
  buildTimeRows,
  canResizeInTimeFrame,
  formatNowOffset,
  getHiddenEvents,
  getRevealScrollTop,
  fromDayMinutes,
  getNowOffset,
  getTimeFrame,
  getVisibleDays,
  placeExternalDrop,
  isMultiDayRange,
  isPastDay,
  placeEventRange,
  resizeEventRange,
  splitIntoDays,
  timelineToChangeInfo,
  toDayMinutes,
  TOUCH_HOLD_DELAY,
  type CalendarDate,
  type EventData as CoreEventData,
  type MeasuredEventData as CoreMeasuredEventData,
  type EventPreview,
  type EventSegment,
  type ResizeOptions,
} from "@weekwise/core";

import { pickDropOperation, type DropItem, type IDragTypes } from "@weekwise/dnd";

import type { ExternalDrag } from "../types";

type EventData = CoreEventData<unknown, CalendarDate>;
type MeasuredEventData = CoreMeasuredEventData<unknown, CalendarDate>;

import {
  blockTouchScroll,
  chevron,
  createAutoScroller,
  createPointerPreview,
  h,
  setDragCursor,
  trackPointer,
} from "../dom";
import { renderAllDayRow } from "./allDayRow";
import {
  bindEventShortcuts,
  clamp,
  dragCursorOf,
  draggedFromElsewhere,
  draggedEvent,
  eventDragItems,
  parseKey,
  type ViewContext,
} from "./context";

/** Width of the time column when `--ww-time-column` is not set, per calendar size. */
const TIME_COLUMN_WIDTH = { regular: 64, compact: 44, narrow: 40 } as const;
/** An event's part on the timeline: the store's drag source, one per day the event is shown in. */
const EVENT_SELECTOR = ".ww-event[data-key]";

/** Day (1 column) and week (7 columns) timeline view. */
export function renderDayWeekView(ctx: ViewContext): HTMLElement {
  const { dateUtils, timeStep, rowHeight, bounds, preventOutBoundsChanges } = ctx;
  const rows = buildTimeRows(dateUtils, timeStep, bounds, preventOutBoundsChanges);
  const totalMinutes = rows.length * 60;
  const pxPerMinute = rowHeight / 60;
  const days = getVisibleDays(dateUtils, ctx.view, ctx.viewValue);
  const groups = arrangeEventsByDay(ctx.eventMap, dateUtils, totalMinutes, days, bounds);
  const todayIndex = days.findIndex((day) => dateUtils.isToday(day));

  const snapDown = (m: number) => Math.floor(m / timeStep) * timeStep;
  const snapUp = (m: number) => Math.ceil(m / timeStep) * timeStep;
  const snap = (m: number) => Math.round(m / timeStep) * timeStep;
  const toPercent = (m: number) => `${(m / totalMinutes) * 100}%`;

  /** Editable range of a day, in timeline minutes, aligned to the time step. */
  const frameOf = (date: CalendarDate): [number, number] => {
    if (!preventOutBoundsChanges) return [0, totalMinutes];
    const [top, bottom] = getTimeFrame(dateUtils, date, bounds);
    return [snapUp(top), Math.min(snapUp(bottom), totalMinutes)];
  };

  const canEditDay = (date: CalendarDate) =>
    !ctx.disabled && !ctx.isDayDisabled(date) && !(preventOutBoundsChanges && isPastDay(dateUtils, date));

  const DAY = 24 * 60;
  /** Hidden hours above the timeline, in minutes. */
  const offset = bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0;

  /** `[start, end]` of a whole event in wall-clock minutes from the first visible day. */
  const rangeOf = (event: EventData): [number, number] => {
    const start = toDayMinutes(dateUtils, days[0], event.date);
    return [start, start + event.duration];
  };

  /** How a range may move, resize or land on the timeline (see `resizeEventRange`). */
  const placement: ResizeOptions = {
    dayCount: days.length,
    bounds,
    timeStep,
    acrossMidnight: ctx.allowAcrossMidnight,
    getFrame: (idx) => frameOf(days[idx]),
    canEditDay: (idx) => canEditDay(days[idx]),
  };

  /** Reports a range as a change: the start's day, minutes into it and the duration. */
  const changeRange = (event: EventData, [start, end]: [number, number]) => {
    const dayIndex = Math.floor(start / DAY);
    ctx.changeEvent(event.key, fromDayMinutes(dateUtils, days[0], dayIndex * DAY), {
      from: start - dayIndex * DAY,
      duration: end - start,
    });
  };

  const previewRange = (x: number, y: number, [start, end]: [number, number]) => {
    const dayIndex = Math.floor(start / DAY);
    const date = fromDayMinutes(dateUtils, days[0], dayIndex * DAY);
    preview.show(x, y, ctx.previewText(date, start - dayIndex * DAY - offset, end - start));
  };

  const canResize = (event: MeasuredEventData) => {
    if (ctx.disabled) return false;
    if (!preventOutBoundsChanges) return true;
    // The whole event: a part shown today may belong to an event from yesterday.
    return canResizeInTimeFrame(dateUtils, ctx.eventMap.get(event.key) ?? event, bounds);
  };

  // ---------------------------------------------------------------- markup
  const dayTarget = getDayTarget(ctx.views, ctx.view);
  const head = h(
    "div",
    { class: "ww-dayweek__head" },
    h("div", { class: "ww-dayweek__corner" }),
    days.map((day, idx) =>
      h(
        // a day of the week opens in the day view
        dayTarget ? "button" : "div",
        {
          class: "ww-dayweek__day-header",
          "data-today": idx === todayIndex,
          ...(dayTarget && {
            type: "button",
            "aria-label": dateUtils.format(day, "dateLong"),
            "aria-current": idx === todayIndex ? "date" : undefined,
            onclick: () => ctx.openView(dayTarget, day),
          }),
        },
        h("span", { class: "ww-dayweek__day-number" }, dateUtils.getMonthDay(day)),
        h(
          "span",
          { class: "ww-dayweek__day-label" },
          h("span", { class: "ww-dayweek__day-name" }, dateUtils.weekDayShortName(dateUtils.getWeekDay(day))),
          idx === todayIndex && h("span", { class: "ww-dayweek__day-today" }, ctx.messages.today)
        )
      )
    )
  );

  const grid = h(
    "div",
    { class: "ww-dayweek__grid", "aria-hidden": "true" },
    rows.map((row, rowIdx) =>
      h(
        "div",
        { class: "ww-dayweek__row", style: { height: `${rowHeight}px` } },
        row.steps.map(([, , outOfBounds], stepIdx) =>
          outOfBounds
            ? h("div", {
                class: "ww-dayweek__step ww-dayweek__step--out",
                // the hatching runs on from the top of the timeline
                style: { "--ww-y": `${rowIdx * rowHeight + (stepIdx * rowHeight) / row.steps.length}px` },
              })
            : h("div", { class: "ww-dayweek__step" })
        )
      )
    )
  );

  const times = h(
    "div",
    { class: "ww-dayweek__times" },
    rows.map((row) => h("time", { class: "ww-dayweek__time", style: { height: `${rowHeight}px` } }, row.time))
  );

  const renderEvent = (event: MeasuredEventData, dayIndex: number) => {
    const resizable = canResize(event);
    const element = h(
      "div",
      {
        class: ctx.eventClass(eventClasses(ctx.disabled ? "ww-event ww-event--disabled" : "ww-event", event), event),
        role: "button",
        tabindex: 0,
        "data-key": String(event.key),
        [EVENT_SLOT_ATTRIBUTE]: getTimelineSlot(dayIndex, event.start),
        style: {
          top: `${event.rect.y}%`,
          left: `${event.rect.x}%`,
          width: `${event.rect.width}%`,
          height: `${event.rect.height}%`,
        },
      },
      // Edges only where the event starts and ends, not at midnight between its days.
      resizable && event.isStart && h("div", { class: "ww-event__resize ww-event__resize--top", "data-edge": "top" }),
      h(
        "div",
        { class: "ww-event__content" },
        ctx.renderEventContent(event, { isStart: event.isStart, isEnd: event.isEnd, allDay: false })
      ),
      resizable &&
        event.isEnd &&
        h("div", { class: "ww-event__resize ww-event__resize--bottom", "data-edge": "bottom" })
    );
    return element;
  };

  const drawers = days.map((day, idx) => {
    const events = groups[idx].events;
    const past = isPastDay(dateUtils, day);
    return h(
      "div",
      {
        class: "ww-dayweek__drawer",
        "data-index": idx,
        "data-today": idx === todayIndex,
        "data-past": preventOutBoundsChanges && past,
        "data-disabled": ctx.isDayDisabled(day),
      },
      h(
        "div",
        { class: "ww-dayweek__events" },
        events.map((event) => renderEvent(event, idx))
      )
    );
  });

  const columns = drawers.map((drawer) => h("div", { class: "ww-dayweek__column" }, drawer));

  const nowLine = h("div", { class: "ww-now-line", "aria-hidden": "true" });
  const viewport = h(
    "div",
    { class: "ww-dayweek__viewport", style: { height: `${rows.length * rowHeight}px` } },
    grid,
    times,
    columns,
    todayIndex >= 0 && nowLine
  );

  const body = h("div", { class: "ww-dayweek__body", "data-ww-scroll": true }, viewport);
  const hiddenEvents = ctx.scrollable
    ? renderHiddenEvents(
        ctx,
        body,
        groups.map(({ events }) => events)
      )
    : null;
  const main = h("div", { class: "ww-dayweek__main" }, body, hiddenEvents);

  const allDayRow = ctx.allDayRow ? renderAllDayRow(ctx, days) : null;

  const root = h(
    "div",
    {
      class: ctx.scrollable ? "ww-dayweek ww-dayweek--scrollable" : "ww-dayweek",
      style: { "--ww-columns": days.length },
    },
    head,
    allDayRow?.element,
    main
  );

  // ------------------------------------------------------------ now line
  if (todayIndex >= 0) {
    const drawer = drawers[todayIndex];
    const marker = h("div", { class: "ww-now-marker", "aria-hidden": "true" });
    const elapsed = preventOutBoundsChanges && h("div", { class: "ww-dayweek__elapsed" });
    drawer.prepend(...[elapsed, marker].filter((x): x is HTMLDivElement => Boolean(x)));

    const updateNow = () => {
      const [offset, offLimits] = getNowOffset(dateUtils, bounds);
      const px = `${offset * pxPerMinute}px`;
      // Outside the rendered hours: hide the line instead of pinning it to an edge.
      drawer.toggleAttribute("data-off-limits", offLimits);
      nowLine.toggleAttribute("data-off-limits", offLimits);
      nowLine.style.setProperty("--ww-now-offset", px);
      nowLine.dataset.now = formatNowOffset(dateUtils, offset, bounds);
      marker.style.setProperty("--ww-now-offset", px);
      if (elapsed) elapsed.style.height = px;
    };
    updateNow();

    // Tick on every minute boundary. A chain of timeouts (not setInterval)
    // re-aligns after throttling or sleep instead of drifting.
    let tick: ReturnType<typeof setTimeout>;
    const schedule = () => {
      tick = setTimeout(
        () => {
          updateNow();
          schedule();
        },
        60_000 - (Date.now() % 60_000) + 50
      );
    };
    schedule();

    // Catch up immediately when the tab becomes visible again (e.g. after sleep).
    const handleVisibility = () => document.visibilityState === "visible" && updateNow();
    document.addEventListener("visibilitychange", handleVisibility);

    ctx.onCleanup(() => {
      clearTimeout(tick);
      document.removeEventListener("visibilitychange", handleVisibility);
    });
  }

  // At midnight "today" moves: re-render so the highlighted column, the now
  // line and past-day restrictions follow it.
  // (the next midnight in the adapter's time zone)
  const midnight = dateUtils.toMillis(dateUtils.addDays(dateUtils.getToday(), 1));
  const rollover = setTimeout(ctx.refresh, midnight - Date.now() + 1000);
  ctx.onCleanup(() => clearTimeout(rollover));

  // Labels stay on one line ("10:00 PM", larger fonts): widen the time column when the
  // theme's `--ww-time-column` does not hold them. Measured once the view is in the page.
  const fitTimeColumn = () => {
    if (!root.isConnected) return;
    root.style.removeProperty("--ww-time-column");
    const base = parseFloat(getComputedStyle(root).getPropertyValue("--ww-time-column")) || TIME_COLUMN_WIDTH[ctx.size];
    const range = document.createRange();
    // no layout to measure (jsdom)
    if (typeof range.getBoundingClientRect !== "function") return;
    let needed = 0;
    for (const label of root.querySelectorAll<HTMLElement>(".ww-dayweek__time")) {
      range.selectNodeContents(label);
      const style = getComputedStyle(label);
      const width =
        range.getBoundingClientRect().width + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      needed = Math.max(needed, width);
    }
    if (needed > base) root.style.setProperty("--ww-time-column", `${Math.ceil(needed)}px`);
  };
  const fitFrame = requestAnimationFrame(fitTimeColumn);
  void document.fonts?.ready.then(fitTimeColumn);
  ctx.onCleanup(() => cancelAnimationFrame(fitFrame));

  // ------------------------------------------------------- interactions
  const preview = createPointerPreview(root);
  ctx.onCleanup(preview.hide);

  const minuteAt = (clientY: number) =>
    clamp((clientY - viewport.getBoundingClientRect().top) / pxPerMinute, 0, totalMinutes);

  const columnIndexAt = (clientX: number) => {
    let best = 0;
    let bestDistance = Infinity;
    drawers.forEach((drawer, idx) => {
      const rect = drawer.getBoundingClientRect();
      const distance = clientX < rect.left ? rect.left - clientX : clientX > rect.right ? clientX - rect.right : 0;
      if (distance < bestDistance) {
        best = idx;
        bestDistance = distance;
      }
    });
    return best;
  };

  const autoScroll = ctx.scrollable ? createAutoScroller({ onScroll: () => session?.refresh() }) : null;
  let session: ReturnType<typeof trackPointer> | null = null;
  ctx.onCleanup(() => {
    session?.abort();
    autoScroll?.stop();
  });

  /** Elements of an event: one per day it is shown in. */
  const partsOf = (event: EventData) =>
    [...viewport.querySelectorAll<HTMLElement>(EVENT_SELECTOR)].filter(
      (element) => element.dataset.key === String(event.key)
    );

  /**
   * Stand-ins of an event while it is moved or resized, or of a drag from elsewhere: one per day
   * the range covers, across the full width of each day, so a range across midnight shows in
   * every day. `render` draws the content of each, with where the range would be; `event`, when
   * the calendar's own, adds its classes.
   */
  const createGhosts = (
    className: string,
    render: (segment: EventSegment, preview: EventPreview<CalendarDate>) => Node | null,
    event?: EventData
  ) => {
    let elements: HTMLElement[] = [];
    /** The range the content shows the time of. */
    let shown = "";
    const remove = () => {
      elements.forEach((element) => element.remove());
      elements = [];
      shown = "";
    };
    return {
      draw(range: [number, number], blocked = false) {
        const segments = splitIntoDays(range[0], range[1], days.length, bounds);
        // Re-create only when the days change; otherwise move the existing ones.
        if (segments.length !== elements.length) {
          remove();
          elements = segments.map(() => h("div", { "aria-hidden": "true" }, h("div", { class: "ww-event__content" })));
        }
        // the content shows where the event would be: re-drawn when that changes
        const key = `${range[0]}:${range[1]}`;
        const changed = key !== shown;
        shown = key;
        const where = getRangePreview(dateUtils, days[0], range);
        segments.forEach((segment, idx) => {
          const element = elements[idx];
          const classes = eventClasses(`ww-event ${className}`, segment);
          element.className = event ? ctx.eventClass(classes, event) : classes;
          element.classList.toggle("ww-event--blocked", blocked);
          Object.assign(element.style, {
            top: toPercent(segment.start),
            height: toPercent(segment.duration),
            left: "0%",
            width: "100%",
          });
          if (changed) {
            element.firstElementChild?.replaceChildren(render(segment, where) ?? "");
          }
          const container = drawers[segment.dayIndex].querySelector<HTMLElement>(".ww-dayweek__events");
          if (container && element.parentElement !== container) container.append(element);
        });
      },
      remove,
    };
  };

  /** Stand-ins of the calendar's own `event`, its content showing where it would be. */
  const eventGhosts = (event: EventData, className: string) =>
    createGhosts(
      className,
      (segment, where) =>
        ctx.renderEventContent(event, {
          isStart: segment.isStart,
          isEnd: segment.isEnd,
          allDay: false,
          preview: where,
        }),
      event
    );

  const finish = () => {
    setDragCursor(null);
    preview.hide();
    autoScroll?.stop();
    session = null;
    root.classList.remove("ww-dayweek--resizing");
  };

  // Draw a new event on an empty part of a day.
  const startCreate = (down: PointerEvent, dayIndex: number) => {
    const date = days[dayIndex];
    if (!canEditDay(date)) return;
    const [frameTop, frameBottom] = frameOf(date);
    const startMinute = minuteAt(down.clientY);
    if (startMinute < frameTop || startMinute > frameBottom) return;

    const anchor = snapDown(startMinute);
    const spotlight = h("div", { class: "ww-dayweek__spotlight" });
    let top = anchor;
    let end = anchor + timeStep;

    session = trackPointer(
      down,
      Math.max(Math.min(5, timeStep), 1),
      {
        onStart: () => {
          drawers[dayIndex].append(spotlight);
        },
        onMove: (e) => {
          const minute = minuteAt(e.clientY);
          if (minute >= anchor) {
            top = anchor;
            end = Math.max(snapUp(minute), anchor + timeStep);
          } else {
            top = snapDown(minute);
            end = anchor + timeStep;
          }
          top = Math.max(top, frameTop);
          end = Math.min(end, frameBottom);
          if (end - top < timeStep) top = Math.max(end - timeStep, frameTop);

          spotlight.style.top = `${top * pxPerMinute}px`;
          spotlight.style.height = `${(end - top) * pxPerMinute}px`;
          preview.show(e.clientX, e.clientY, ctx.previewText(date, top, end - top));
          autoScroll?.update({ pointer: { x: e.clientX, y: e.clientY }, containers: [body] });
        },
        onEnd: () => {
          spotlight.remove();
          finish();
          if (end > top) ctx.createEvent(date, timelineToChangeInfo(top, end - top, bounds));
        },
        onCancel: () => {
          spotlight.remove();
          finish();
        },
      },
      TOUCH_HOLD_DELAY
    );
  };

  // Drag the top or bottom edge of an event, into other days too (like macOS Calendar):
  // past midnight the first day fills to its end and the pointer's day takes the rest.
  const startResize = (down: PointerEvent, element: HTMLElement, edge: "top" | "bottom") => {
    const event = ctx.eventMap.get(parseKey(element, ctx));
    if (!event) return;
    const original = rangeOf(event);
    const parts = partsOf(event);
    const ghosts = eventGhosts(event, "ww-event--ghost ww-event--resizing");
    let range = original;

    session = trackPointer(down, 1, {
      onStart: () => {
        parts.forEach((part) => part.classList.add("ww-event--hidden"));
        root.classList.add("ww-dayweek--resizing");
      },
      onMove: (e) => {
        const next = resizeEventRange(
          { start: original[0], end: original[1] },
          edge,
          columnIndexAt(e.clientX),
          snap(minuteAt(e.clientY)),
          placement
        );
        // Where the edge cannot go, the last valid range stays.
        if (next) range = next;
        ghosts.draw(range);
        setDragCursor(next ? null : "not-allowed");
        previewRange(e.clientX, e.clientY, range);
        autoScroll?.update({ pointer: { x: e.clientX, y: e.clientY }, containers: [body] });
      },
      onEnd: () => {
        ghosts.remove();
        finish();
        if (range[0] !== original[0] || range[1] !== original[1]) changeRange(event, range);
        ctx.refresh();
      },
      onCancel: () => {
        ghosts.remove();
        finish();
        ctx.refresh();
      },
    });
  };

  // Move an event to another time or day: an event is a drag source of the calendar's store, the
  // timeline one of its drop targets. An event of the timeline dropped on the row of all-day
  // events becomes all-day there; an all-day event dropped here becomes an hour.
  const { registerDragSource, registerDropTarget } = ctx.dnd.getState();

  /** The event of the timeline being dragged, and where it was grabbed. */
  let moving: {
    event: EventData;
    original: [number, number];
    multiDay: boolean;
    /** Where the event was grabbed, from its start: kept while it moves. */
    grabOffset: number;
    parts: HTMLElement[];
  } | null = null;
  // what the timeline shows of a dragged event or a drag from elsewhere, and what a drop does
  let ghosts: ReturnType<typeof createGhosts> | null = null;
  let externalSpots: HTMLElement[] = [];
  let drop: ((items: DropItem[]) => void) | null = null;

  const hideDrop = () => {
    ghosts?.remove();
    ghosts = null;
    externalSpots.forEach((spot) => spot.remove());
    externalSpots = [];
    drop = null;
    preview.hide();
  };

  /** Draws the moved event at the pointer; returns its range there, or null where it cannot go. */
  const showMove = (event: EventData, x: number, y: number) => {
    if (!moving) return null;
    const { multiDay, grabOffset, original } = moving;
    // a one-day event stays in the pointer's day, one across midnight keeps its days
    const { range, valid } = placeEventRange(
      event.duration,
      grabOffset,
      multiDay,
      columnIndexAt(x),
      minuteAt(y),
      placement,
      true
    );

    // The ghost follows the pointer; over a day or time the event cannot move to, it is blocked.
    ghosts ??= eventGhosts(event, "ww-event--ghost");
    ghosts.draw(range, !valid);
    if (valid) previewRange(x, y, range);
    else preview.hide();
    drop = valid && range[0] !== original[0] ? () => changeRange(event, range) : null;
    return valid ? range : null;
  };

  /**
   * Draws an all-day event as an hour at the pointer, inside the timeline: blocked where the day or
   * its time frame does not take all of it.
   */
  const showHour = (event: EventData, x: number, y: number) => {
    const index = columnIndexAt(x);
    const date = days[index];
    const [frameTop, frameBottom] = frameOf(date);
    const duration = Math.max(60, timeStep);
    const timeline = (bounds.hideMinMaxTime ? bounds.hourMax - bounds.hourMin : 24) * 60;
    const top = clamp(snapDown(minuteAt(y)), 0, timeline - duration);
    const valid = canEditDay(date) && top >= frameTop && top + duration <= frameBottom;
    const range: [number, number] = [index * DAY + offset + top, index * DAY + offset + top + duration];
    ghosts ??= eventGhosts(event, "ww-event--ghost");
    ghosts.draw(range, !valid);
    if (valid) previewRange(x, y, range);
    else preview.hide();
    drop = valid ? () => ctx.changeEvent(event.key, date, { from: offset + top, duration, allDay: false }) : null;
    return valid ? range : null;
  };

  /**
   * Shows where a drag from elsewhere would land, as an event moved there would: an event of
   * another calendar as long as it is, with the point it was grabbed at under the pointer, across
   * midnight in every day it reaches; anything else from the step under the pointer,
   * `externalDropDuration` long. Where it cannot land, it is drawn blocked.
   */
  const showExternal = (x: number, y: number, types: IDragTypes) => {
    const data = draggedFromElsewhere(ctx);
    const { range, valid } = placeExternalDrop(
      dateUtils,
      data,
      ctx.externalDropDuration,
      columnIndexAt(x),
      minuteAt(y),
      placement
    );
    // Drawn by `renderExternalDrop`, as a moved event is; else the place is highlighted. Whether it
    // draws is asked as the drag comes over the timeline, and that content is the first drawn.
    if (!ghosts && externalSpots.length === 0) {
      const drag: ExternalDrag = { types, event: data };
      const content = ctx.renderExternalDrop(drag, {
        isStart: true,
        isEnd: true,
        allDay: false,
        preview: getRangePreview(dateUtils, days[0], range),
      });
      if (content) {
        let first: Node | null = content;
        ghosts = createGhosts("ww-event--ghost", (segment, where) => {
          const whole = first && segment.isStart && segment.isEnd ? first : null;
          first = null;
          return (
            whole ??
            ctx.renderExternalDrop(drag, {
              isStart: segment.isStart,
              isEnd: segment.isEnd,
              allDay: false,
              preview: where,
            })
          );
        });
      }
    }
    ghosts?.draw(range, !valid);
    // highlighted only where it can land: elsewhere the cursor tells it cannot
    const segments = ghosts || !valid ? [] : splitIntoDays(range[0], range[1], days.length, bounds);
    // re-created only when the days change
    if (segments.length !== externalSpots.length) {
      externalSpots.forEach((spot) => spot.remove());
      externalSpots = segments.map(() => h("div", { class: "ww-dayweek__spotlight" }));
    }
    segments.forEach((segment, idx) => {
      const spot = externalSpots[idx];
      spot.style.top = `${segment.start * pxPerMinute}px`;
      spot.style.height = `${segment.duration * pxPerMinute}px`;
      if (spot.parentElement !== drawers[segment.dayIndex]) drawers[segment.dayIndex].append(spot);
    });
    if (!valid) {
      preview.hide();
      drop = null;
      return false;
    }
    previewRange(x, y, range);
    const dayIndex = Math.floor(range[0] / DAY);
    const date = fromDayMinutes(dateUtils, days[0], dayIndex * DAY);
    drop = (items) => ctx.dropExternal(date, { from: range[0] - dayIndex * DAY, duration: range[1] - range[0] }, items);
    return true;
  };

  /** Minutes from the start of `event` to the point of its `part` element grabbed at `y`. */
  const grabOffsetOf = (event: EventData, part: HTMLElement, y: number) =>
    drawers.findIndex((drawer) => drawer.contains(part)) * DAY + offset + minuteAt(y) - rangeOf(event)[0];

  if (!ctx.disabled) {
    ctx.onCleanup(
      registerDragSource(viewport, {
        selector: EVENT_SELECTOR,
        getItems: (source, { y }) => eventDragItems(ctx, source, (event) => grabOffsetOf(event, source, y)),
        getAllowedDropOperations: () => ["move"],
        onDragStart: ({ source, y }) => {
          const event = ctx.eventMap.get(parseKey(source, ctx));
          if (!event) return;
          const original = rangeOf(event);
          moving = {
            event,
            original,
            multiDay: isMultiDayRange(original),
            grabOffset: grabOffsetOf(event, source, y),
            parts: partsOf(event),
          };
          moving.parts.forEach((part) => part.classList.add("ww-event--dragging"));
          setDragCursor("grabbing");
        },
        onDragMove: () => setDragCursor(dragCursorOf(ctx)),
        onDragEnd: ({ dropOperation }) => {
          moving?.parts.forEach((part) => part.classList.remove("ww-event--dragging"));
          moving = null;
          finish();
          if (dropOperation !== "cancel") ctx.refresh();
        },
      })
    );

    ctx.onCleanup(
      registerDropTarget(body, {
        data: { timeline: true },
        // resolved, and drawn, at every point the pointer is over
        getDropOperationForPoint: (types, allowed, { x, y }) => {
          if (ctx.acceptsExternalDrop(types)) {
            return showExternal(x, y, types) ? pickDropOperation(allowed, "copy") : "cancel";
          }
          const event = types.has(ctx.eventDragType) ? draggedEvent(ctx) : undefined;
          if (!event) return "cancel";
          const range = moving?.event.key === event.key ? showMove(event, x, y) : showHour(event, x, y);
          return range ? "move" : "cancel";
        },
        onDropExit: hideDrop,
        onDrop: ({ items }) => drop?.(items),
      })
    );

    // the timeline scrolls under one of its events held near its edges, but not under the row of
    // all-day events; under another drag of the store (the page's) only while it is over the timeline
    ctx.onCleanup(
      ctx.dnd.subscribe((state) => {
        if (!autoScroll) return;
        const { dropTargets } = state.droppable;
        const own = draggedEvent(ctx, state) !== undefined;
        const scrolls = own ? !(allDayRow !== null && dropTargets.has(allDayRow.element)) : dropTargets.has(body);
        if (state.draggable.isDragging && scrolls) {
          autoScroll.update({ pointer: { x: state.draggable.x, y: state.draggable.y }, containers: [body] });
        } else autoScroll.stop();
      })
    );
  }

  // a swipe scrolls the calendar; a long press creates or moves an event
  blockTouchScroll(viewport);
  viewport.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || ctx.disabled || session?.isTracking()) return;
    const target = e.target as Element;

    const handle = target.closest<HTMLElement>(".ww-event__resize");
    if (handle) {
      e.preventDefault();
      const part = handle.closest<HTMLElement>(".ww-event");
      if (part) startResize(e, part, handle.dataset.edge as "top" | "bottom");
      return;
    }

    // an event is moved by the store's drag
    if (target.closest(".ww-event")) return;

    const drawer = target.closest<HTMLElement>(".ww-dayweek__drawer");
    if (drawer) {
      e.preventDefault();
      startCreate(e, Number(drawer.dataset.index));
    }
  });

  bindEventShortcuts(viewport, ".ww-event", ctx);

  return root;
}

/** `base` plus the classes of a part of an event that continues from / into another day. */
function eventClasses(base: string, part: { isStart: boolean; isEnd: boolean }) {
  return [base, !part.isStart && "ww-event--continued-before", !part.isEnd && "ww-event--continued-after"]
    .filter(Boolean)
    .join(" ");
}

/**
 * Buttons at the top and bottom of each day column of the scrolled timeline `scroller`,
 * to the events above or below what is in view.
 */
function renderHiddenEvents(ctx: ViewContext, scroller: HTMLElement, columns: MeasuredEventData[][]): HTMLElement {
  const pxPerMinute = ctx.rowHeight / 60;
  const cells = columns.map(() => h("div", { class: "ww-dayweek__hidden-column" }));
  // what each cell shows, so a scroll that changes nothing keeps its buttons (and hover)
  const shown = cells.map(() => "");
  const layer = h("div", { class: "ww-dayweek__hidden" }, h("div"), cells);

  const button = (events: MeasuredEventData[], direction: "above" | "below") => {
    const [nearest] = events;
    if (!nearest) return null;
    return h(
      "button",
      {
        type: "button",
        class: "ww-hidden-events",
        "data-direction": direction,
        "aria-label": direction === "above" ? ctx.messages.earlier(events.length) : ctx.messages.later(events.length),
        onclick: () =>
          scroller.scrollTo({
            top: getRevealScrollTop(nearest, pxPerMinute, scroller.scrollTop, scroller.clientHeight),
            behavior: "smooth",
          }),
      },
      chevron("ww-icon ww-hidden-events__icon"),
      // a narrow column has room for a count only
      events.length === 1 && ctx.size !== "narrow"
        ? formatNowOffset(ctx.dateUtils, nearest.start, ctx.bounds)
        : events.length
    );
  };

  const update = () => {
    const { scrollTop, clientHeight } = scroller;
    // no layout to measure (jsdom)
    if (clientHeight <= 0) return;
    columns.forEach((events, idx) => {
      const { above, below } = getHiddenEvents(events, pxPerMinute, scrollTop, clientHeight);
      const key = `${above.map((e) => e.key).join()}|${below.map((e) => e.key).join()}`;
      const cell = cells[idx];
      if (!cell || shown[idx] === key) return;
      shown[idx] = key;
      cell.replaceChildren(...[button(above, "above"), button(below, "below")].filter((x) => x !== null));
    });
  };

  scroller.addEventListener("scroll", update, { passive: true });
  const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
  resizeObserver?.observe(scroller);
  // once the view is in the page and scrolled back to where it was
  const frame = requestAnimationFrame(update);
  ctx.onCleanup(() => {
    cancelAnimationFrame(frame);
    resizeObserver?.disconnect();
    scroller.removeEventListener("scroll", update);
  });

  return layer;
}
