import type { CalendarDate, CalendarResource, CalendarView, IsOwnPart } from "@weekwise/core";
import { forwardRef, useMemo, useRef, useState } from "react";
import type { ComponentType, ForwardedRef, ReactElement } from "react";

import { useCalendarDateUtils } from "./date-localization";
import {
  buildEventMap,
  createEventDragType,
  getEventDragData,
  getViewList,
  getShownDays,
  getViewRange,
  getViewTimeOptions,
  cx,
  readEventDragData,
  formatTimelineRange,
  getTimelineRange,
  resolveEventChange,
  TOUCH_HOLD_DELAY,
  WEEKWISE_EVENT_TYPE,
} from "@weekwise/core";
import {
  useCalendarSize,
  useCurrentRef,
  useEventCallback,
  useEventNavigation,
  useFocusedEvent,
  useTimelineColumns,
  useKeyboardEditing,
  useMergedRefs,
} from "./hooks";

import CalendarContext from "./contexts/CalendarContext";
import ThemeSourceContext from "./contexts/ThemeSourceContext";
import { createDragAndDropApi, type DragItem, type DropItem, type IDragTypes } from "@weekwise/dnd";
import { DragAndDropContext } from "@weekwise/dnd/react";
import useRefWithInit from "./hooks/useRefWithInit";
import useCalendarValue from "./hooks/useCalendarValue";
import useNavigation from "./hooks/useNavigation";
import { hasContent, toEventCard } from "./utils/content";
// the toolbar only: the views come from `views`, so that a bundle has only those given
import CalendarToolbar from "./components/calendar-toolbar";

import type {
  CalendarBaseProps,
  CalendarContextValue,
  EventChangeInfo,
  EventKey,
  EventMap,
  EventRenderer,
} from "./Calendar.types";

import type { ViewDefinition } from "./views/types";

import styles from "./Calendar.module.css";

/** The calendar's own children of its element: other ones of the page's are columns beside them. */
const isOwnPart: IsOwnPart = (child) =>
  child.classList.contains(styles.root__head) || child.classList.contains(styles.root__body);

const NO_RESOURCES: readonly CalendarResource[] = [];

/**
 * The calendar with the views you import: `views={{ week: weekView(), month: monthView() }}`.
 * Only the views given are offered, and only their code is in your bundle; `Calendar` is this
 * calendar with every view. Dates in its props and callbacks are of the adapter's type
 * (`TDate`); inside, they are opaque {@link CalendarDate}s that only the adapter reads or changes.
 */
function CalendarBaseWithRef<TValue, TDate = Date>(
  publicProps: CalendarBaseProps<TValue, TDate>,
  forwardedRef: ForwardedRef<HTMLDivElement>
) {
  const props = publicProps as CalendarBaseProps<TValue, CalendarDate>;
  const {
    disabled = false,
    renderEvent,
    views: viewsProp,
    renderDateNavigator,
    timeFrame,
    allowAcrossMidnight = true,
    startWeek: startWeekProp,
    hiddenDays,
    items,
    onEventCreate,
    onEventChange,
    onEventDelete,
    onEventEdit,
    acceptExternalDrop,
    onExternalDrop,
    externalDropDuration = 60,
    renderExternalDrop,
    dragAndDrop,
    eventTimeFrameResolver,
    eventKeyResolver,
    eventAllDayResolver,
    eventRecurrenceResolver,
    resources,
    eventResourceResolver,
    getIsDayDisabled,
    pointerPreviewFormat,
    scrollable = false,
    view: viewProp,
    defaultView: defaultViewProp,
    viewValue: viewValueProp,
    defaultViewValue: defaultViewValueProp,
    onChangeView: onChangeViewProp,
    onChangeViewValue: onChangeViewValueProp,
    ...restProps
  } = props;

  const { hourMax, hourMin } = { hourMin: 0, hourMax: 24, ...timeFrame };
  const resolversRef = useCurrentRef({
    eventTimeFrameResolver,
    eventKeyResolver,
    eventAllDayResolver,
    eventRecurrenceResolver,
    eventResourceResolver,
  });
  const dateUtils = useCalendarDateUtils();
  const startWeek = startWeekProp ?? dateUtils.weekStartsOn;
  // the same object for the same days, though `hiddenDays` is a new list each render
  const shownDays = getShownDays(hiddenDays, viewsProp.week?.options.days, viewsProp.agenda?.options.period);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const handleRootRef = useMergedRefs(rootRef, forwardedRef);
  // the same list for the same views, though `views` is a new object each render
  const views = getViewList((name) => viewsProp[name] !== undefined);

  const { viewValue, selectedDate, changeViewValue, view, changeView } = useCalendarValue({
    views,
    view: viewProp,
    defaultView: defaultViewProp,
    viewValue: viewValueProp,
    defaultViewValue: defaultViewValueProp,
    onChangeView: onChangeViewProp,
    onChangeViewValue: onChangeViewValueProp,
    dateUtils,
    startWeek,
    shownDays,
  });

  const size = useCalendarSize(rootRef, isOwnPart);
  const { timeStep, hourHeight, hideMinMaxTime } = getViewTimeOptions(
    view,
    { day: viewsProp.day?.options, week: viewsProp.week?.options, month: viewsProp.month?.options },
    size
  );

  // pointer input: the page's cursors show while dragging, and every browser auto-scrolls alike;
  // and a touch drags an event after a long press, so a swipe still scrolls the calendar. A store
  // of the page shares the drags with it.
  const dragAndDropApi = useRefWithInit(
    () => dragAndDrop ?? createDragAndDropApi({ input: "pointer", touchDelay: TOUCH_HOLD_DELAY })
  ).current;
  // the type of this calendar's own events: another calendar on the store takes them from elsewhere
  const eventDragType = useRefWithInit(createEventDragType).current;

  const eventMap = useMemo<EventMap<TValue, CalendarDate>>(
    () =>
      buildEventMap(
        items,
        // the latest resolvers: inline functions would rebuild the map on every render
        // oxlint-disable-next-line react/refs
        resolversRef.current,
        dateUtils,
        { hourMin, hideMinMaxTime },
        // the occurrences of recurring events in the dates shown
        getViewRange(dateUtils, view, viewValue, startWeek, shownDays)
      ),
    [dateUtils, hideMinMaxTime, hourMin, items, resolversRef, view, viewValue, startWeek, shownDays]
  );

  const { days, columns, resourceOrder } = useTimelineColumns({
    dateUtils,
    view,
    viewValue,
    startWeek,
    shownDays,
    eventMap,
    resources,
    views: { day: viewsProp.day?.options, week: viewsProp.week?.options },
  });

  const { goBackward, goForward, goToday } = useNavigation({
    changeViewValue,
    dateUtils,
    startWeek,
    shownDays,
    view,
    viewValue,
    selectedDate,
  });

  // the event last changed: not collapsed into "+N more", away from where the user has put it
  const [heldKey, setHeldKey] = useState<EventKey>();

  /** What a change, a new event or a drop belongs to, in a calendar with resources. */
  const withResources = (own: EventChangeInfo["resources"] = []) => resources && { resources: [...own] };

  const handleOnEventChange = useEventCallback((eventKey: EventKey, date: CalendarDate, info: EventChangeInfo) => {
    const item = eventMap.get(eventKey);
    if (item) {
      setHeldKey(eventKey);
      const { start, end, allDay } = resolveEventChange(dateUtils, date, info, item.allDay);
      onEventChange?.(item.value, start, end, {
        allDay,
        ...(item.occurrence && { occurrence: item.occurrence }),
        ...withResources(info.resources ?? item.resources),
      });
    }
  });

  const handleOnEventCreate = useEventCallback((date: CalendarDate, info: EventChangeInfo) => {
    const { start, end, allDay } = resolveEventChange(dateUtils, date, info);
    onEventCreate?.(start, end, { allDay, ...withResources(info.resources) });
  });

  const handleExternalDrop = useEventCallback((date: CalendarDate, info: EventChangeInfo, items: DropItem[]) => {
    const { start, end, allDay } = resolveEventChange(dateUtils, date, info);
    onExternalDrop?.({ start, end, allDay, ...withResources(info.resources), items });
  });

  const acceptsExternalDrop = useEventCallback(
    (types: IDragTypes) =>
      !disabled && !types.has(eventDragType) && onExternalDrop !== undefined && (acceptExternalDrop?.(types) ?? false)
  );

  const getDraggedFromElsewhere = useEventCallback(() => {
    const [items] = dragAndDropApi.getState().draggable.dragTargets.values();
    return readEventDragData(items);
  });

  const getDraggedPayload = useEventCallback(() => {
    const [items] = dragAndDropApi.getState().draggable.dragTargets.values();
    return items?.find((item) => item[eventDragType] !== undefined)?.[eventDragType] ?? null;
  });

  const eventDragItems = useEventCallback((key: EventKey, payload: string, grab?: number): DragItem[] => {
    const event = eventMap.get(key);
    return [
      { [eventDragType]: payload, ...(event && { [WEEKWISE_EVENT_TYPE]: getEventDragData(dateUtils, event, grab) }) },
    ];
  });

  const handleOnEventEdit = useEventCallback((eventKey: EventKey) => {
    const item = eventMap.get(eventKey);
    if (item) {
      // a second argument for an occurrence of a recurring event alone
      if (item.occurrence) onEventEdit?.(item.value, item.occurrence);
      else onEventEdit?.(item.value);
    }
  });

  const handleOnEventDelete = useEventCallback((eventKey: EventKey) => {
    const item = eventMap.get(eventKey);
    if (item) {
      if (item.occurrence) onEventDelete?.(item.value, item.occurrence);
      else onEventDelete?.(item.value);
    }
  });

  const formatTime = (from: CalendarDate, to: CalendarDate) =>
    pointerPreviewFormat ? pointerPreviewFormat(from, to) : formatTimelineRange(dateUtils, from, to);
  const pointerPreviewRendererRef = useCurrentRef((date: CalendarDate, start: number, duration: number) => {
    const [from, to] = getTimelineRange(dateUtils, date, start, duration, {
      hourMin,
      hideMinMaxTime,
    });
    return formatTime(from, to);
  });

  // without `renderEvent`, the event's key, as in @weekwise/dom
  const renderEventKey: EventRenderer<TValue, CalendarDate> = (item, _view, { occurrence }) =>
    occurrence
      ? `${occurrence.seriesKey}:${occurrence.index}`
      : String(eventKeyResolver ? eventKeyResolver(item) : (items ?? []).indexOf(item) + 1);
  const drawEvent: EventRenderer<TValue, CalendarDate> = (...args) =>
    toEventCard((renderEvent ?? renderEventKey)(...args));
  const eventRendererRef = useCurrentRef(drawEvent);
  const drawExternalDrop: typeof renderExternalDrop = (...args) => {
    const content = renderExternalDrop?.(...args);
    return hasContent(content) ? toEventCard(content) : null;
  };
  const externalDropRendererRef = useCurrentRef(drawExternalDrop);

  const rootProps = { ...restProps, ref: handleRootRef };

  // offered, as the view is among `views`; day and week share a component, so it stays mounted
  const activeView = viewsProp[view] as ViewDefinition<CalendarView, unknown> | undefined;
  if (!activeView) throw new Error(`CalendarBase: no ${view} view in views`);
  // its options are the ones it was made with
  const ActiveView = activeView.component as ComponentType<{ options: unknown }>;

  const allDayRow = eventAllDayResolver !== undefined;
  // a time frame keeps changes inside it, and out of the past
  const preventOutBoundsChanges = Boolean(timeFrame);

  const bodyRef = useRef<HTMLDivElement>(null);
  useEventNavigation(bodyRef, eventMap);
  const { focusedEventKey, showFocus, listeners: focusListeners } = useFocusedEvent();
  const { announcement, handleEventKey, handleEventChange } = useKeyboardEditing({
    rootRef,
    dateUtils,
    eventMap,
    buildEvents: (range) => buildEventMap(items, resolversRef.current, dateUtils, { hourMin, hideMinMaxTime }, range),
    limits: {
      bounds: { hourMin, hourMax, hideMinMaxTime },
      preventOutBoundsChanges,
      allowAcrossMidnight,
      canEditDay: (date) => !getIsDayDisabled?.(date),
    },
    timeStep,
    view,
    viewValue,
    startWeek,
    shownDays,
    columns,
    resources,
    onEventChange: handleOnEventChange,
    changeViewValue,
    showFocus,
    formatTime,
  });

  const contextValue = useMemo(
    () =>
      ({
        disabled,
        getIsDayDisabled,
        preventOutBoundsChanges,
        allowAcrossMidnight,
        changeView,
        changeViewValue,
        eventMap,
        allDayRow,
        resources: resources ?? NO_RESOURCES,
        resourceOrder,
        columns,
        goBackward,
        goForward,
        goToday,
        hideMinMaxTime,
        hourMax,
        hourMin,
        timeStep,
        scrollable,
        size,
        startWeek,
        shownDays,
        days,
        view,
        views,
        viewValue,
        selectedDate,
        onEventCreate: handleOnEventCreate,
        onEventChange: handleEventChange,
        onEventDelete: handleOnEventDelete,
        onEventEdit: handleOnEventEdit,
        onEventKey: handleEventKey,
        heldEventKey: heldKey,
        focusedEventKey,
        eventRenderer: eventRendererRef,
        hourHeight,
        pointerPreviewRenderer: pointerPreviewRendererRef,
        eventDragType,
        eventDragItems,
        acceptsExternalDrop,
        externalDropDuration,
        externalDropRenderer: externalDropRendererRef,
        getDraggedFromElsewhere,
        getDraggedPayload,
        onExternalDrop: handleExternalDrop,
      }) satisfies CalendarContextValue<TValue>,
    [
      disabled,
      preventOutBoundsChanges,
      allowAcrossMidnight,
      pointerPreviewRendererRef,
      getIsDayDisabled,
      changeView,
      changeViewValue,
      eventMap,
      allDayRow,
      resources,
      resourceOrder,
      columns,
      goBackward,
      goForward,
      goToday,
      hideMinMaxTime,
      hourMax,
      hourMin,
      scrollable,
      size,
      startWeek,
      shownDays,
      days,
      timeStep,
      view,
      viewValue,
      selectedDate,
      handleOnEventCreate,
      handleEventChange,
      handleOnEventDelete,
      handleOnEventEdit,
      handleEventKey,
      heldKey,
      focusedEventKey,
      eventRendererRef,
      hourHeight,
      views,
      eventDragType,
      eventDragItems,
      acceptsExternalDrop,
      externalDropDuration,
      externalDropRendererRef,
      getDraggedFromElsewhere,
      getDraggedPayload,
      handleExternalDrop,
    ]
  );

  return (
    <div
      {...rootProps}
      className={cx(rootProps.className, styles.root)}
      data-ww-size={size === "regular" ? undefined : size}
    >
      <CalendarContext.Provider value={contextValue as CalendarContextValue}>
        <DragAndDropContext.Provider value={dragAndDropApi}>
          <ThemeSourceContext.Provider value={rootRef}>
            <div className={styles.root__head}>
              <CalendarToolbar renderDateNavigator={renderDateNavigator} />
            </div>
            <div {...focusListeners} ref={bodyRef} className={styles.root__body}>
              <ActiveView options={activeView.options} />
              <div className={styles.root__announcer} aria-live="polite">
                {announcement}
              </div>
            </div>
          </ThemeSourceContext.Provider>
        </DragAndDropContext.Provider>
      </CalendarContext.Provider>
    </div>
  );
}

/**
 * Through `forwardRef`: React 18 does not pass `ref` to a function component as a prop. The cast
 * keeps the calendar generic, which `forwardRef` loses.
 */
const CalendarBase = forwardRef(CalendarBaseWithRef) as <TValue, TDate = Date>(
  props: CalendarBaseProps<TValue, TDate>
) => ReactElement;

export default CalendarBase;
