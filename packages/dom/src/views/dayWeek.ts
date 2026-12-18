import {
  arrangeEventsByDay,
  getDayTarget,
  buildTimeRows,
  formatNowOffset,
  getHiddenEvents,
  getRevealScrollTop,
  fromDayMinutes,
  getNowOffset,
  getTimeFrame,
  getVisibleDays,
  isPastDay,
  resizeEventRange,
  splitIntoDays,
  timelineToChangeInfo,
  toDayMinutes,
  TOUCH_HOLD_DELAY,
  type CalendarDate,
  type EventData as CoreEventData,
  type MeasuredEventData as CoreMeasuredEventData,
} from "@weekwise/core";

import { pickDropOperation, type DropItem } from "@weekwise/dnd";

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
  draggedEvent,
  eventDragItems,
  parseKey,
  type ViewContext,
} from "./context";

/** Width of the time column when `--ww-time-column` is not set, per calendar size. */
const TIME_COLUMN_WIDTH = { regular: 64, compact: 44, narrow: 40 } as const;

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
  // An event across midnight passes hours a time frame leaves out: only a frame covering
  // the whole day lets events reach into other days.
  const crossDays = !preventOutBoundsChanges || (bounds.hourMin <= 0 && bounds.hourMax >= 24);

  /** `[start, end]` of a whole event in wall-clock minutes from the first visible day. */
  const rangeOf = (event: EventData): [number, number] => {
    const start = toDayMinutes(dateUtils, days[0], event.date);
    return [start, start + event.duration];
  };

  const isMultiDay = ([start, end]: [number, number]) =>
    end > start && Math.floor(start / DAY) !== Math.ceil(end / DAY) - 1;

  /** Whether every visible day of a range can be edited. */
  const canCover = ([start, end]: [number, number]) => {
    for (
      let idx = Math.max(Math.floor(start / DAY), 0);
      idx <= Math.min(Math.ceil(end / DAY) - 1, days.length - 1);
      idx++
    ) {
      if (!canEditDay(days[idx])) return false;
    }
    return true;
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
    // The whole event's start: a part shown today may belong to an event from yesterday.
    if (isPastDay(dateUtils, ctx.eventMap.get(event.key)?.date ?? event.date)) return false;
    if (!dateUtils.isToday(event.date)) return true;
    const [top, bottom] = getTimeFrame(dateUtils, event.date, bounds);
    return event.start + event.duration > top && event.start < bottom;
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
    rows.map((row) =>
      h(
        "div",
        { class: "ww-dayweek__row", style: { height: `${rowHeight}px` } },
        row.steps.map(([, , outOfBounds]) =>
          h("div", { class: outOfBounds ? "ww-dayweek__step ww-dayweek__step--out" : "ww-dayweek__step" })
        )
      )
    )
  );

  const times = h(
    "div",
    { class: "ww-dayweek__times" },
    rows.map((row) => h("time", { class: "ww-dayweek__time", style: { height: `${rowHeight}px` } }, row.time))
  );

  const renderEvent = (event: MeasuredEventData) => {
    const resizable = canResize(event);
    const element = h(
      "div",
      {
        class: ctx.eventClass(eventClasses(ctx.disabled ? "ww-event ww-event--disabled" : "ww-event", event), event),
        role: "button",
        tabindex: 0,
        "data-key": String(event.key),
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
      h("div", { class: "ww-dayweek__events" }, events.map(renderEvent))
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
    [...viewport.querySelectorAll<HTMLElement>(".ww-event[data-key]")].filter(
      (element) => element.dataset.key === String(event.key)
    );

  /**
   * Stand-ins of an event while it is moved or resized: one per day the range covers,
   * across the full width of each day, so a range across midnight shows in every day.
   */
  const createGhosts = (event: EventData, className: string) => {
    let elements: HTMLElement[] = [];
    const remove = () => {
      elements.forEach((element) => element.remove());
      elements = [];
    };
    return {
      draw([start, end]: [number, number], blocked = false) {
        const segments = splitIntoDays(start, end, days.length, bounds);
        // Re-create only when the days change; otherwise move the existing ones.
        if (segments.length !== elements.length) {
          remove();
          elements = segments.map(() =>
            h(
              "div",
              { "aria-hidden": "true" },
              h(
                "div",
                { class: "ww-event__content" },
                ctx.renderEventContent(event, { isStart: true, isEnd: true, allDay: false })
              )
            )
          );
        }
        segments.forEach((segment, idx) => {
          const element = elements[idx];
          element.className = ctx.eventClass(eventClasses(`ww-event ${className}`, segment), event);
          element.classList.toggle("ww-event--blocked", blocked);
          Object.assign(element.style, {
            top: toPercent(segment.start),
            height: toPercent(segment.duration),
            left: "0%",
            width: "100%",
          });
          const container = drawers[segment.dayIndex].querySelector<HTMLElement>(".ww-dayweek__events")!;
          if (element.parentElement !== container) container.append(element);
        });
      },
      remove,
    };
  };

  const finish = () => {
    setDragCursor(null);
    preview.hide();
    autoScroll?.stop();
    session = null;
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
    const ghosts = createGhosts(event, "ww-event--ghost ww-event--resizing");
    let range = original;

    session = trackPointer(down, 1, {
      onStart: () => {
        parts.forEach((part) => part.classList.add("ww-event--hidden"));
      },
      onMove: (e) => {
        const next = resizeEventRange(
          { start: original[0], end: original[1] },
          edge,
          columnIndexAt(e.clientX),
          snap(minuteAt(e.clientY)),
          {
            dayCount: days.length,
            bounds,
            timeStep,
            crossDays,
            getFrame: (idx) => frameOf(days[idx]),
            canEditDay: (idx) => canEditDay(days[idx]),
          }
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
  const externalSpot = h("div", { class: "ww-dayweek__spotlight" });
  let drop: ((items: DropItem[]) => void) | null = null;

  const hideDrop = () => {
    ghosts?.remove();
    ghosts = null;
    externalSpot.remove();
    drop = null;
    preview.hide();
  };

  /** Draws the moved event at the pointer; returns its range there, or null where it cannot go. */
  const showMove = (event: EventData, x: number, y: number) => {
    if (!moving) return null;
    const { multiDay, grabOffset, original } = moving;
    const index = columnIndexAt(x);
    const date = days[index];
    let range: [number, number];
    let valid: boolean;

    if (multiDay) {
      // An event across midnight keeps its days, wherever its start lands.
      const start = snap(index * DAY + offset + minuteAt(y) - grabOffset);
      range = [start, start + event.duration];
      valid = crossDays && canCover(range);
    } else {
      // A one-day event stays in the pointer's day, inside its editable range.
      const [frameTop, frameBottom] = frameOf(date);
      const top = clamp(snap(minuteAt(y) - grabOffset), frameTop, frameBottom - event.duration);
      range = [index * DAY + offset + top, index * DAY + offset + top + event.duration];
      valid = canEditDay(date) && frameBottom - frameTop >= event.duration;
    }

    // Over a day or time the event cannot move to, the ghost stays, marked as blocked.
    ghosts ??= createGhosts(event, "ww-event--ghost");
    ghosts.draw(range, !valid);
    if (valid) previewRange(x, y, range);
    else preview.hide();
    drop = valid && range[0] !== original[0] ? () => changeRange(event, range) : null;
    return valid ? range : null;
  };

  /** Draws an all-day event as an hour at the pointer, inside the day and its time frame. */
  const showHour = (event: EventData, x: number, y: number) => {
    const index = columnIndexAt(x);
    const date = days[index];
    const [frameTop, frameBottom] = frameOf(date);
    const duration = Math.max(60, timeStep);
    const top = clamp(snapDown(minuteAt(y)), frameTop, frameBottom - duration);
    const valid = canEditDay(date) && frameBottom - frameTop >= duration;
    const range: [number, number] = [index * DAY + offset + top, index * DAY + offset + top + duration];
    ghosts ??= createGhosts(event, "ww-event--ghost");
    ghosts.draw(range, !valid);
    if (valid) previewRange(x, y, range);
    else preview.hide();
    drop = valid ? () => ctx.changeEvent(event.key, date, { from: offset + top, duration, allDay: false }) : null;
    return valid ? range : null;
  };

  /** Shows where a drag from elsewhere would land: `externalDropDuration` from the step under the pointer. */
  const showExternal = (x: number, y: number) => {
    const index = columnIndexAt(x);
    const date = days[index];
    const [frameTop, frameBottom] = frameOf(date);
    const duration = Math.min(ctx.externalDropDuration, frameBottom - frameTop);
    if (!canEditDay(date) || duration <= 0) {
      hideDrop();
      return false;
    }
    const top = clamp(snapDown(minuteAt(y)), frameTop, frameBottom - duration);
    externalSpot.style.top = `${top * pxPerMinute}px`;
    externalSpot.style.height = `${duration * pxPerMinute}px`;
    if (externalSpot.parentElement !== drawers[index]) drawers[index].append(externalSpot);
    previewRange(x, y, [index * DAY + offset + top, index * DAY + offset + top + duration]);
    drop = (items) => ctx.dropExternal(date, timelineToChangeInfo(top, duration, bounds), items);
    return true;
  };

  if (!ctx.disabled) {
    ctx.onCleanup(
      registerDragSource(viewport, {
        selector: ".ww-event[data-key]",
        getItems: (source) => eventDragItems(ctx, source),
        getAllowedDropOperations: () => ["move"],
        onDragStart: ({ source, y }) => {
          const event = ctx.eventMap.get(parseKey(source, ctx));
          if (!event) return;
          const original = rangeOf(event);
          const sourceIndex = drawers.findIndex((drawer) => drawer.contains(source));
          moving = {
            event,
            original,
            multiDay: isMultiDay(original),
            grabOffset: sourceIndex * DAY + offset + minuteAt(y) - original[0],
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
          if (ctx.acceptsExternalDrop(types)) return showExternal(x, y) ? pickDropOperation(allowed, "copy") : "cancel";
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
      startResize(e, handle.closest<HTMLElement>(".ww-event")!, handle.dataset.edge as "top" | "bottom");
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
