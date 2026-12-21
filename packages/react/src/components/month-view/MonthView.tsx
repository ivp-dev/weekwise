import { useCallback, useMemo, useRef } from "react";
import type { HTMLAttributes, ReactNode } from "react";

import {
  EXTERNAL_DROP_KEY,
  arrangeMonthWeek,
  externalDropEvent,
  getEventPreview,
  getExternalDayDrop,
  cx,
  getDayKey,
  getMonthGrid,
  getWeekdayNames,
  groupEventsByDay,
  moveToDay,
  resolveEventChange,
  type CalendarDate,
  type EventData,
  type EventKey,
  type MonthBar,
  type MonthWeekLayout,
} from "@weekwise/core";

import { useCalendarDateUtils } from "../../date-localization";
import { useCurrentRef, useEventCallback, useRefList, useStateRef, useToday } from "../../hooks";
import { hasContent } from "../../utils/content";
import type { ExternalDrag } from "../../Calendar.types";
import type { IDragTypes } from "@weekwise/dnd";
import { useCalendarContext } from "../../contexts/CalendarContext";
import CalendarViewportContext from "../../contexts/CalendarViewportContext";

import DragOverlay from "../drag-overlay";

import { cssVariables, MAX_LANES, splitIntoWeeks } from "./MonthView.utils";
import type { MonthExternalDropActions, MonthViewDropTargetData } from "./MonthViewDay";
import type { MonthViewDragItem } from "./MonthViewEvent";
import MonthViewWeek from "./MonthViewWeek";
import useMonthLanes from "./useMonthLanes";
import useMonthPlacement from "./useMonthPlacement";
import useMonthResize from "./useMonthResize";

import styles from "./MonthView.module.css";

export type MonthViewProps = HTMLAttributes<HTMLDivElement> & {
  /** Content of a day in place of its event bars; without it the view draws a bar per event. */
  renderDay?: (date: CalendarDate, items: unknown[]) => ReactNode;
  /** A day was clicked, or Enter or Space was pressed on it, outside its events. */
  onDayClick?: (date: CalendarDate) => void;
};

const NO_BARS: MonthBar<unknown, CalendarDate>[] = [];
const NO_LAYOUT: MonthWeekLayout<unknown, CalendarDate> = { bars: NO_BARS, hidden: [0, 0, 0, 0, 0, 0, 0] };

/**
 * Month grid: 6 weeks of day cells. An event is one bar across the days it covers in a
 * week; the bar's edges stretch it into other days.
 */
export default function MonthView(props: MonthViewProps) {
  const { className, style, renderDay, onDayClick, ...rootProps } = props;

  const { viewValue, eventMap, startWeek, disabled, onEventChange, getDraggedFromElsewhere, externalDropRenderer } =
    useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  // re-render at midnight so the highlighted day follows the date
  useToday();

  const viewportRef = useRef<HTMLDivElement>(null);
  // the day cells by index in the grid: resizing an event picks its day among them
  const cells = useRefList<HTMLDivElement>();

  const days = useMemo(() => getMonthGrid(dateUtils, viewValue, startWeek), [dateUtils, startWeek, viewValue]);
  const weeks = useMemo(() => splitIntoWeeks(days), [days]);
  const weekdayNames = useMemo(() => getWeekdayNames(dateUtils, startWeek), [dateUtils, startWeek]);

  // a moved event: the drag overlay shows the time it would have on the day it is over
  const getOverlayPreview = useCallback(
    (target: MonthViewDropTargetData, _transform: unknown, payload: string) => {
      const item = JSON.parse(payload) as MonthViewDragItem;
      const event = eventMap.get(item.key);
      if (!event) return undefined;
      const move = moveToDay(dateUtils, event, dateUtils.fromMillis(item.day ?? item.date), target.date);
      return move ? resolveEventChange(dateUtils, move.date, move.info, event.allDay) : undefined;
    },
    [dateUtils, eventMap]
  );

  const placement = useMonthPlacement();
  const resize = useMonthResize({
    days,
    viewportRef,
    cellsRef: cells.elements,
    dateUtils,
    eventMap,
    disabled,
    placement,
    onEventChange,
  });

  const lanes = useMonthLanes(viewportRef, MAX_LANES);

  // the renderer is read when drawn: a new function each render does not rebuild the layout
  const dayRendererRef = useCurrentRef(renderDay);
  const hasDayRenderer = Boolean(renderDay);
  const handleDayClick = useEventCallback((date: CalendarDate) => onDayClick?.(date));

  // the user's day content takes the place of the bars
  const layouts = useMemo(
    () => weeks.map((week) => (hasDayRenderer ? NO_LAYOUT : arrangeMonthWeek(eventMap, dateUtils, week, lanes))),
    [dateUtils, eventMap, hasDayRenderer, lanes, weeks]
  );
  const dayEvents = useMemo(
    () => (hasDayRenderer ? groupEventsByDay(eventMap, dateUtils) : undefined),
    [dateUtils, eventMap, hasDayRenderer]
  );
  const renderDayContent = dayEvents
    ? (day: CalendarDate) =>
        dayRendererRef.current?.(
          day,
          (dayEvents.get(getDayKey(dateUtils, day)) ?? []).map((event) => event.value)
        )
    : undefined;

  // a drag from elsewhere over a day: `renderExternalDrop` draws it there as an event
  const [dropping, setDropping, droppingRef] = useStateRef<{ date: CalendarDate; types: IDragTypes } | null>(null);
  const externalDrop = useMemo<MonthExternalDropActions>(
    () => ({
      show: (date, types) => {
        const current = droppingRef.current;
        if (current?.types === types && dateUtils.toMillis(current.date) === dateUtils.toMillis(date)) return;
        setDropping({ date, types });
      },
      hide: (date) => {
        const current = droppingRef.current;
        if (current && dateUtils.toMillis(current.date) === dateUtils.toMillis(date)) setDropping(null);
      },
    }),
    [dateUtils, droppingRef, setDropping]
  );
  const external = useMemo(() => {
    if (!dropping) return undefined;
    const event = getDraggedFromElsewhere();
    const drop = externalDropEvent(dateUtils, dropping.date, getExternalDayDrop(dateUtils, event));
    const drag: ExternalDrag = { types: dropping.types, event };
    return { drop, drag, preview: getEventPreview(dateUtils, drop) };
  }, [dateUtils, dropping, getDraggedFromElsewhere]);
  const renderExternalPart = (bar: { isStart: boolean; isEnd: boolean }) =>
    external
      ? externalDropRenderer.current?.(external.drag, "month", {
          isStart: bar.isStart,
          isEnd: bar.isEnd,
          allDay: external.drop.allDay,
          preview: external.preview,
        })
      : undefined;
  // where it draws nothing, the day is highlighted as before; what it gives for the whole event is
  // drawn on a bar that is whole
  const externalContent = renderExternalPart({ isStart: true, isEnd: true });
  const shownDrop = external && hasContent(externalContent) ? external.drop : undefined;
  const renderExternal = (bar: { isStart: boolean; isEnd: boolean }) =>
    bar.isStart && bar.isEnd ? externalContent : renderExternalPart(bar);

  // while an event is resized, the grid shows its new range
  const shownLayouts = useMemo(() => {
    if (hasDayRenderer || (resize.eventMap === eventMap && !shownDrop)) return layouts;
    const shown: Map<EventKey, EventData<unknown, CalendarDate>> = shownDrop
      ? new Map(resize.eventMap).set(EXTERNAL_DROP_KEY, shownDrop)
      : resize.eventMap;
    return weeks.map((week) => arrangeMonthWeek(shown, dateUtils, week, lanes));
  }, [dateUtils, eventMap, shownDrop, hasDayRenderer, lanes, layouts, resize.eventMap, weeks]);

  const contextValue = useMemo(() => ({ viewportRef }), []);

  return (
    <CalendarViewportContext.Provider value={contextValue}>
      <div
        {...rootProps}
        className={cx(className, styles.root, {
          [styles.root_isResizing]: resize.resizingKey !== undefined,
        })}
        style={cssVariables({ "--ww-month-lanes": lanes }, style)}
      >
        <div className={styles.root__head}>
          {weekdayNames.map((weekdayName) => (
            <div key={weekdayName} className={styles.root__weekday}>
              {weekdayName}
            </div>
          ))}
        </div>
        <div className={styles.root__body}>
          <div ref={viewportRef} className={styles.root__viewport}>
            {weeks.map((week, weekIndex) => (
              <MonthViewWeek
                key={dateUtils.toMillis(week[0])}
                days={week}
                firstDayIndex={weekIndex * 7}
                cellRef={cells.refAt}
                layout={shownLayouts[weekIndex]}
                sourceBars={
                  resize.resizingKey === undefined
                    ? NO_BARS
                    : layouts[weekIndex].bars.filter((bar) => bar.key === resize.resizingKey)
                }
                lanes={lanes}
                resizingKey={resize.resizingKey}
                resize={resize.actions}
                renderDayContent={renderDayContent}
                onDayClick={onDayClick ? handleDayClick : undefined}
                externalDrop={externalDrop}
                renderExternal={renderExternal}
              />
            ))}
          </div>
        </div>
      </div>
      <DragOverlay className={styles.root__dragOverlay} showPreview={false} getPreview={getOverlayPreview} />
    </CalendarViewportContext.Provider>
  );
}
