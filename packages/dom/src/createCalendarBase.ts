import {
  AgendaScroller,
  buildEventMap,
  createEventDragType,
  EVENT_CARD_CLASS,
  EventNavigator,
  followChange,
  formatEventRange,
  formatEventResources,
  getEventColumnResources,
  getEventKeyChange,
  getResourceAttribute,
  getResourceOrder,
  getTimelineColumns,
  getShownDays,
  getVisibleDays,
  getViewRange,
  isEventInRange,
  isFocusElsewhere,
  getViewList,
  getViewTimeOptions,
  formatTimelineRange,
  resolveMessages,
  getNavigationDay,
  getTimelineRange,
  measureCalendarSize,
  watchCalendarSize,
  watchTabsFit,
  getViewChangeTarget,
  normalizeViewValue,
  resolveEventChange,
  resolveView,
  shallowEqual,
  TOUCH_HOLD_DELAY,
  transferDay,
  type CalendarDate,
  type CalendarSize,
  type IsOwnPart,
  type LayoutWatcher,
  type CalendarView,
  type ColumnResource,
  type EventChangeInfo,
  type EventData,
  type EventKey,
  type EventMap,
  type PendingChange,
  type PinnedLanes,
} from "@weekwise/core";

import { createDragAndDropApi } from "@weekwise/dnd";

import { h } from "./dom";
import type { CalendarBaseInstance, CalendarBaseOptions, EventContent, MonthDayContent } from "./types";
import { showEventFocus, type ViewContext } from "./views/context";
import { createDatePickerPanel } from "./views/datePickerPanel";
import { getEventLimits } from "./views/placement";
// the toolbar only: the views come from `views`, so that a bundle has only those given
import { renderDateHeading, renderDateNavigator, renderToolbar } from "./views/toolbar";

/** The views given, by name in the order of the tabs. */
const namesOf = (views: Partial<Record<CalendarView, unknown>>) => getViewList((name) => views[name] !== undefined);

/** The card of an event: the page's element, or the calendar's own card around text. */
function toCard(content: EventContent): Node {
  // a text node or a fragment has no box to be the card, nor has nothing, which plain JavaScript may give
  if (content && typeof content !== "string" && content.nodeType === Node.ELEMENT_NODE) return content;
  return h("div", { class: EVENT_CARD_CLASS }, content);
}

/**
 * Renders a calendar with the views you import into `container`: only the views given are
 * offered, and only their code is in your bundle. `createCalendar` is this calendar with
 * every view.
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
  // the event last changed: not collapsed into "+N more", away from where the user has put it
  let heldKey: EventKey | undefined;
  // the lanes it had when its edge was grabbed, in the view it was in
  let pinned: { view: CalendarView; lanes: PinnedLanes } | null = null;
  // the change of an event by a key, until `items` have it
  let pending: PendingChange<CalendarDate> | null = null;
  // the resource its focus goes to: an event of several has a card in the column of each
  let pendingResource: ColumnResource;
  let destroyed = false;

  const root = h("div", { class: "ww-calendar" });
  // made once: a re-render replaces what is inside them, and the page's column beside them keeps its focus
  const head = h("div", { class: "ww-calendar__head" });
  const body = h("div", { class: "ww-calendar__body" });
  // stays in the page across re-renders: a live region made anew is not read
  const announcer = h("div", { class: "ww-calendar__announcer", "aria-live": "polite" });
  body.append(announcer);
  root.append(head, body);
  const agendaScroller = new AgendaScroller();
  const eventNavigator = new EventNavigator(body, (key) => eventMap.has(key) || eventMap.has(Number(key)));
  container.append(root);
  // events are dragged by the pointer, as in the React calendar: a touch after a long press. A
  // store of the page shares the drags with it.
  const dnd = options.dragAndDrop ?? createDragAndDropApi({ input: "pointer", touchDelay: TOUCH_HOLD_DELAY });
  // the type of this calendar's own events: another calendar on the store takes them from elsewhere
  const eventDragType = createEventDragType();
  // one of its events is moved, wherever in the calendar: the others are dimmed
  const unmarkMoving = dnd.subscribe(({ draggable }) => {
    const [items] = draggable.dragTargets.values();
    const isOwn = items?.some((item) => item[eventDragType] !== undefined) ?? false;
    root.classList.toggle("ww-calendar--moving", draggable.isDragging && isOwn);
  });

  // Layout for the container's width: compact in a widget, narrow on a phone.
  let size: CalendarSize = "regular";
  const applySize = (next: CalendarSize) => {
    size = next;
    root.classList.toggle("ww-calendar--compact", next !== "regular");
    root.classList.toggle("ww-calendar--narrow", next === "narrow");
  };
  // the calendar's own width: less the page's columns in its element (see `getCalendarWidth`),
  // which may come and go, and change their width with their content (another language, say)
  const isOwnPart: IsOwnPart = (child) => child === head || child === body;
  applySize(measureCalendarSize(root, isOwnPart));
  const sizeWatcher = watchCalendarSize(root, isOwnPart, (next) => {
    if (next === size) return;
    applySize(next);
    // rows of another height
    render();
  });
  sizeWatcher.update();
  // The view tabs give way to the view list where they do not fit in the toolbar's line, whatever
  // the layout size: how wide they and the heading are depends on the language and the period.
  // The toolbar is made anew on each render, and its watcher with it.
  let toolbarWatcher: LayoutWatcher | null = null;
  const watchToolbar = (toolbar: Element) => {
    toolbarWatcher?.disconnect();
    toolbarWatcher = watchTabsFit(
      toolbar,
      () => {
        const tabs = toolbar.querySelector(":scope > .ww-toolbar__views");
        return tabs && { tabs, select: toolbar.querySelector(":scope > .ww-toolbar__view-select") };
      },
      (fit) => toolbar.classList.toggle("ww-toolbar--views-collapsed", !fit)
    );
    toolbarWatcher.update();
  };

  // The page's date navigator (`renderDateNavigator` option): made once, kept across re-renders.
  // Its parts follow the calendar.
  let dateNavigator: { render: CalendarBaseOptions<TValue, TDate>["renderDateNavigator"]; nodes: Node[] } | null = null;
  let followers: ((ctx: ViewContext) => void)[] = [];

  /** Makes the page's date navigator of `render` in place of the one there, or takes it away. */
  function mountDateNavigator(render: CalendarBaseOptions<TValue, TDate>["renderDateNavigator"]) {
    if (dateNavigator?.render === render) return;
    followers = [];
    if (!render) {
      dateNavigator = null;
      return;
    }
    const result = render({
      dateNavigator: ({ picker = true } = {}) => {
        const element = h("div", { class: "ww-navigator" });
        // made anew with the calendar's toolbar, as the default one
        followers.push((ctx) =>
          element.replaceChildren(...(picker ? renderDateNavigator(ctx) : renderDateHeading(ctx)).childNodes)
        );
        return element;
      },
      datePicker: (pickerOptions) => {
        const panel = createDatePickerPanel(pickerOptions);
        followers.push((ctx) => panel.update(ctx));
        return panel.element;
      },
    });
    const nodes =
      result === null || result === undefined || result === ""
        ? []
        : typeof result === "string"
          ? [document.createTextNode(result)]
          : // a fragment's nodes, to put in the toolbar
            result instanceof DocumentFragment
            ? [...result.childNodes]
            : [result];
    dateNavigator = { render, nodes };
  }

  /** `startWeek` option, else the first day of the week of the adapter's locale. */
  function startWeek() {
    return options.startWeek ?? options.adapter.weekStartsOn;
  }

  /** The days shown: `hiddenDays`, the `days` of the week view and the `period` of the agenda. */
  function shownDays() {
    return getShownDays(options.hiddenDays, options.views.week?.options.days, options.views.agenda?.options.period);
  }

  function normalize(targetView: CalendarView, date?: CalendarDate) {
    return normalizeViewValue(options.adapter, targetView, date, startWeek(), shownDays());
  }

  function changeEvent(key: EventKey, date: CalendarDate, info: EventChangeInfo) {
    const item = eventMap.get(key);
    if (!item) return;
    heldKey = key;
    const { start, end, allDay } = resolveEventChange(options.adapter, date, info, item.allDay);
    options.onEventChange?.(item.value, start, end, {
      allDay,
      ...(item.occurrence && { occurrence: item.occurrence }),
      ...withResources(info.resources ?? item.resources),
    });
  }

  /** What a change, a new event or a drop belongs to, in a calendar with resources. */
  function withResources(resources: EventChangeInfo["resources"] = []) {
    return options.resources && { resources: [...resources] };
  }

  function setView(nextView: CalendarView) {
    if (destroyed || nextView === view || !names.includes(nextView)) return;
    viewValue = getViewChangeTarget(options.adapter, view, nextView, viewValue, startWeek(), selectedDate, shownDays());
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
    setViewValue(getNavigationDay(options.adapter, view, viewValue, selectedDate, direction, shownDays()));
  }

  function render() {
    if (destroyed) return;
    // a drag does not outlive the view it started in
    dnd.getState().cancelDrag();
    for (const cleanup of cleanups.splice(0)) cleanup();

    const dateUtils = options.adapter;
    const hourMin = options.timeFrame?.hourMin ?? 0;
    const hourMax = options.timeFrame?.hourMax ?? 24;
    const views = options.views;
    const { timeStep, hourHeight, hideMinMaxTime } = getViewTimeOptions(
      view,
      { day: views.day?.options, week: views.week?.options, month: views.month?.options },
      size
    );
    const bounds = { hourMin, hourMax, hideMinMaxTime };

    const shown = shownDays();
    // the occurrences of recurring events in the dates shown
    const buildEvents = (range = getViewRange(dateUtils, view, viewValue, startWeek(), shown)) =>
      buildEventMap(options.items, options, dateUtils, bounds, range);
    eventMap = buildEvents();
    // an event moved by the keyboard: once `items` have the change, the calendar shows its new dates
    const before = pending?.event;
    const followed =
      pending && !isFocusElsewhere(root, pending.event.key)
        ? followChange(dateUtils, pending, { view, viewValue, eventMap }, buildEvents)
        : null;
    if (followed !== "pending") pending = null;
    const moved = followed === "pending" ? null : followed;
    let isPeriodChanged = false;
    const isResourceMoved = moved && !shallowEqual(moved.resources, before?.resources);
    if (moved) {
      if (!isEventInRange(dateUtils, moved, getViewRange(dateUtils, view, viewValue, startWeek(), shown))) {
        selectedDate = moved.date;
        viewValue = normalize(view, moved.date);
        isPeriodChanged = true;
        eventMap = buildEvents();
      }
    }
    const { resources = [] } = options;
    const resourceOrder = getResourceOrder(
      view,
      { day: views.day?.options, week: views.week?.options },
      options.resources
    );
    const days = getVisibleDays(dateUtils, view, viewValue, startWeek(), shown);
    const columns =
      view === "day" || view === "week"
        ? getTimelineColumns(dateUtils, days, resourceOrder, resources, eventMap, shown)
        : [];
    const active = document.activeElement;
    const focusedKey =
      active && root.contains(active) ? active.closest<HTMLElement>("[data-key]")?.dataset.key : undefined;
    const isRingShown = active?.hasAttribute("data-focused") ?? false;

    const formatTime = (from: CalendarDate, to: CalendarDate) =>
      options.pointerPreviewFormat ? options.pointerPreviewFormat(from, to) : formatTimelineRange(dateUtils, from, to);
    const { renderDay, onDayClick } = views.month?.options ?? {};
    const yearOptions = views.year?.options ?? {};
    /** The user's content of a day as a node, or null for none. */
    const dayContent = (content: MonthDayContent) => {
      if (content === null || content === undefined || content === "") return null;
      return typeof content === "string" ? document.createTextNode(content) : content;
    };

    const mounts: (() => void)[] = [];
    const ctx: ViewContext = {
      dateUtils,
      view,
      views: names,
      viewValue,
      selectedDate,
      startWeek: startWeek(),
      shownDays: shown,
      messages: resolveMessages(dateUtils.locale, options.messages),
      timeStep,
      size,
      hourHeight,
      bounds,
      preventOutBoundsChanges: Boolean(options.timeFrame),
      allowAcrossMidnight: options.allowAcrossMidnight ?? true,
      scrollable: options.scrollable ?? false,
      disabled: options.disabled ?? false,
      eventMap: eventMap,
      resources,
      resourceOrder,
      columns,
      grabbedResource: undefined,
      isDayDisabled: (date) => options.getIsDayDisabled?.(date) ?? false,
      renderEventContent: (event: EventData<unknown, CalendarDate>, part) => {
        const content = options.renderEvent
          ? options.renderEvent(
              event.value as TValue,
              view,
              event.occurrence ? { ...part, occurrence: event.occurrence } : part
            )
          : String(event.key);
        return toCard(content);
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
      previewText: (date, top, height) => {
        const [from, to] = getTimelineRange(dateUtils, date, top, height, bounds);
        return formatTime(from, to);
      },
      changeEvent: (key, date, info) => {
        // by the pointer: a change by a key before it is over
        pending = null;
        changeEvent(key, date, info);
      },
      createEvent: (date, info) => {
        const { start, end, allDay } = resolveEventChange(dateUtils, date, info);
        options.onEventCreate?.(start, end, { allDay, ...withResources(info.resources) });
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
      changeEventByKey: (key, e, resource) => {
        const event = eventMap.get(key);
        const { view, timeStep } = ctx;
        const change =
          event &&
          getEventKeyChange(dateUtils, event, e, { ...getEventLimits(ctx), view, timeStep, columns, resource, shown });
        if (change === undefined) return false;
        // also where the event cannot go: Alt and the left arrow is the browser's "Back"
        e.preventDefault();
        // browsers take Alt with an arrow for no use of the keyboard, and show no ring
        showEventFocus(body, String(key));
        if (event && change) {
          const target = resolveEventChange(dateUtils, change.date, change.info, event.allDay);
          pending = { event, target, view, viewValue };
          const { resources: moved } = change.info;
          const before = getEventColumnResources(event.resources, columns);
          pendingResource = moved
            ? getEventColumnResources(moved, columns).find((id) => !before.includes(id))
            : resource;
          changeEvent(key, change.date, change.info);
        }
        return true;
      },
      heldEventKey: heldKey,
      pinnedLanes: pinned?.view === view ? pinned.lanes : null,
      pinLanes: (lanes) => {
        pinned = { view, lanes };
        ctx.pinnedLanes = lanes;
      },
      setView,
      setViewValue,
      openView,
      next: () => navigate(1),
      prev: () => navigate(-1),
      today: () => navigate(0),
      refresh: () => queueMicrotask(render),
      onMount: (fn) => void mounts.push(fn),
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
        return toCard(content);
      },
      dropExternal: (date, info, items) => {
        const { start, end, allDay } = resolveEventChange(dateUtils, date, info);
        options.onExternalDrop?.({ start, end, allDay, ...withResources(info.resources), items });
      },
    };

    // Keep the scroll position across re-renders: the timeline's for the timeline, the month's for the month.
    const scrolled = root.querySelector<HTMLElement>("[data-ww-scroll]");
    const { scrollTop = 0, scrollLeft = 0 } = scrolled ?? {};

    root.classList.toggle("ww-calendar--disabled", ctx.disabled);
    const toolbar = putToolbar(ctx);
    watchToolbar(toolbar);
    [...body.children].filter((child) => child !== announcer).forEach((child) => child.remove());
    body.prepend(renderView(ctx));
    for (const mount of mounts) mount();
    eventNavigator.update();
    for (const follow of followers) follow(ctx);

    const scroller = root.querySelector<HTMLElement>("[data-ww-scroll]");
    if (scroller && scroller.dataset.wwScroll === scrolled?.dataset.wwScroll) {
      scroller.scrollTop = scrollTop;
      scroller.scrollLeft = scrollLeft;
    }
    // "Today" gives another day selected, the same as it may be: the agenda goes back to it
    if (scroller && view === "agenda") agendaScroller.update(scroller, [dateUtils.toMillis(viewValue), selectedDate]);
    else agendaScroller.reset();
    if (focusedKey !== undefined) {
      const parts = [...root.querySelectorAll<HTMLElement>("[data-key]")].filter((el) => el.dataset.key === focusedKey);
      // the part the focus was on, which the navigator keeps
      // moved to another resource: its card there
      const own = moved ? parts.filter((el) => el.dataset.resource === getResourceAttribute(pendingResource)) : parts;
      const card = own.find((el) => el.tabIndex === 0) ?? own[0] ?? parts[0];
      card?.focus({ preventScroll: moved !== null });
      if (card && (moved || isRingShown)) showEventFocus(body, focusedKey);
      // jsdom has none
      if (moved) card?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
    if (moved) {
      const names =
        isResourceMoved && formatEventResources(moved.resources, columns, resources, ctx.messages.noResource);
      announcer.textContent = [names, formatEventRange(dateUtils, moved, formatTime)].filter(Boolean).join(", ");
    }
    // last: the page may update the calendar from it
    if (isPeriodChanged) options.onChangeViewValue?.(viewValue, view);
  }

  /**
   * Draws the toolbar in `head`. The page's date navigator stays where it is while the rest is made
   * anew around it: taken out of the page, it would lose its focus and close its open dialogs.
   */
  function putToolbar(ctx: ViewContext): HTMLElement {
    const nodes = dateNavigator?.nodes ?? [];
    const current = head.querySelector<HTMLElement>(":scope > .ww-toolbar");
    if (current && nodes.length > 0 && nodes.every((node) => node.parentNode === current)) {
      const rest = [...current.childNodes].filter((child) => !nodes.includes(child));
      for (const child of rest) child.remove();
      current.append(...renderToolbar(ctx, []).childNodes);
      return current;
    }
    const toolbar = renderToolbar(ctx, dateNavigator?.nodes);
    head.replaceChildren(toolbar);
    return toolbar;
  }

  mountDateNavigator(options.renderDateNavigator);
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
      const previousDays = shownDays();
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
      } else if (nextView !== view || startWeek() !== previousStartWeek || shownDays() !== previousDays) {
        // anchor on the selected day, else today / mid-week: under a new first day of the
        // week (e.g. another locale) the old first visible day may belong to the previous week
        viewValue = getViewChangeTarget(
          options.adapter,
          view,
          nextView,
          viewValue,
          startWeek(),
          selectedDate,
          shownDays(),
          previousDays
        );
      }
      view = nextView;
      if ("renderDateNavigator" in partial) mountDateNavigator(options.renderDateNavigator);
      render();
    },
    setView,
    setViewValue,
    next: () => navigate(1),
    prev: () => navigate(-1),
    today: () => navigate(0),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      dnd.getState().cancelDrag();
      unmarkMoving();
      sizeWatcher.disconnect();
      toolbarWatcher?.disconnect();
      eventNavigator.disconnect();
      for (const cleanup of cleanups.splice(0)) cleanup();
      root.remove();
    },
  };
  return instance as unknown as CalendarBaseInstance<TValue, TDate>;
}
