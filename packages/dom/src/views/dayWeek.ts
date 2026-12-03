import {
  arrangeEventsByDay,
  buildTimeRows,
  formatNowOffset,
  getNowOffset,
  getTimeFrame,
  getVisibleDays,
  isPastDay,
  timelineToChangeInfo,
  type MeasuredEventData,
} from "@weekwise/core";

import { createAutoScroller, createPointerPreview, h, setDragCursor, trackPointer } from "../dom";
import { bindEventShortcuts, clamp, parseKey, type ViewContext } from "./context";

/** Day (1 column) and week (7 columns) timeline view. */
export function renderDayWeekView(ctx: ViewContext): HTMLElement {
  const { dateUtils, timeStep, rowHeight, bounds, preventOutBoundsChanges } = ctx;
  const rows = buildTimeRows(dateUtils, timeStep, bounds, preventOutBoundsChanges);
  const totalMinutes = rows.length * 60;
  const pxPerMinute = rowHeight / 60;
  const days = getVisibleDays(dateUtils, ctx.view, ctx.viewValue);
  const groups = arrangeEventsByDay(ctx.eventMap, dateUtils, totalMinutes);
  const todayIndex = days.findIndex((day) => dateUtils.isToday(day));

  const snapDown = (m: number) => Math.floor(m / timeStep) * timeStep;
  const snapUp = (m: number) => Math.ceil(m / timeStep) * timeStep;
  const snap = (m: number) => Math.round(m / timeStep) * timeStep;
  const toPercent = (m: number) => `${(m / totalMinutes) * 100}%`;

  /** Editable range of a day, in timeline minutes, aligned to the time step. */
  const frameOf = (date: Date): [number, number] => {
    if (!preventOutBoundsChanges) return [0, totalMinutes];
    const [top, bottom] = getTimeFrame(dateUtils, date, bounds);
    return [snapUp(top), Math.min(snapUp(bottom), totalMinutes)];
  };

  const canEditDay = (date: Date) =>
    !ctx.disabled && !ctx.isDayDisabled(date) && !(preventOutBoundsChanges && isPastDay(dateUtils, date));

  const canResize = (event: MeasuredEventData) => {
    if (ctx.disabled) return false;
    if (!preventOutBoundsChanges) return true;
    if (isPastDay(dateUtils, event.date)) return false;
    if (!dateUtils.isToday(event.date)) return true;
    const [top, bottom] = getTimeFrame(dateUtils, event.date, bounds);
    return event.start + event.duration > top && event.start < bottom;
  };

  // ---------------------------------------------------------------- markup
  const head = h(
    "div",
    { class: "ww-dayweek__head" },
    h("div", { class: "ww-dayweek__corner" }),
    days.map((day, idx) =>
      h(
        "div",
        { class: "ww-dayweek__day-header", "data-today": idx === todayIndex },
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
        class: ctx.eventClass(ctx.disabled ? "ww-event ww-event--disabled" : "ww-event", event),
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
      resizable && h("div", { class: "ww-event__resize ww-event__resize--top", "data-edge": "top" }),
      h("div", { class: "ww-event__content" }, ctx.renderEventContent(event)),
      resizable && h("div", { class: "ww-event__resize ww-event__resize--bottom", "data-edge": "bottom" })
    );
    return element;
  };

  const drawers = days.map((day, idx) => {
    const events = groups.find((group) => dateUtils.isSameDate(group.date, day))?.events ?? [];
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

  const root = h(
    "div",
    {
      class: ctx.scrollable ? "ww-dayweek ww-dayweek--scrollable" : "ww-dayweek",
      style: { "--ww-columns": days.length },
    },
    head,
    body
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
      tick = setTimeout(() => {
        updateNow();
        schedule();
      }, 60_000 - (Date.now() % 60_000) + 50);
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
  const midnight = new Date();
  midnight.setHours(24, 0, 1, 0);
  const rollover = setTimeout(ctx.refresh, midnight.getTime() - Date.now());
  ctx.onCleanup(() => clearTimeout(rollover));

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

  const autoScroll = ctx.scrollable ? createAutoScroller(body, () => session?.refresh()) : null;
  let session: ReturnType<typeof trackPointer> | null = null;
  ctx.onCleanup(() => {
    session?.abort();
    autoScroll?.stop();
  });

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

    session = trackPointer(down, Math.max(Math.min(5, timeStep), 1), {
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
        autoScroll?.update(e.clientY);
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
    });
  };

  // Drag the top or bottom edge of an event.
  const startResize = (down: PointerEvent, element: HTMLElement, edge: "top" | "bottom") => {
    const event = ctx.eventMap.get(parseKey(element, ctx));
    if (!event) return;
    const [frameTop, frameBottom] = frameOf(event.date);
    const originalTop = event.start;
    const originalEnd = event.start + event.duration;
    // Only clamp to the frame if the event started inside it.
    const lowest = preventOutBoundsChanges && originalTop >= frameTop ? frameTop : 0;
    const highest = preventOutBoundsChanges && originalEnd <= frameBottom ? frameBottom : totalMinutes;
    let top = originalTop;
    let end = originalEnd;

    session = trackPointer(down, 1, {
      onStart: () => {
        element.classList.add("ww-event--resizing");
      },
      onMove: (e) => {
        const minute = snap(minuteAt(e.clientY));
        if (edge === "top") {
          top = clamp(minute, lowest, originalEnd - timeStep);
        } else {
          end = clamp(minute, originalTop + timeStep, highest);
        }
        Object.assign(element.style, {
          top: toPercent(top),
          height: toPercent(end - top),
          left: "0%",
          width: "100%",
        });
        preview.show(e.clientX, e.clientY, ctx.previewText(event.date, top, end - top));
        autoScroll?.update(e.clientY);
      },
      onEnd: () => {
        finish();
        if (top !== originalTop || end !== originalEnd) {
          ctx.changeEvent(event.key, event.date, timelineToChangeInfo(top, end - top, bounds));
        }
        ctx.refresh();
      },
      onCancel: () => {
        finish();
        ctx.refresh();
      },
    });
  };

  // Move an event to another time or day.
  const startMove = (down: PointerEvent, element: HTMLElement) => {
    const event = ctx.eventMap.get(parseKey(element, ctx));
    if (!event) return;
    const duration = event.duration;
    const startMinute = minuteAt(down.clientY);
    const sourceIndex = drawers.findIndex((drawer) => drawer.contains(element));
    let ghost: HTMLElement | null = null;
    let target: { index: number; top: number } | null = null;

    session = trackPointer(down, 4, {
      onStart: () => {
        ghost = h(
          "div",
          { class: ctx.eventClass("ww-event ww-event--ghost", event), "aria-hidden": "true" },
          h("div", { class: "ww-event__content" }, ctx.renderEventContent(event))
        );
        viewport.append(ghost);
        element.classList.add("ww-event--dragging");
        setDragCursor("grabbing");
      },
      onMove: (e) => {
        if (!ghost) return;
        const index = columnIndexAt(e.clientX);
        const date = days[index];
        const [frameTop, frameBottom] = frameOf(date);
        const valid = canEditDay(date) && frameBottom - frameTop >= duration;
        const top = clamp(snap(event.start + minuteAt(e.clientY) - startMinute), frameTop, frameBottom - duration);
        target = valid ? { index, top } : null;

        const container = drawers[index].firstElementChild as HTMLElement;
        const viewportRect = viewport.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        Object.assign(ghost.style, {
          left: `${containerRect.left - viewportRect.left}px`,
          width: `${containerRect.width}px`,
          top: `${top * pxPerMinute}px`,
          height: `${duration * pxPerMinute}px`,
        });
        // Over a day or time the event cannot move to, the ghost stays, marked as blocked.
        ghost.classList.toggle("ww-event--blocked", !valid);
        setDragCursor(valid ? "grabbing" : "not-allowed");
        if (valid) preview.show(e.clientX, e.clientY, ctx.previewText(date, top, duration));
        else preview.hide();
        autoScroll?.update(e.clientY);
      },
      onEnd: () => {
        ghost?.remove();
        element.classList.remove("ww-event--dragging");
        finish();
        if (target && (target.index !== sourceIndex || target.top !== event.start)) {
          ctx.changeEvent(event.key, days[target.index], timelineToChangeInfo(target.top, duration, bounds));
        }
        ctx.refresh();
      },
      onCancel: () => {
        ghost?.remove();
        element.classList.remove("ww-event--dragging");
        finish();
      },
    });
  };

  viewport.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || ctx.disabled || session) return;
    const target = e.target as Element;

    const handle = target.closest<HTMLElement>(".ww-event__resize");
    if (handle) {
      e.preventDefault();
      startResize(e, handle.closest<HTMLElement>(".ww-event")!, handle.dataset.edge as "top" | "bottom");
      return;
    }

    const eventElement = target.closest<HTMLElement>(".ww-event");
    if (eventElement) {
      startMove(e, eventElement);
      return;
    }

    const drawer = target.closest<HTMLElement>(".ww-dayweek__drawer");
    if (drawer) {
      e.preventDefault();
      startCreate(e, Number(drawer.dataset.index));
    }
  });

  bindEventShortcuts(viewport, ".ww-event", ctx);

  return root;
}
