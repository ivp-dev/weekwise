import {
  buildEventMap,
  createEventDragType,
  getViewRange,
  getViewList,
  getViewTimeStep,
  formatTimelineRange,
  resolveMessages,
  getNavigationDay,
  getTimelineRange,
  getCalendarSize,
  getViewChangeTarget,
  normalizeViewValue,
  resolveEventChange,
  resolveView,
  ROW_HEIGHTS,
  TOUCH_HOLD_DELAY,
  transferDay,
  type CalendarDate,
  type CalendarSize,
  type CalendarView,
  type EventChangeInfo,
  type EventData,
  type EventKey,
  type EventMap,
} from "@weekwise/core";

import { createDragAndDropApi } from "@weekwise/dnd";

import { h } from "./dom";
import type { CalendarBaseInstance, CalendarBaseOptions, MonthDayContent, SidebarDefinition } from "./types";
import type { SidebarState, ViewContext } from "./views/context";
import type { SidebarController } from "./views/sidebarPanel";
// the toolbar only: the views come from `views`, so that a bundle has only those given
import { renderToolbar } from "./views/toolbar";

let nextSidebarId = 0;

/** The views given, by name in the order of the tabs. */
const namesOf = (views: Partial<Record<CalendarView, unknown>>) => getViewList((name) => views[name] !== undefined);

/**
 * Renders a calendar with the views you import into `container`: only the views given are
 * offered, and only their code is in your bundle. `createCalendar` is this calendar with all
 * three.
 *
 * ```ts
 * const calendar = createCalendarBase(document.getElementById("calendar")!, {
 *   adapter: new DateFnsAdapter(),
 *   items: events,
 *   views: { week: weekView(), month: monthView() },
 *   renderEvent: (e) => e.title,
 * });
 * ```
 */
export function createCalendarBase<TValue, TDate = Date>(
  container: HTMLElement,
  initialOptions: CalendarBaseOptions<TValue, TDate>
): CalendarBaseInstance<TValue, TDate> {
  // Inside, dates are opaque: only the adapter reads or changes them.
  let options = initialOptions as unknown as CalendarBaseOptions<TValue, CalendarDate>;
  // the views offered: computed again when `update()` gets new `views`
  let names = namesOf(options.views);
  let view: CalendarView = resolveView(names, options.view);
  let viewValue = normalize(view, options.viewValue);
  // The day the user last picked or moved to, as the view value would be without aligning it
  // to the view: switching views keeps it, as the next view opens on it.
  let selectedDate = options.viewValue ?? options.adapter.getToday();
  let eventMap: EventMap<TValue, CalendarDate> = new Map();
  let cleanups: (() => void)[] = [];
  // the row of all-day events shows all its lanes: kept across views and re-renders
  let allDayExpanded = false;
  let destroyed = false;

  const root = h("div", { class: "ww-calendar" });
  // made once: a re-render replaces what is inside them, and the sidebar beside them keeps its focus
  const head = h("div", { class: "ww-calendar__head" });
  const body = h("div", { class: "ww-calendar__body" });
  root.append(head, body);
  container.append(root);
  // events are dragged by the pointer, as in the React calendar: a touch after a long press. A
  // store of the page shares the drags with it.
  const dnd = options.dragAndDrop ?? createDragAndDropApi({ input: "pointer", touchDelay: TOUCH_HOLD_DELAY });
  // the type of this calendar's own events: another calendar on the store takes them from elsewhere
  const eventDragType = createEventDragType();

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

  // The sidebar (`sidebar` option): made by its definition, kept across re-renders.
  let sidebarDefinition: SidebarDefinition | undefined;
  let sidebarView: SidebarController | null = null;
  let sidebarOpen = false;
  const sidebarState: SidebarState = {
    get mode() {
      return sidebarDefinition?.options.mode ?? "static";
    },
    get open() {
      return sidebarOpen;
    },
    id: `ww-sidebar-${(nextSidebarId += 1)}`,
    setOpen: (open) => setSidebarOpen(open),
  };

  /** Makes the sidebar of `definition` in place of the one there, or takes it away. */
  function mountSidebar(definition: SidebarDefinition | undefined) {
    const previous = sidebarDefinition?.options;
    const next = definition?.options;
    sidebarDefinition = definition;
    // the same sidebar with other options: it stays, so its content and focus do
    if (
      sidebarView &&
      next &&
      previous &&
      next.mode === previous.mode &&
      next.datePicker === previous.datePicker &&
      next.renderHeader === previous.renderHeader &&
      next.renderContent === previous.renderContent
    ) {
      if (next.open !== undefined) applySidebarOpen(next.open);
      return;
    }
    sidebarView?.destroy();
    sidebarView = null;
    sidebarOpen = false;
    root.classList.remove("ww-calendar--sidebar");
    if (!definition) return;
    const view = definition.mount(definition.options, { id: sidebarState.id, setOpen: setSidebarOpen });
    sidebarView = view;
    root.prepend(...[view.element, view.backdrop].filter((element) => element !== null));
    root.classList.toggle("ww-calendar--sidebar", sidebarState.mode === "static");
    sidebarOpen = sidebarState.mode === "offcanvas" && (definition.options.open ?? false);
    view.setOpen(sidebarOpen);
  }

  /** Shows or hides a sidebar that slides in, without calling `onOpenChange`. */
  function applySidebarOpen(open: boolean) {
    if (!sidebarView || sidebarState.mode !== "offcanvas" || open === sidebarOpen) return false;
    const hadFocus = sidebarView.element.contains(document.activeElement);
    sidebarOpen = open;
    sidebarView.setOpen(open);
    const toggle = head.querySelector<HTMLElement>(".ww-toolbar__sidebar");
    toggle?.setAttribute("aria-expanded", String(open));
    // closed from inside: the focus goes back to the button that opened it
    if (!open && hadFocus) toggle?.focus({ preventScroll: true });
    return true;
  }

  function setSidebarOpen(open: boolean) {
    if (destroyed) return;
    if (applySidebarOpen(open)) sidebarDefinition?.options.onOpenChange?.(open);
  }

  /** `startWeek` option, else the first day of the week of the adapter's locale. */
  function startWeek() {
    return options.startWeek ?? options.adapter.weekStartsOn;
  }

  function normalize(targetView: CalendarView, date?: CalendarDate) {
    return normalizeViewValue(options.adapter, targetView, date, startWeek());
  }

  function changeEvent(key: EventKey, date: CalendarDate, info: EventChangeInfo) {
    const item = eventMap.get(key);
    if (!item) return;
    const { start, end, allDay } = resolveEventChange(options.adapter, date, info, item.allDay);
    options.onEventChange?.(
      item.value,
      start,
      end,
      item.occurrence ? { allDay, occurrence: item.occurrence } : { allDay }
    );
  }

  function setView(nextView: CalendarView) {
    if (destroyed || nextView === view || !names.includes(nextView)) return;
    viewValue = getViewChangeTarget(options.adapter, view, nextView, viewValue, startWeek(), selectedDate);
    view = nextView;
    options.onChangeView?.(view);
    options.onChangeViewValue?.(viewValue, view);
    render();
  }

  function setViewValue(date: CalendarDate) {
    if (destroyed) return;
    // e.g. a day picked in the date picker: it stays selected in the other views
    selectedDate = date;
    viewValue = normalize(view, date);
    options.onChangeViewValue?.(viewValue, view);
    render();
  }

  function openView(nextView: CalendarView, date: CalendarDate) {
    if (destroyed || !names.includes(nextView)) return;
    const viewChanged = nextView !== view;
    view = nextView;
    selectedDate = date;
    viewValue = normalize(view, date);
    if (viewChanged) options.onChangeView?.(view);
    options.onChangeViewValue?.(viewValue, view);
    render();
  }

  /** Moves by one view step, or to today (`direction` 0): the selected day moves with it. */
  function navigate(direction: -1 | 0 | 1) {
    setViewValue(getNavigationDay(options.adapter, view, viewValue, selectedDate, direction));
  }

  function render() {
    if (destroyed) return;
    // a drag does not outlive the view it started in
    dnd.getState().cancelDrag();
    for (const cleanup of cleanups.splice(0)) cleanup();

    const dateUtils = options.adapter;
    const hourMin = options.timeFrame?.hourMin ?? 0;
    const hourMax = options.timeFrame?.hourMax ?? 24;
    const hideMinMaxTime = options.hideMinMaxTime ?? false;
    const bounds = { hourMin, hourMax, hideMinMaxTime };

    // the occurrences of recurring events in the dates shown
    eventMap = buildEventMap(
      options.items,
      options,
      dateUtils,
      bounds,
      getViewRange(dateUtils, view, viewValue, startWeek())
    );
    const views = options.views;
    const { renderDay, onDayClick } = views.month?.options ?? {};
    const yearOptions = views.year?.options ?? {};
    /** The user's content of a day as a node, or null for none. */
    const dayContent = (content: MonthDayContent) => {
      if (content === null || content === undefined || content === "") return null;
      return typeof content === "string" ? document.createTextNode(content) : content;
    };

    const ctx: ViewContext = {
      dateUtils,
      view,
      views: names,
      viewValue,
      selectedDate,
      startWeek: startWeek(),
      messages: resolveMessages(dateUtils.locale, options.messages),
      sidebar: sidebarView ? sidebarState : undefined,
      timeStep: getViewTimeStep({ day: views.day?.options, week: views.week?.options }, view, options.timeStep ?? 15),
      size,
      rowHeight: options.rowHeight ?? ROW_HEIGHTS[size],
      bounds,
      preventOutBoundsChanges: Boolean(options.timeFrame),
      scrollable: options.scrollable ?? false,
      disabled: options.disabled ?? false,
      eventMap: eventMap,
      isDayDisabled: (date) => options.getIsDayDisabled?.(date) ?? false,
      renderEventContent: (event: EventData<unknown, CalendarDate>, part) => {
        const content = options.renderEvent
          ? options.renderEvent(
              event.value as TValue,
              view,
              event.occurrence ? { ...part, occurrence: event.occurrence } : part
            )
          : String(event.key);
        return typeof content === "string" ? document.createTextNode(content) : content;
      },
      allDayRow: options.eventAllDayResolver !== undefined,
      allDayExpanded,
      setAllDayExpanded: (expanded) => {
        allDayExpanded = expanded;
        render();
      },
      renderMonthDay: renderDay
        ? (date, events) =>
            dayContent(
              renderDay(
                date,
                events.map((event) => event.value as TValue)
              )
            )
        : undefined,
      dayClick: onDayClick,
      renderYearDay: yearOptions.renderDay
        ? (date, events) =>
            dayContent(
              yearOptions.renderDay?.(
                date,
                events.map((event) => event.value as TValue)
              )
            )
        : undefined,
      yearDayClick: yearOptions.onDayClick,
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
      createEvent: (date, info) => {
        const { start, end, allDay } = resolveEventChange(dateUtils, date, info);
        options.onEventCreate?.(start, end, { allDay });
      },
      editEvent: (key) => {
        const event = eventMap.get(key);
        // a second argument for an occurrence of a recurring event alone
        if (event?.occurrence) options.onEventEdit?.(event.value, event.occurrence);
        else if (event) options.onEventEdit?.(event.value);
      },
      deleteEvent: (key) => {
        const event = eventMap.get(key);
        if (event?.occurrence) options.onEventDelete?.(event.value, event.occurrence);
        else if (event) options.onEventDelete?.(event.value);
      },
      setView,
      setViewValue,
      openView,
      next: () => navigate(1),
      prev: () => navigate(-1),
      today: () => navigate(0),
      refresh: () => queueMicrotask(render),
      onCleanup: (fn) => void cleanups.push(fn),
      dnd,
      eventDragType,
      acceptsExternalDrop: (types) =>
        !ctx.disabled &&
        !types.has(eventDragType) &&
        options.onExternalDrop !== undefined &&
        (options.acceptExternalDrop?.(types) ?? false),
      externalDropDuration: options.externalDropDuration ?? 60,
      renderExternalDrop: (drag, part) => {
        const content = options.renderExternalDrop?.(drag, view, part);
        if (content === null || content === undefined || content === "") return null;
        return typeof content === "string" ? document.createTextNode(content) : content;
      },
      dropExternal: (date, info, items) => {
        const { start, end, allDay } = resolveEventChange(dateUtils, date, info);
        options.onExternalDrop?.({ start, end, allDay, items });
      },
    };

    // Keep the timeline scroll position across re-renders.
    const scrollTop = root.querySelector("[data-ww-scroll]")?.scrollTop ?? 0;
    const active = document.activeElement;
    const focusedKey =
      active && root.contains(active) ? active.closest<HTMLElement>("[data-key]")?.dataset.key : undefined;

    root.classList.toggle("ww-calendar--disabled", ctx.disabled);
    head.replaceChildren(renderToolbar(ctx));
    body.replaceChildren(renderView(ctx));
    sidebarView?.update(ctx);

    const scroller = root.querySelector("[data-ww-scroll]");
    if (scroller) scroller.scrollTop = scrollTop;
    if (focusedKey !== undefined) {
      [...root.querySelectorAll<HTMLElement>("[data-key]")].find((el) => el.dataset.key === focusedKey)?.focus();
    }
  }

  mountSidebar(options.sidebar);
  render();

  /** The active view, which is among `views`. */
  function renderView(ctx: ViewContext): HTMLElement {
    const definition = options.views[view];
    if (!definition) throw new Error(`createCalendarBase: no ${view} view in views`);
    return definition.render(ctx);
  }

  const instance: CalendarBaseInstance<TValue, CalendarDate> = {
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
      if (options.adapter !== previousAdapter) {
        viewValue = transferDay(previousAdapter, options.adapter, viewValue);
        selectedDate = transferDay(previousAdapter, options.adapter, selectedDate);
      }
      // a view no longer offered (or not offered at all) shows as week, or the first view
      if ("views" in partial) names = namesOf(options.views);
      const nextView = resolveView(names, partial.view ?? view);
      if (partial.viewValue !== undefined) {
        selectedDate = partial.viewValue;
        viewValue = normalize(nextView, partial.viewValue);
      } else if (nextView !== view || startWeek() !== previousStartWeek) {
        // anchor on the selected day, else today / mid-week: under a new first day of the
        // week (e.g. another locale) the old first visible day may belong to the previous week
        viewValue = getViewChangeTarget(options.adapter, view, nextView, viewValue, startWeek(), selectedDate);
      }
      view = nextView;
      if ("sidebar" in partial) mountSidebar(options.sidebar);
      render();
    },
    setView,
    setSidebarOpen,
    setViewValue,
    next: () => navigate(1),
    prev: () => navigate(-1),
    today: () => navigate(0),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      dnd.getState().cancelDrag();
      resizeObserver?.disconnect();
      for (const cleanup of cleanups.splice(0)) cleanup();
      sidebarView?.destroy();
      root.remove();
    },
  };
  return instance as unknown as CalendarBaseInstance<TValue, TDate>;
}
