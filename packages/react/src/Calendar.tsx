import { useEffect, useMemo, useRef } from "react";
import type { Ref } from "react";

import { useDateUtils } from "./date-localization";
import { cx } from "@weekwise/core";
import {
  useCurrentRef,
  useEventCallback,
  useMergedRefs,
} from "./hooks";

import CalendarContext from "./contexts/CalendarContext";
import DragAndDropContext from "./contexts/DragAndDropContext";
import { createDragAndDropApi } from "./hooks/useDragAndDrop";
import useRefWithInit from "./hooks/useRefWithInit";
import useCalendarValue from "./hooks/useCalendarValue";
import useNavigation from "./hooks/useNavigation";
import { CalendarToolbar, DayWeekView, MonthView } from "./components";

import type {
  CalendarContextValue,
  CalendarProps,
  EventChangeInfo,
  EventKey,
  EventMap,
} from "./Calendar.types";

import styles from "./Calendar.module.css";

export default function Calendar<TValue>(props: CalendarProps<TValue>) {
  const {
    ref: forwardedRef,
    disabled = false,
    children: eventRenderer,
    hideMinMaxTime = false,
    timeFrame,
    startWeek = 1,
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
  const dateUtils = useDateUtils();
  const { getDifferenceInMinutes, getMinutes, getHours } = dateUtils;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const handleRootRef = useMergedRefs(
    rootRef,
    forwardedRef as Ref<HTMLDivElement> | undefined,
  );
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

  const dragAndDropApi = useRefWithInit(createDragAndDropApi).current;

  const eventMap = useMemo<EventMap<TValue>>(
    () =>
      new Map(
        (items ?? []).map((item, idx) => {
          const {
            eventTimeFrameResolver = getDefaultEventTimeFrameResolver(),
            eventKeyResolver = getDefaultEventKeyResolver(idx),
          } = resolversRef.current;

          const { start, end } = eventTimeFrameResolver(item);
          const startMinutes = getMinutes(start);
          const startHours = getHours(start);
          const key = eventKeyResolver(item);
          const duration = getDifferenceInMinutes(end, start);

          let startEvent = startHours * 60 + startMinutes;
          if (hideMinMaxTime) {
            startEvent = (startHours - hourMin) * 60 + startMinutes;
          }

          return [
            key,
            { key, date: start, duration, value: item, start: startEvent },
          ] as const;
        }),
      ),
    [
      getDifferenceInMinutes,
      getHours,
      getMinutes,
      hideMinMaxTime,
      hourMin,
      items,
      resolversRef,
    ],
  );

  const { goBackward, goForward, goToday } = useNavigation({
    changeViewValue,
    dateUtils,
    startWeek,
    view,
    viewValue,
  });

  const getEventTimeFrameFromInfo = (date: Date, info: EventChangeInfo) => {
    const { addHours, addMinutes, setSeconds, setMilliseconds, getStartOfDay } =
      dateUtils;
    const { from, duration } = info;
    const getModifers = (minutes: number) => {
      return [
        [addHours, Math.floor(minutes / 60)],
        [addMinutes, minutes % 60],
        [setSeconds, 0],
        [setMilliseconds, 0],
      ] as const;
    };

    const start = getModifers(from).reduce((value, pair) => {
      const [modifier, num] = pair;
      return modifier(value, num);
    }, getStartOfDay(date));

    const end = getModifers(duration).reduce((value, pair) => {
      const [modifier, num] = pair;
      return modifier(value, num);
    }, new Date(start));

    return [start, end] as const;
  };

  const handleOnEventChange = useEventCallback(
    (eventKey: EventKey, date: Date, info: EventChangeInfo) => {
      const item = eventMap.get(eventKey);
      if (item) {
        onEventChange?.(item.value, ...getEventTimeFrameFromInfo(date, info));
      }
    },
  );

  const handleOnEventCreate = useEventCallback(
    (date: Date, info: EventChangeInfo) => {
      onEventCreate?.(...getEventTimeFrameFromInfo(date, info));
    },
  );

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

  const pointerPreviewRendererRef = useCurrentRef(
    (date: Date, start: number, duration: number) => {
      const { addHours, addMinutes, getStartOfDay, setHours, format } =
        dateUtils;

      const minHour = hideMinMaxTime ? hourMin : 0;
      const from = addMinutes(
        addHours(
          setHours(getStartOfDay(date), minHour),
          Math.floor(start / 60),
        ),
        start % 60,
      );

      const to = addMinutes(
        addHours(from, Math.floor(duration / 60)),
        duration % 60,
      );

      if (pointerPreviewFormat) {
        return pointerPreviewFormat(from, to);
      }

      return `${format(from, "date")}, ${format(from, "timeShort")} - ${format(to, "timeShort")}`;
    },
  );

  const eventRendererRef = useCurrentRef(eventRenderer);

  useEffect(() => {
    if (rootRef.current) {
      return dragAndDropApi.getState().registerRouteElement(rootRef.current);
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
      startWeek,
      timeStep,
      view,
      viewValue,
      handleOnEventCreate,
      handleOnEventChange,
      handleOnEventDelete,
      handleOnEventEdit,
      eventRendererRef,
    ],
  );

  return (
    <div {...rootProps} className={cx(rootProps.className, styles.root)}>
      <CalendarContext.Provider value={contextValue as CalendarContextValue}>
        <DragAndDropContext.Provider value={dragAndDropApi}>
          <div className={styles.root__head}>
            <CalendarToolbar />
          </div>
          <div className={styles.root__body}>
            {view === "month" ? <MonthView /> : <DayWeekView />}
          </div>
        </DragAndDropContext.Provider>
      </CalendarContext.Provider>
    </div>
  );
}

function getDefaultEventTimeFrameResolver() {
  return () => {
    const start = new Date();

    return {
      start: new Date(start.setHours(1)),
      end: new Date(start.setHours(start.getHours() + 1)),
    };
  };
}

function getDefaultEventKeyResolver(idx: number) {
  return () => (idx + 1).toString();
}
