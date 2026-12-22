import { useCallback, useMemo, useRef } from "react";
import type { HTMLAttributes, ReactNode } from "react";

import {
  arrangeMonthWeek,
  getKeptEvent,
  externalDropEvent,
  getEventPreview,
  getExternalDayDrop,
  cx,
  getDayKey,
  getMonthGrid,
  getWeekdayNames,
  groupEventsByDay,
  monthMoveDrop,
  MOVE_DROP_KEY,
  type CalendarDate,
  type EventData,
  type EventKey,
  type MonthBar,
  type MonthWeekLayout,
} from "@weekwise/core";

import { useDragAndDrop } from "@weekwise/dnd/react";
import { useCalendarDateUtils } from "../../date-localization";
import { useCurrentRef, useEventCallback, useIsomorphicLayoutEffect, useRefList, useToday } from "../../hooks";
import { hasContent } from "../../utils/content";
import type { ExternalDrag } from "../../Calendar.types";
import { useCalendarContext } from "../../contexts/CalendarContext";
import CalendarViewportContext from "../../contexts/CalendarViewportContext";

import DragOverlay from "../drag-overlay";

import { cssVariables, MAX_LANES, splitIntoWeeks } from "./MonthView.utils";
import type { MonthViewDragItem } from "./MonthViewEvent";
import MonthViewWeek from "./MonthViewWeek";
import useMonthAutoScroll from "./useMonthAutoScroll";
import useMonthDrop from "./useMonthDrop";
import useMonthLanes from "./useMonthLanes";
import useMonthPlacement from "./useMonthPlacement";
import useMonthResize, { type MonthResizeActions } from "./useMonthResize";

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

  const {
    viewValue,
    eventMap,
    startWeek,
    disabled,
    onEventChange,
    getDraggedFromElsewhere,
    externalDropRenderer,
    eventDragType,
    heldEventKey,
  } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  // re-render at midnight so the highlighted day follows the date
  useToday();

  const rootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  // the day cells by index in the grid: resizing an event picks its day among them
  const cells = useRefList<HTMLDivElement>();

  const days = useMemo(() => getMonthGrid(dateUtils, viewValue, startWeek), [dateUtils, startWeek, viewValue]);
  const weeks = useMemo(() => splitIntoWeeks(days), [days]);
  const weekdayNames = useMemo(() => getWeekdayNames(dateUtils, startWeek), [dateUtils, startWeek]);

  const placement = useMonthPlacement();
  // a drag from elsewhere over the days, or this calendar's own event wherever it is
  const isDragOverRef = useRef(false);
  const autoScroll = useMonthAutoScroll(
    rootRef,
    ({ draggable }) =>
      isDragOverRef.current ||
      [...draggable.dragTargets.values()].some((items) => items.some((item) => item[eventDragType] !== undefined))
  );
  const { actions: resizeActions, ...resize } = useMonthResize({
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
    () =>
      weeks.map((week, idx) => {
        if (hasDayRenderer) return NO_LAYOUT;
        const kept = getKeptEvent(idx, undefined, heldEventKey, resize.pinned);
        return arrangeMonthWeek(eventMap, dateUtils, week, lanes, undefined, undefined, kept);
      }),
    [dateUtils, eventMap, hasDayRenderer, heldEventKey, lanes, resize.pinned, weeks]
  );
  // held near the top or bottom, an edge scrolls the weeks and goes on with them
  const scrolledResizeActions = useMemo<MonthResizeActions>(
    () => ({
      start: (key, edge, lane) => {
        const laneOf = ({ bars }: (typeof layouts)[number]) => bars.find((bar) => bar.key === key)?.lane;
        resizeActions.start(key, edge, lane, layouts.map(laneOf));
      },
      move: (x, y) => {
        autoScroll.follow({ x, y }, () => resizeActions.move(x, y));
        resizeActions.move(x, y);
      },
      end: (commit) => {
        autoScroll.stop();
        resizeActions.end(commit);
      },
    }),
    [autoScroll, layouts, resizeActions]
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

  // a drag over a day: drawn there whole, the calendar's own event as one from elsewhere, by
  // `renderExternalDrop`
  const { state: dropState, actions: drop } = useMonthDrop(placement);
  useIsomorphicLayoutEffect(() => {
    isDragOverRef.current = dropState !== null;
  }, [dropState]);
  const external = useMemo(() => {
    if (!dropState?.types) return undefined;
    const event = getDraggedFromElsewhere();
    const drop = externalDropEvent(dateUtils, dropState.date, getExternalDayDrop(dateUtils, event));
    const drag: ExternalDrag = { types: dropState.types, event };
    return { drop, drag, preview: getEventPreview(dateUtils, drop) };
  }, [dateUtils, dropState, getDraggedFromElsewhere]);
  const moved = useMemo(() => {
    const move = dropState?.move;
    const event = move && eventMap.get(move.key);
    return dropState && move && event
      ? monthMoveDrop(dateUtils, event, move.grabbed, dropState.date)?.shown
      : undefined;
  }, [dateUtils, dropState, eventMap]);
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
  const shownDrop = moved ?? (external && hasContent(externalContent) ? external.drop : undefined);
  const renderExternal = (bar: { isStart: boolean; isEnd: boolean }) =>
    bar.isStart && bar.isEnd ? externalContent : renderExternalPart(bar);

  // while an event is resized, the grid shows its new range
  const shownLayouts = useMemo(() => {
    if (hasDayRenderer || (resize.eventMap === eventMap && !shownDrop)) return layouts;
    const shown: Map<EventKey, EventData<unknown, CalendarDate>> = shownDrop
      ? new Map(resize.eventMap).set(shownDrop.key, shownDrop)
      : resize.eventMap;
    // the drag where it would land comes first: never among "+N more"; then the moved event
    // where it was, not counted there either
    const source = moved ? dropState?.move?.key : undefined;
    return weeks.map((week, idx) => {
      const kept = shownDrop ? undefined : getKeptEvent(idx, resize.resizingKey, heldEventKey, resize.pinned);
      return arrangeMonthWeek(shown, dateUtils, week, lanes, shownDrop?.key, source, kept);
    });
  }, [
    heldEventKey,
    resize.resizingKey,
    resize.pinned,
    dateUtils,
    dropState,
    eventMap,
    moved,
    shownDrop,
    hasDayRenderer,
    lanes,
    layouts,
    resize.eventMap,
    weeks,
  ]);

  // the changed event where it was: hidden under a resize; dimmed under a move, where the bars
  // around the drop take its lane (`arrangeMonthWeek` leaves it out of "+N more" then)
  const movedKey = moved ? dropState?.move?.key : undefined;
  const sourceBarsOf = (weekIndex: number) => {
    const sourceKey = resize.resizingKey ?? movedKey;
    if (sourceKey === undefined) return NO_BARS;
    if (resize.resizingKey === undefined && shownLayouts[weekIndex].bars.some((bar) => bar.key === sourceKey)) {
      return NO_BARS;
    }
    return layouts[weekIndex].bars.filter((bar) => bar.key === sourceKey);
  };

  // The calendar's own event dragged, from the drag itself: whichever of its bars is on the page
  // meanwhile, and however the drag reports its start (a native drag tells its source before it is
  // a drag); none once it ends, dropped or cancelled.
  const isAnyDragging = useDragAndDrop(({ draggable }) => draggable.isDragging);
  const draggingKey = useDragAndDrop(({ draggable }) => {
    if (!draggable.isDragging) return undefined;
    const [items] = draggable.dragTargets.values();
    const payload = items?.find((item) => item[eventDragType] !== undefined)?.[eventDragType];
    return payload === undefined ? undefined : (JSON.parse(payload) as Pick<MonthViewDragItem, "key">).key;
  });

  const contextValue = useMemo(() => ({ viewportRef }), []);

  /**
   * The bar of the moved event where it would land, in the week of the pointer, else its first;
   * over the day it was grabbed by, the event's own bar. None while the drag is over no day.
   */
  const dropStateRef = useCurrentRef(dropState);
  const getDrawnMoveRect = useCallback(
    ({ y }: { x: number; y: number }) => {
      const move = dropStateRef.current?.move;
      if (!move) return null;
      const bars = [...(viewportRef.current?.querySelectorAll<HTMLElement>("[data-key]") ?? [])];
      const drawn = bars.filter((element) => element.dataset.key === MOVE_DROP_KEY);
      const own = bars.filter(
        (element) => element.dataset.key === String(move.key) && element.hasAttribute("data-drag-source")
      );
      const parts = (drawn.length > 0 ? drawn : own).map((element) => element.getBoundingClientRect());
      return parts.find((rect) => y >= rect.top && y < rect.bottom) ?? parts[0] ?? null;
    },
    [dropStateRef]
  );

  return (
    <CalendarViewportContext.Provider value={contextValue}>
      <div
        {...rootProps}
        ref={rootRef}
        data-ww-scroll
        className={cx(className, styles.root, {
          [styles.root_isResizing]: resize.resizingKey !== undefined,
          // the dragged event is drawn on another day: its own bar dims
          [styles.root_isMoving]: moved !== undefined,
          // something is dragged: the bars let it through to the days under them. The store tells of
          // its own drags; one from elsewhere is known by the day it is over
          [styles.root_isDragging]: isAnyDragging || dropState !== null,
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
                sourceBars={sourceBarsOf(weekIndex)}
                lanes={lanes}
                resizingKey={resize.resizingKey}
                draggingKey={draggingKey}
                resize={scrolledResizeActions}
                renderDayContent={renderDayContent}
                onDayClick={onDayClick ? handleDayClick : undefined}
                drop={drop}
                renderExternal={renderExternal}
                dropBlocked={dropState ? !dropState.valid : false}
              />
            ))}
          </div>
        </div>
      </div>
      {/* the view draws the dragged event itself: the overlay keeps the cursor, and flies back
          from the drawn bar by the pointer when the event cannot go there */}
      <DragOverlay
        className={styles.root__dragOverlay}
        showPreview={false}
        drawsEvents="all"
        getDrawnRect={getDrawnMoveRect}
      />
    </CalendarViewportContext.Provider>
  );
}
