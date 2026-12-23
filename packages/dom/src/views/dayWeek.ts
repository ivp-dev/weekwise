import {
  EVENT_SLOT_ATTRIBUTE,
  getTimelineSlot,
  arrangeEventsByDay,
  getDayLabel,
  getDayTarget,
  getRangePreview,
  buildTimeRows,
  canResizeInTimeFrame,
  formatNowOffset,
  getColumnEventResources,
  getTimelineColumnGroups,
  getHiddenEvents,
  getRevealScrollTop,
  fromDayMinutes,
  getNowOffset,
  getTimeFrame,
  getVisibleDays,
  placeExternalDrop,
  isMultiDayRange,
  isPastDay,
  linkHorizontalScroll,
  moveEventResource,
  shallowEqual,
  placeEventRange,
  resizeEventRange,
  splitIntoColumns,
  timelineToChangeInfo,
  toDayMinutes,
  TOUCH_HOLD_DELAY,
  type CalendarDate,
  type ColumnResource,
  type EventData as CoreEventData,
  type MeasuredEventData as CoreMeasuredEventData,
  type EventPreview,
  type EventSegment,
  type ResourceKey,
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
  resourceAttributes,
  resourceOf,
  onMidnight,
  onMinute,
  type ViewContext,
} from "./context";

/** Width of the time column when `--ww-time-column` is not set, per calendar size. */
const TIME_COLUMN_WIDTH = { regular: 64, compact: 44, narrow: 40 } as const;
/** An event's part on the timeline: the store's drag source, one per day the event is shown in. */
const EVENT_SELECTOR = ".ww-event[data-key]";

/** Day and week timeline view: a column a day or, with resources, one for each of them a day. */
export function renderDayWeekView(ctx: ViewContext): HTMLElement {
  const { dateUtils, timeStep, hourHeight, bounds, preventOutBoundsChanges } = ctx;
  const rows = buildTimeRows(dateUtils, timeStep, bounds, preventOutBoundsChanges);
  const totalMinutes = rows.length * 60;
  const pxPerMinute = hourHeight / 60;
  const days = getVisibleDays(dateUtils, ctx.view, ctx.viewValue, ctx.startWeek, ctx.shownDays);
  const { columns: timeline, resourceOrder } = ctx;
  const groups = arrangeEventsByDay(ctx.eventMap, dateUtils, totalMinutes, days, bounds, timeline);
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
  const changeRange = (event: EventData, [start, end]: [number, number], resources?: readonly ResourceKey[]) => {
    const dayIndex = Math.floor(start / DAY);
    ctx.changeEvent(event.key, fromDayMinutes(dateUtils, days[0], dayIndex * DAY), {
      from: start - dayIndex * DAY,
      duration: end - start,
      ...(resources && { resources }),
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
  const titleOf = (resource: ColumnResource) =>
    ctx.resources.find(({ id }) => id === resource)?.title ?? ctx.messages.noResource;

  /** The heading of a day; over its resources, it stays in sight while they scroll. */
  const renderDayHeading = (idx: number, place?: { column: number; span: number }) => {
    const day = days[idx];
    const weekDay = dateUtils.weekDayShortName(dateUtils.getWeekDay(day));
    const content = [
      h("span", { class: "ww-dayweek__day-number" }, dateUtils.getMonthDay(day)),
      " ",
      h(
        "span",
        { class: "ww-dayweek__day-label" },
        h("span", { class: "ww-dayweek__day-name" }, weekDay),
        " ",
        idx === todayIndex && h("span", { class: "ww-dayweek__day-today" }, ctx.messages.today)
      ),
    ];
    return h(
      // a day of the week opens in the day view
      dayTarget ? "button" : "div",
      {
        class: place ? "ww-dayweek__day-header ww-dayweek__day-header--group" : "ww-dayweek__day-header",
        "data-today": idx === todayIndex,
        ...(place && { style: { "grid-column": `${place.column + 2} / span ${place.span}` } }),
        ...(dayTarget && {
          type: "button",
          "aria-label": getDayLabel(dateUtils, day, [weekDay, idx === todayIndex && ctx.messages.today]),
          "aria-current": idx === todayIndex ? "date" : undefined,
          onclick: () => ctx.openView(dayTarget, day),
        }),
      },
      place ? h("span", { class: "ww-dayweek__group-label" }, content) : content
    );
  };

  const renderResourceHeading = ({
    column,
    span,
    resource,
  }: {
    column: number;
    span: number;
    resource: ColumnResource;
  }) =>
    h(
      "div",
      {
        class: "ww-dayweek__resource",
        "data-group": resourceOrder === "byResource",
        "data-today": resourceOrder === "byDay" && timeline[column].dayIndex === todayIndex,
        title: titleOf(resource),
        style: { "grid-column": `${column + 2} / span ${span}` },
      },
      h("span", { class: "ww-dayweek__resource-title" }, titleOf(resource))
    );

  // with resources, two rows: the days over their resources, or the resources over their days
  const columnGroups = resourceOrder ? getTimelineColumnGroups(timeline, resourceOrder) : [];
  const isGroupStart = (idx: number) => idx > 0 && columnGroups.some(({ column }) => column === idx);
  const head = h(
    "div",
    { class: "ww-dayweek__head" },
    h("div", { class: "ww-dayweek__corner" }),
    resourceOrder === "byDay"
      ? [
          ...columnGroups.map((group) => renderDayHeading(group.dayIndex, group)),
          ...timeline.map(({ resource }, column) => renderResourceHeading({ column, span: 1, resource })),
        ]
      : [...columnGroups.map(renderResourceHeading), ...timeline.map(({ dayIndex }) => renderDayHeading(dayIndex))]
  );

  const grid = h(
    "div",
    { class: "ww-dayweek__grid", "aria-hidden": "true" },
    rows.map((row, rowIdx) =>
      h(
        "div",
        { class: "ww-dayweek__row", style: { height: `${hourHeight}px` } },
        row.steps.map(([, , outOfBounds], stepIdx) =>
          outOfBounds
            ? h("div", {
                class: "ww-dayweek__step ww-dayweek__step--out",
                // the hatching runs on from the top of the timeline
                style: { "--ww-y": `${rowIdx * hourHeight + (stepIdx * hourHeight) / row.steps.length}px` },
              })
            : h("div", { class: "ww-dayweek__step" })
        )
      )
    )
  );

  const times = h(
    "div",
    { class: "ww-dayweek__times" },
    rows.map((row) => h("time", { class: "ww-dayweek__time", style: { height: `${hourHeight}px` } }, row.time))
  );

  const renderEvent = (event: MeasuredEventData, column: number) => {
    const resizable = canResize(event);
    const element = h(
      "div",
      {
        class: eventClasses(ctx.disabled ? "ww-event ww-event--disabled" : "ww-event", event),
        role: "button",
        tabindex: 0,
        "data-key": String(event.key),
        ...resourceAttributes(timeline[column].resource),
        [EVENT_SLOT_ATTRIBUTE]: getTimelineSlot(column, event.start),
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

  const drawers = timeline.map(({ date: day, dayIndex, resource }, idx) => {
    const events = groups[idx].events;
    const past = isPastDay(dateUtils, day);
    return h(
      "div",
      {
        class: "ww-dayweek__drawer",
        "data-index": idx,
        "data-today": dayIndex === todayIndex,
        // the headings do not tell a screen reader whose column an event is in
        ...(resource !== undefined && {
          role: "group",
          "aria-label": `${titleOf(resource)}, ${dateUtils.format(day, "dateLong")}`,
        }),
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

  const columns = drawers.map((drawer, idx) =>
    h("div", { class: "ww-dayweek__column", "data-group-start": isGroupStart(idx) }, drawer)
  );

  const nowLine = h("div", { class: "ww-now-line", "aria-hidden": "true" });
  const viewport = h(
    "div",
    { class: "ww-dayweek__viewport", style: { height: `${rows.length * hourHeight}px` } },
    grid,
    times,
    columns,
    todayIndex >= 0 && nowLine
  );

  const hasEvents = groups.some(({ events }) => events.length > 0);
  const body = h(
    "div",
    {
      class: "ww-dayweek__body",
      "data-ww-scroll": true,
      // without events in it to go to, the keys scroll the timeline itself
      ...(ctx.scrollable && !hasEvents && { tabindex: 0 }),
    },
    viewport
  );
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
      class: ["ww-dayweek", ctx.scrollable && "ww-dayweek--scrollable", resourceOrder && "ww-dayweek--resources"]
        .filter(Boolean)
        .join(" "),
      style: { "--ww-columns": timeline.length },
    },
    head,
    allDayRow?.element,
    main
  );

  // the columns of many resources scroll sideways, their headings with them
  if (resourceOrder) {
    ctx.onCleanup(
      linkHorizontalScroll([body, head, allDayRow?.element, hiddenEvents].filter((x): x is HTMLElement => Boolean(x)))
    );
    // the room of the timeline's scrollbar, beside the others: they scroll as far as it does
    const fitScrollbar = () => {
      root.style.setProperty("--_ww-scrollbar", `${body.offsetWidth - body.clientWidth}px`);
    };
    ctx.onMount(fitScrollbar);
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(fitScrollbar);
      observer.observe(body);
      ctx.onCleanup(() => observer.disconnect());
    }
  }

  // ------------------------------------------------------------ now line
  if (todayIndex >= 0) {
    // today's columns: one, or one for each resource
    const marked = drawers
      .filter((_, idx) => timeline[idx].dayIndex === todayIndex)
      .map((drawer) => {
        const marker = h("div", { class: "ww-now-marker", "aria-hidden": "true" });
        const elapsed = preventOutBoundsChanges ? h("div", { class: "ww-dayweek__elapsed" }) : null;
        drawer.prepend(...[elapsed, marker].filter((x) => x !== null));
        return { drawer, marker, elapsed };
      });

    const updateNow = () => {
      const [offset, offLimits] = getNowOffset(dateUtils, bounds);
      const px = `${offset * pxPerMinute}px`;
      // Outside the rendered hours: hide the line instead of pinning it to an edge.
      nowLine.toggleAttribute("data-off-limits", offLimits);
      nowLine.style.setProperty("--ww-now-offset", px);
      nowLine.dataset.now = formatNowOffset(dateUtils, offset, bounds);
      for (const { drawer, marker, elapsed } of marked) {
        drawer.toggleAttribute("data-off-limits", offLimits);
        marker.style.setProperty("--ww-now-offset", px);
        if (elapsed) elapsed.style.height = px;
      }
    };
    updateNow();

    onMinute(ctx, updateNow);
  }

  // At midnight "today" moves: re-render so the highlighted column, the now
  // line and past-day restrictions follow it.
  onMidnight(ctx, ctx.refresh);

  // Labels stay on one line ("10:00 PM", larger fonts): widen the time column when the
  // theme's `--ww-time-column` does not hold them. Measured again once the fonts are there.
  const fitTimeColumn = () => {
    if (!root.isConnected) return;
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
    // only now, with nothing left to measure: a timeline laid out narrower would lose the end of its scroll
    root.style.removeProperty("--ww-time-column");
    const base = parseFloat(getComputedStyle(root).getPropertyValue("--ww-time-column")) || TIME_COLUMN_WIDTH[ctx.size];
    if (needed > base) root.style.setProperty("--ww-time-column", `${Math.ceil(needed)}px`);
  };
  ctx.onMount(fitTimeColumn);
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

  /** The day of the column at the pointer. */
  const dayIndexAt = (clientX: number) => timeline[columnIndexAt(clientX)].dayIndex;

  // columns of resources scroll sideways, whether the timeline scrolls or not
  const autoScroll =
    ctx.scrollable || resourceOrder ? createAutoScroller({ onScroll: () => session?.refresh() }) : null;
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

  /** The parts a range is drawn in: a column of each of `resources` on each day it covers. */
  const placesOf = (range: [number, number], resources: readonly ResourceKey[] | undefined) =>
    splitIntoColumns(range, days.length, bounds, timeline, resources);

  /**
   * Stand-ins of an event while it is moved or resized, or of a drag from elsewhere: one per column
   * the range covers (see `placesOf`), across the full width of each. `render` draws the card of
   * each, with where the range would be.
   */
  const createGhosts = (
    className: string,
    render: (segment: EventSegment, preview: EventPreview<CalendarDate>) => Node | null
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
      draw(range: [number, number], resources: readonly ResourceKey[] | undefined, blocked = false) {
        const places = placesOf(range, resources);
        // Re-create only when the days change; otherwise move the existing ones.
        if (places.length !== elements.length) {
          remove();
          elements = places.map(() => h("div", { "aria-hidden": "true" }, h("div", { class: "ww-event__content" })));
        }
        // the content shows where the event would be: re-drawn when that changes
        const key = `${range[0]}:${range[1]}`;
        const changed = key !== shown;
        shown = key;
        const where = getRangePreview(dateUtils, days[0], range);
        places.forEach((segment, idx) => {
          const element = elements[idx];
          element.className = eventClasses(`ww-event ${className}`, segment);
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
          const container = drawers[segment.column].querySelector<HTMLElement>(".ww-dayweek__events");
          if (container && element.parentElement !== container) container.append(element);
        });
      },
      remove,
    };
  };

  /** Stand-ins of the calendar's own `event`, its content showing where it would be. */
  const eventGhosts = (event: EventData, className: string) =>
    createGhosts(className, (segment, where) =>
      ctx.renderEventContent(event, {
        isStart: segment.isStart,
        isEnd: segment.isEnd,
        allDay: false,
        preview: where,
      })
    );

  const finish = () => {
    setDragCursor(null);
    preview.hide();
    autoScroll?.stop();
    session = null;
    root.classList.remove("ww-dayweek--resizing");
  };

  // Draw a new event on an empty part of a day.
  const startCreate = (down: PointerEvent, column: number) => {
    const { date, resource } = timeline[column];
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
          drawers[column].append(spotlight);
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
          if (end <= top) return;
          const resources = getColumnEventResources(resource);
          ctx.createEvent(date, { ...timelineToChangeInfo(top, end - top, bounds), ...(resources && { resources }) });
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
        setDragCursor("ns-resize");
      },
      onMove: (e) => {
        const next = resizeEventRange(
          { start: original[0], end: original[1] },
          edge,
          dayIndexAt(e.clientX),
          snap(minuteAt(e.clientY)),
          placement
        );
        // Where the edge cannot go, the last valid range stays.
        if (next) range = next;
        ghosts.draw(range, event.resources);
        setDragCursor(next ? "ns-resize" : "not-allowed");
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
    const column = timeline[columnIndexAt(x)];
    // a one-day event stays in the pointer's day, one across midnight keeps its days
    const { range, valid } = placeEventRange(
      event.duration,
      grabOffset,
      multiDay,
      column.dayIndex,
      minuteAt(y),
      placement,
      true
    );

    // The ghost follows the pointer; over a day or time the event cannot move to, it is blocked.
    const resources = moveEventResource(event.resources, ctx.grabbedResource, column.resource);
    const isResourceMoved = resources !== undefined && !shallowEqual(resources, event.resources);
    ghosts ??= eventGhosts(event, "ww-event--ghost");
    ghosts.draw(range, resources ?? event.resources, !valid);
    if (valid) previewRange(x, y, range);
    else preview.hide();
    drop = valid && (range[0] !== original[0] || isResourceMoved) ? () => changeRange(event, range, resources) : null;
    return valid ? range : null;
  };

  /**
   * Draws an all-day event as an hour at the pointer, inside the timeline: blocked where the day or
   * its time frame does not take all of it.
   */
  const showHour = (event: EventData, x: number, y: number) => {
    const { dayIndex: index, date, resource } = timeline[columnIndexAt(x)];
    const [frameTop, frameBottom] = frameOf(date);
    const duration = Math.max(60, timeStep);
    const timelineMinutes = (bounds.hideMinMaxTime ? bounds.hourMax - bounds.hourMin : 24) * 60;
    const top = clamp(snapDown(minuteAt(y)), 0, timelineMinutes - duration);
    const valid = canEditDay(date) && top >= frameTop && top + duration <= frameBottom;
    const range: [number, number] = [index * DAY + offset + top, index * DAY + offset + top + duration];
    const resources = moveEventResource(event.resources, ctx.grabbedResource, resource);
    ghosts ??= eventGhosts(event, "ww-event--ghost");
    ghosts.draw(range, resources ?? event.resources, !valid);
    if (valid) previewRange(x, y, range);
    else preview.hide();
    const info = { from: offset + top, duration, allDay: false, ...(resources && { resources }) };
    drop = valid ? () => ctx.changeEvent(event.key, date, info) : null;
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
    const column = timeline[columnIndexAt(x)];
    const resources = getColumnEventResources(column.resource);
    const { range, valid } = placeExternalDrop(
      dateUtils,
      data,
      ctx.externalDropDuration,
      column.dayIndex,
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
    ghosts?.draw(range, resources, !valid);
    // highlighted only where it can land: elsewhere the cursor tells it cannot
    const places = ghosts || !valid ? [] : placesOf(range, resources);
    // re-created only when the days change
    if (places.length !== externalSpots.length) {
      externalSpots.forEach((spot) => spot.remove());
      externalSpots = places.map(() => h("div", { class: "ww-dayweek__spotlight" }));
    }
    places.forEach((segment, idx) => {
      const spot = externalSpots[idx];
      spot.style.top = `${segment.start * pxPerMinute}px`;
      spot.style.height = `${segment.duration * pxPerMinute}px`;
      if (spot.parentElement !== drawers[segment.column]) drawers[segment.column].append(spot);
    });
    if (!valid) {
      preview.hide();
      drop = null;
      return false;
    }
    previewRange(x, y, range);
    const dayIndex = Math.floor(range[0] / DAY);
    const date = fromDayMinutes(dateUtils, days[0], dayIndex * DAY);
    const info = { from: range[0] - dayIndex * DAY, duration: range[1] - range[0], ...(resources && { resources }) };
    drop = (items) => ctx.dropExternal(date, info, items);
    return true;
  };

  /** Minutes from the start of `event` to the point of its `part` element grabbed at `y`. */
  const grabOffsetOf = (event: EventData, part: HTMLElement, y: number) => {
    const dayIndex = timeline.find((_, idx) => drawers[idx].contains(part))?.dayIndex ?? 0;
    return dayIndex * DAY + offset + minuteAt(y) - rangeOf(event)[0];
  };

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
          ctx.grabbedResource = resourceOf(source, ctx);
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
  const pxPerMinute = ctx.hourHeight / 60;
  const cells = columns.map(() => h("div", { class: "ww-dayweek__hidden-column" }));
  // what each cell shows, so a scroll that changes nothing keeps its buttons (and hover)
  const shown = cells.map(() => "");
  const layer = h("div", { class: "ww-dayweek__hidden" }, h("div"), cells);

  const button = (events: MeasuredEventData[], direction: "above" | "below") => {
    const [nearest] = events;
    if (!nearest) return null;
    const count = direction === "above" ? ctx.messages.earlier(events.length) : ctx.messages.later(events.length);
    // a narrow column has room for a count only
    const time =
      events.length === 1 && ctx.size !== "narrow" ? formatNowOffset(ctx.dateUtils, nearest.start, ctx.bounds) : null;
    return h(
      "button",
      {
        type: "button",
        class: "ww-hidden-events",
        "data-direction": direction,
        "aria-label": time ? `${count}, ${time}` : count,
        onclick: () =>
          scroller.scrollTo({
            top: getRevealScrollTop(nearest, pxPerMinute, scroller.scrollTop, scroller.clientHeight),
            behavior: "smooth",
          }),
      },
      chevron("ww-icon ww-hidden-events__icon"),
      time ?? events.length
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
