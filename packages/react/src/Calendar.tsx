import type { CalendarDate } from "@weekwise/core";
import { useEffect, useMemo, useRef } from "react";

import { useCalendarDateUtils } from "./date-localization";
import {
  buildEventMap,
  cx,
  formatTimelineRange,
  getEventTimeFrameFromInfo,
  getTimelineRange,
  TOUCH_HOLD_DELAY,
} from "@weekwise/core";
import { useCalendarSize, useCurrentRef, useEventCallback, useMergedRefs } from "./hooks";

import CalendarContext from "./contexts/CalendarContext";
import ThemeSourceContext from "./contexts/ThemeSourceContext";
import { createDragAndDropApi } from "@weekwise/dnd";
import { DragAndDropContext } from "@weekwise/dnd/react";
import useRefWithInit from "./hooks/useRefWithInit";
import useCalendarValue from "./hooks/useCalendarValue";
import useNavigation from "./hooks/useNavigation";
import { CalendarToolbar, DayWeekView, MonthView } from "./components";

import type { CalendarContextValue, CalendarProps, EventChangeInfo, EventKey, EventMap } from "./Calendar.types";

import styles from "./Calendar.module.css";

/**
 * The calendar. Dates in its props and callbacks are of the adapter's type (`TDate`); inside,
 * they are opaque {@link CalendarDate}s that only the adapter reads or changes.
 */
export default function Calendar<TValue, TDate = Date>(publicProps: CalendarProps<TValue, TDate>) {
  const props = publicProps as unknown as CalendarProps<TValue, CalendarDate>;
  const {
    ref: forwardedRef,
    disabled = false,
    children: eventRenderer,
    hideMinMaxTime = false,
    timeFrame,
    startWeek: startWeekProp,
    timeStep = 15,
    items,
    onEventCreate,
    onEventChange,
    onEventDelete,
    onEventEdit,
    eventTimeFrameResolver,
    eventKeyResolver,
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
  });
  const dateUtils = useCalendarDateUtils();
  const startWeek = startWeekProp ?? dateUtils.weekStartsOn;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const handleRootRef = useMergedRefs(rootRef, forwardedRef);
  const { viewValue, changeViewValue, view, changeView } = useCalendarValue({
    view: viewProp,
    defaultView: defaultViewProp,
    viewValue: viewValueProp,
    defaultViewValue: defaultViewValueProp,
    onChangeView: onChangeViewProp,
    onChangeViewValue: onChangeViewValueProp,
    dateUtils,
    startWeek,
  });

  const size = useCalendarSize(rootRef);

  // pointer input: the page's cursors show while dragging, and every browser auto-scrolls alike;
  // and a touch drags an event after a long press, so a swipe still scrolls the calendar
  const dragAndDropApi = useRefWithInit(() =>
    createDragAndDropApi({ input: "pointer", touchDelay: TOUCH_HOLD_DELAY })
  ).current;

  const eventMap = useMemo<EventMap<TValue, CalendarDate>>(
    () => buildEventMap(items, resolversRef.current, dateUtils, { hourMin, hideMinMaxTime }),
    [dateUtils, hideMinMaxTime, hourMin, items, resolversRef]
  );

  const { goBackward, goForward, goToday } = useNavigation({
    changeViewValue,
    dateUtils,
    startWeek,
    view,
    viewValue,
  });

  const handleOnEventChange = useEventCallback((eventKey: EventKey, date: CalendarDate, info: EventChangeInfo) => {
    const item = eventMap.get(eventKey);
    if (item) {
      onEventChange?.(item.value, ...getEventTimeFrameFromInfo(dateUtils, date, info));
    }
  });

  const handleOnEventCreate = useEventCallback((date: CalendarDate, info: EventChangeInfo) => {
    onEventCreate?.(...getEventTimeFrameFromInfo(dateUtils, date, info));
  });

  const handleOnEventEdit = useEventCallback((eventKey: EventKey) => {
    const item = eventMap.get(eventKey);
    if (item) {
      onEventEdit?.(item.value);
    }
  });

  const handleOnEventDelete = useEventCallback((eventKey: EventKey) => {
    const item = eventMap.get(eventKey);
    if (item) {
      onEventDelete?.(item.value);
    }
  });

  const pointerPreviewRendererRef = useCurrentRef((date: CalendarDate, start: number, duration: number) => {
    const [from, to] = getTimelineRange(dateUtils, date, start, duration, {
      hourMin,
      hideMinMaxTime,
    });
    return pointerPreviewFormat ? pointerPreviewFormat(from, to) : formatTimelineRange(dateUtils, from, to);
  });

  const eventRendererRef = useCurrentRef(eventRenderer);

  useEffect(() => {
    if (rootRef.current) {
      return dragAndDropApi.getState().registerRootElement(rootRef.current);
    }
  }, [dragAndDropApi]);

  const rootProps = { ...restProps, ref: handleRootRef };

  const contextValue = useMemo(
    () =>
      ({
        disabled,
        getIsDayDisabled,
        preventOutBoundsChanges: Boolean(timeFrame),
        changeView,
        changeViewValue,
        eventMap,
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
        view,
        viewValue,
        onEventCreate: handleOnEventCreate,
        onEventChange: handleOnEventChange,
        onEventDelete: handleOnEventDelete,
        onEventEdit: handleOnEventEdit,
        eventRenderer: eventRendererRef,
        pointerPreviewRenderer: pointerPreviewRendererRef,
      }) satisfies CalendarContextValue<TValue>,
    [
      disabled,
      pointerPreviewRendererRef,
      getIsDayDisabled,
      changeView,
      changeViewValue,
      eventMap,
      goBackward,
      goForward,
      goToday,
      hideMinMaxTime,
      hourMax,
      hourMin,
      scrollable,
      size,
      startWeek,
      timeStep,
      view,
      viewValue,
      handleOnEventCreate,
      handleOnEventChange,
      handleOnEventDelete,
      handleOnEventEdit,
      eventRendererRef,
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
              <CalendarToolbar />
            </div>
            <div className={styles.root__body}>{view === "month" ? <MonthView /> : <DayWeekView />}</div>
          </ThemeSourceContext.Provider>
        </DragAndDropContext.Provider>
      </CalendarContext.Provider>
    </div>
  );
}
