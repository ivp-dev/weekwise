import {
  buildEventMap,
  formatTimelineRange,
  resolveMessages,
  getEventTimeFrameFromInfo,
  getNavigationTarget,
  getTimelineRange,
  getCalendarSize,
  getViewChangeTarget,
  normalizeViewValue,
  ROW_HEIGHTS,
  transferDay,
  type CalendarDate,
  type CalendarSize,
  type CalendarView,
  type EventChangeInfo,
  type EventData,
  type EventKey,
  type EventMap,
} from "@weekwise/core";

import { h } from "./dom";
import type { CalendarInstance, CalendarOptions } from "./types";
import type { ViewContext } from "./views/context";
import { renderDayWeekView } from "./views/dayWeek";
import { renderMonthView } from "./views/month";
import { renderToolbar } from "./views/toolbar";

/**
 * Renders a day/week/month calendar into `container`.
 *
 * ```ts
 * const calendar = createCalendar(document.getElementById("calendar")!, {
 *   adapter: new DateFnsAdapter(),
 *   items: events,
 *   eventTimeFrameResolver: (e) => ({ start: e.start, end: e.end }),
 *   eventKeyResolver: (e) => e.id,
 *   renderEvent: (e) => e.title,
 *   onEventChange: (e, start, end) => calendar.update({ items: move(e, start, end) }),
 * });
 * ```
 */
export function createCalendar<TValue, TDate = Date>(
  container: HTMLElement,
  initialOptions: CalendarOptions<TValue, TDate>
): CalendarInstance<TValue, TDate> {
  // Inside, dates are opaque: only the adapter reads or changes them.
  let options = initialOptions as unknown as CalendarOptions<TValue, CalendarDate>;
  let view: CalendarView = options.view ?? "week";
  let viewValue = normalize(view, options.viewValue);
  let eventMap: EventMap<TValue, CalendarDate> = new Map();
  let cleanups: (() => void)[] = [];
  let destroyed = false;

  const root = h("div", { class: "ww-calendar" });
  container.append(root);

  // Layout for the container's width: compact in a widget, narrow on a phone.
  let size: CalendarSize = "regular";
  const applySize = (next: CalendarSize) => {
    size = next;
    root.classList.toggle("ww-calendar--compact", next !== "regular");
    root.classList.toggle("ww-calendar--narrow", next === "narrow");
  };
  applySize(getCalendarSize(root.getBoundingClientRect().width));
  const resizeObserver =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(([entry]) => {
          if (!entry) return;
          const next = getCalendarSize(entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width);
          if (next === size) return;
          applySize(next);
          // rows of another height
          render();
        });
  resizeObserver?.observe(root);

  /** `startWeek` option, else the first day of the week of the adapter's locale. */
  function startWeek() {
    return options.startWeek ?? options.adapter.weekStartsOn;
  }

  function normalize(targetView: CalendarView, date?: CalendarDate) {
    return normalizeViewValue(options.adapter, targetView, date, startWeek());
  }

  function itemOf(key: EventKey) {
    return eventMap.get(key)?.value;
  }

  function changeEvent(key: EventKey, date: CalendarDate, info: EventChangeInfo) {
    const item = eventMap.get(key);
    if (item) options.onEventChange?.(item.value, ...getEventTimeFrameFromInfo(options.adapter, date, info));
  }

  function setView(nextView: CalendarView) {
    if (destroyed || nextView === view) return;
    viewValue = getViewChangeTarget(options.adapter, view, nextView, viewValue, startWeek());
    view = nextView;
    options.onChangeView?.(view);
    options.onChangeViewValue?.(viewValue, view);
    render();
  }

  function setViewValue(date: CalendarDate) {
    if (destroyed) return;
    viewValue = normalize(view, date);
    options.onChangeViewValue?.(viewValue, view);
    render();
  }

  function navigate(from: CalendarDate, direction: -1 | 0 | 1) {
    setViewValue(getNavigationTarget(options.adapter, view, from, direction, startWeek()));
  }

  function render() {
    if (destroyed) return;
    for (const cleanup of cleanups.splice(0)) cleanup();

    const dateUtils = options.adapter;
    const hourMin = options.timeFrame?.hourMin ?? 0;
    const hourMax = options.timeFrame?.hourMax ?? 24;
    const hideMinMaxTime = options.hideMinMaxTime ?? false;
    const bounds = { hourMin, hourMax, hideMinMaxTime };

    eventMap = buildEventMap(options.items, options, dateUtils, bounds);

    const ctx: ViewContext = {
      dateUtils,
      view,
      viewValue,
      startWeek: startWeek(),
      messages: resolveMessages(dateUtils.locale, options.messages),
      timeStep: options.timeStep ?? 15,
      size,
      rowHeight: options.rowHeight ?? ROW_HEIGHTS[size],
      bounds,
      preventOutBoundsChanges: Boolean(options.timeFrame),
      scrollable: options.scrollable ?? false,
      disabled: options.disabled ?? false,
      eventMap: eventMap,
      isDayDisabled: (date) => options.getIsDayDisabled?.(date) ?? false,
      renderEventContent: (event: EventData<unknown, CalendarDate>) => {
        const content = options.renderEvent
          ? options.renderEvent(event.value as TValue, view)
          : String(event.key);
        return typeof content === "string" ? document.createTextNode(content) : content;
      },
      eventClass: (base, event) => {
        const extra = options.eventClassName?.(event.value as TValue)?.trim();
        return extra ? `${base} ${extra}` : base;
      },
      previewText: (date, top, height) => {
        const [from, to] = getTimelineRange(dateUtils, date, top, height, bounds);
        return options.pointerPreviewFormat
          ? options.pointerPreviewFormat(from, to)
          : formatTimelineRange(dateUtils, from, to);
      },
      changeEvent,
      createEvent: (date, info) =>
        options.onEventCreate?.(...getEventTimeFrameFromInfo(dateUtils, date, info)),
      editEvent: (key) => {
        const item = itemOf(key);
        if (item !== undefined) options.onEventEdit?.(item);
      },
      deleteEvent: (key) => {
        const item = itemOf(key);
        if (item !== undefined) options.onEventDelete?.(item);
      },
      setView,
      setViewValue,
      next: () => navigate(viewValue, 1),
      prev: () => navigate(viewValue, -1),
      today: () => navigate(dateUtils.getToday(), 0),
      refresh: () => queueMicrotask(render),
      onCleanup: (fn) => void cleanups.push(fn),
    };

    // Keep the timeline scroll position across re-renders.
    const scrollTop = root.querySelector("[data-ww-scroll]")?.scrollTop ?? 0;
    const active = document.activeElement;
    const focusedKey =
      active && root.contains(active) ? active.closest<HTMLElement>("[data-key]")?.dataset.key : undefined;

    root.classList.toggle("ww-calendar--disabled", ctx.disabled);
    root.replaceChildren(
      h("div", { class: "ww-calendar__head" }, renderToolbar(ctx)),
      h(
        "div",
        { class: "ww-calendar__body" },
        view === "month" ? renderMonthView(ctx) : renderDayWeekView(ctx)
      )
    );

    const scroller = root.querySelector("[data-ww-scroll]");
    if (scroller) scroller.scrollTop = scrollTop;
    if (focusedKey !== undefined) {
      [...root.querySelectorAll<HTMLElement>("[data-key]")].find((el) => el.dataset.key === focusedKey)?.focus();
    }
  }

  render();

  const instance: CalendarInstance<TValue, CalendarDate> = {
    element: root,
    get view() {
      return view;
    },
    get viewValue() {
      return viewValue;
    },
    update(partial) {
      if (destroyed) return;
      const previousStartWeek = startWeek();
      const previousAdapter = options.adapter;
      options = { ...options, ...partial };
      // another adapter (e.g. another time zone): keep the day the user saw
      if (options.adapter !== previousAdapter) viewValue = transferDay(previousAdapter, options.adapter, viewValue);
      const nextView = partial.view ?? view;
      if (partial.viewValue !== undefined) {
        viewValue = normalize(nextView, partial.viewValue);
      } else if (nextView !== view || startWeek() !== previousStartWeek) {
        // anchor on today / mid-week: under a new first day of the week (e.g. another
        // locale) the old first visible day may belong to the previous week
        viewValue = getViewChangeTarget(options.adapter, view, nextView, viewValue, startWeek());
      }
      if (partial.view !== undefined) view = partial.view;
      render();
    },
    setView,
    setViewValue,
    next: () => navigate(viewValue, 1),
    prev: () => navigate(viewValue, -1),
    today: () => navigate(options.adapter.getToday(), 0),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      resizeObserver?.disconnect();
      for (const cleanup of cleanups.splice(0)) cleanup();
      root.remove();
    },
  };
  return instance as unknown as CalendarInstance<TValue, TDate>;
}
