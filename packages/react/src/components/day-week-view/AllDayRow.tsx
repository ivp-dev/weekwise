import { useEffect, useMemo, useRef, useState } from "react";

import { pickDropOperation, type TextDropItem } from "@weekwise/dnd";
import { useDragAndDrop } from "@weekwise/dnd/react";
import {
  getChangedEventPreview,
  arrangeAllDayRow,
  getKeptEvent,
  cx,
  canCoverDates,
  dropInAllDayRow,
  getExternalAllDayDrop,
  getExternalDropDays,
  readEventDragData,
  TOUCH_HOLD_DELAY,
  type CalendarDate,
  type EventMap,
  type MonthWeekLayout,
} from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarDateUtils, useMessages } from "../../date-localization";
import { useEventCallback, useItemsLayout, useMergedRefs, useMove, useRefList, useStateRef } from "../../hooks";
import useDraggedEventKey from "../../hooks/useDraggedEventKey";
import ChevronIcon from "../../icons/chevron";
import type { CSSVarStyle } from "../../utils/css";
import { textItemsOf } from "../../utils/drag";
import useMonthPlacement from "../month-view/useMonthPlacement";
import { createBarKeys } from "../month-view/MonthView.utils";
import useMonthResize from "../month-view/useMonthResize";

import AllDayEvent, { type AllDayDragItem } from "./AllDayEvent";
import type { DayWeekViewDropTargetData } from "./DayWeekView";
import styles from "./DayWeekView.module.css";

/** Lanes the row shows until it is expanded; past them, each day counts the events it hides. */
export const ALL_DAY_COLLAPSED_LANES = 2;

const DAY_MINUTES = 24 * 60;

const countLanes = ({ bars }: MonthWeekLayout<unknown, CalendarDate>) =>
  bars.reduce((count, bar) => Math.max(count, bar.lane + 1), 0);

export type AllDayRowProps = {
  /** The days of the view, in its columns. */
  days: CalendarDate[];
};

/**
 * The row of all-day events above the timeline of the day and week views: each event is one
 * bar across its days there. Past {@link ALL_DAY_COLLAPSED_LANES} lanes the row collapses, with
 * "+N more" under each day; its label expands it. Bars are dragged to other days, stretched by
 * their edges or dragged onto the timeline; events of the timeline dropped here become all-day,
 * and drawing along the row (or a double click) makes a new all-day event.
 */
export default function AllDayRow({ days }: AllDayRowProps) {
  const {
    heldEventKey,
    eventMap,
    eventRenderer,
    view,
    disabled,
    getIsDayDisabled,
    onEventChange,
    onEventCreate,
    eventDragType,
  } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const messages = useMessages();
  const [expanded, setExpanded] = useState(false);

  const rowRef = useRef<HTMLDivElement>(null);
  const cells = useRefList<HTMLDivElement>();
  const layoutOfCells = useItemsLayout(rowRef, cells.elements);

  const isDayEditable = (day: CalendarDate | undefined): day is CalendarDate =>
    day !== undefined && !disabled && !getIsDayDisabled?.(day);

  // stretching a bar by its edges: the row draws the event's new range meanwhile
  const monthPlacement = useMonthPlacement();
  const resize = useMonthResize({
    days,
    viewportRef: rowRef,
    cellsRef: cells.elements,
    dateUtils,
    eventMap,
    disabled,
    placement: monthPlacement,
    onEventChange,
  });

  // the event stretched in the row, or moved anywhere in the view: the others are dimmed
  const draggedKey = useDraggedEventKey();
  const changedKey = resize.resizingKey ?? draggedKey;

  // an event dragged over a day of the row: the row draws it where it would go
  const dragged = useDragAndDrop(({ draggable, droppable }) => {
    const over = [...droppable.dropTargets.values()].pop() as DayWeekViewDropTargetData | undefined;
    const items = [...draggable.dragTargets.values()].shift();
    const payload = items?.find((item) => item[eventDragType] !== undefined)?.[eventDragType];
    const event = draggable.isDragging && over?.allDay ? (payload ?? null) : null;
    return { event, overDate: event ? over?.date : undefined };
  });

  // a drag from elsewhere over a day of the row it can drop on: the day it would become an event of
  // The days a drag from elsewhere would cover, from the one it is over: an index, as the store
  // compares what it selects by its fields, and a date has none. An all-day event of another
  // calendar keeps its days.
  const external = useDragAndDrop(({ draggable, droppable, canDrop }) => {
    const over = [...droppable.dropTargets.values()].pop() as DayWeekViewDropTargetData | undefined;
    const [items] = draggable.dragTargets.values();
    const own = items?.some((item) => item[eventDragType] !== undefined) ?? false;
    if (own || !over?.allDay || !canDrop()) return { index: -1, span: 0 };
    const index = days.findIndex((day) => dateUtils.isSameDay(day, over.date));
    return { index, span: Math.min(getExternalDropDays(readEventDragData(items)), days.length - index) };
  });

  const preview = useMemo(() => {
    if (!dragged.event || dragged.overDate === undefined) return null;
    const item = JSON.parse(dragged.event) as Partial<AllDayDragItem> & Pick<AllDayDragItem, "key" | "date">;
    const event = eventMap.get(item.key);
    if (!event) return null;
    const change = dropInAllDayRow(dateUtils, event, dateUtils.fromMillis(item.day ?? item.date), dragged.overDate);
    const date = change?.date ?? event.date;
    const duration = change?.info.duration ?? event.duration;
    return { key: event.key, fromTimeline: !event.allDay, event: { ...event, date, duration, allDay: true } };
  }, [dateUtils, dragged.event, dragged.overDate, eventMap]);

  const shownEventMap = useMemo<EventMap<unknown, CalendarDate>>(
    () => (preview ? new Map(resize.eventMap).set(preview.key, preview.event) : resize.eventMap),
    [preview, resize.eventMap]
  );

  // what is changed is in sight, and in its lane: collapsed, it would also leave the pointer
  const kept = useMemo(
    () => getKeptEvent(0, resize.resizingKey, preview?.key ?? heldEventKey, resize.pinned),
    [resize.resizingKey, preview?.key, heldEventKey, resize.pinned]
  );
  const full = useMemo(
    () => arrangeAllDayRow(shownEventMap, dateUtils, days, Number.POSITIVE_INFINITY),
    [shownEventMap, dateUtils, days]
  );
  const laneCount = countLanes(full);
  const collapsible = laneCount > ALL_DAY_COLLAPSED_LANES;
  const collapsed = collapsible && !expanded;
  const layout = useMemo(
    () =>
      arrangeAllDayRow(
        shownEventMap,
        dateUtils,
        days,
        collapsed ? ALL_DAY_COLLAPSED_LANES : Number.POSITIVE_INFINITY,
        kept
      ),
    [collapsed, shownEventMap, dateUtils, days, kept]
  );

  // a new all-day event drawn along the row, from one day to another
  const [draft, setDraft, draftRef] = useStateRef<{ from: number; to: number } | null>(null);
  const dayIndexAt = (x: number, y: number) => layoutOfCells.nearestIndex(x, y, "x");

  const { listeners: drawListeners, ref: drawRef } = useMove({
    distance: 4,
    // a finger scrolls the page: a long press draws, as on the timeline
    touchDelay: TOUCH_HOLD_DELAY,
    onMoveStart: (e) => {
      if (disabled || !layoutOfCells.measure()) return false;
      const index = dayIndexAt(e.clientX, e.clientY);
      if (!isDayEditable(days[index])) {
        layoutOfCells.release();
        return false;
      }
      setDraft({ from: index, to: index });
      return true;
    },
    onMove: (e) => {
      const index = dayIndexAt(e.clientX, e.clientY);
      // the draft does not reach into a day that cannot be edited
      const current = draftRef.current;
      if (current && isDayEditable(days[index])) setDraft({ ...current, to: index });
    },
    onMoveEnd: () => {
      layoutOfCells.release();
      const current = draftRef.current;
      setDraft(null);
      if (!current) return;
      const day = days[Math.min(current.from, current.to)];
      const count = Math.abs(current.to - current.from) + 1;
      if (day) onEventCreate(day, { from: 0, duration: count * DAY_MINUTES, allDay: true });
    },
    onMoveCancel: () => {
      layoutOfCells.release();
      setDraft(null);
    },
  });

  const handleRowRef = useMergedRefs<HTMLDivElement>(rowRef, drawRef);

  const createDay = (day: CalendarDate) => {
    if (isDayEditable(day)) onEventCreate(day, { from: 0, duration: DAY_MINUTES, allDay: true });
  };

  const lanes = collapsed ? ALL_DAY_COLLAPSED_LANES : Math.max(countLanes(layout), 1);
  const hasHidden = layout.hidden.some((count) => count > 0);
  const rowStyle: CSSVarStyle = {
    gridTemplateRows: `repeat(${lanes}, var(--_ww-all-day-lane))${hasHidden ? " var(--_ww-all-day-more)" : ""}`,
  };

  const draftFrom = draft && Math.min(draft.from, draft.to);
  const barKey = createBarKeys();

  return (
    <div
      {...drawListeners}
      ref={handleRowRef}
      className={cx(styles.root__allDay, { [styles.root__allDay_isResizing]: resize.resizingKey !== undefined })}
      style={rowStyle}
      data-all-day-row=""
    >
      <div className={styles.root__allDayLabel} onPointerDown={(e) => e.stopPropagation()}>
        {collapsible ? (
          <button
            type="button"
            className={styles.root__allDayToggle}
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {messages.allDay}
            <ChevronIcon
              aria-hidden="true"
              className={cx(styles.root__allDayToggleIcon, { [styles.root__allDayToggleIcon_isExpanded]: expanded })}
            />
          </button>
        ) : (
          messages.allDay
        )}
      </div>
      {days.map((day, idx) => (
        <AllDayCell
          key={dateUtils.toMillis(day)}
          date={day}
          column={idx + 2}
          cellRef={cells.refAt(idx)}
          onDoubleClick={() => createDay(day)}
        />
      ))}
      {layout.bars.map((bar) => (
        <AllDayEvent
          key={barKey(bar.key, bar.column)}
          bar={bar}
          days={days}
          resize={resize.actions}
          isAnyResizing={resize.resizingKey !== undefined}
          isResizing={resize.resizingKey === bar.key}
          isDimmed={changedKey !== undefined && changedKey !== bar.key}
          isPreview={preview?.fromTimeline === true && preview.key === bar.key}
        >
          {eventRenderer.current?.(bar.value, view, {
            isStart: bar.isStart,
            isEnd: bar.isEnd,
            allDay: true,
            occurrence: bar.occurrence,
            // moved or resized: where it would be
            preview: getChangedEventPreview(dateUtils, bar, eventMap.get(bar.key)),
          })}
        </AllDayEvent>
      ))}
      {draft && draftFrom !== null && (
        <div
          className={styles.root__allDayDraft}
          style={{ gridColumn: `${draftFrom + 2} / span ${Math.abs(draft.to - draft.from) + 1}` }}
        />
      )}
      {external.index >= 0 && (
        <div
          className={styles.root__allDayDraft}
          style={{ gridColumn: `${external.index + 2} / span ${external.span}` }}
        />
      )}
      {collapsed &&
        layout.hidden.map((count, idx) =>
          count > 0 ? (
            <button
              // oxlint-disable-next-line react/no-array-index-key
              key={idx}
              type="button"
              className={styles.root__allDayMore}
              style={{ gridColumn: idx + 2, gridRow: lanes + 1 }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setExpanded(true)}
            >
              {messages.more(count)}
            </button>
          ) : null
        )}
    </div>
  );
}

type AllDayCellProps = {
  date: CalendarDate;
  /** Column of the row's grid. */
  column: number;
  cellRef: (element: HTMLDivElement | null) => void;
  onDoubleClick: () => void;
};

/** A day of the row: events dropped on it become all-day there, or move there by days. */
function AllDayCell({ date, column, cellRef, onDoubleClick }: AllDayCellProps) {
  const {
    eventMap,
    disabled,
    getIsDayDisabled,
    preventOutBoundsChanges,
    onEventChange,
    eventDragType,
    acceptsExternalDrop,
    getDraggedFromElsewhere,
    onExternalDrop,
  } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useMergedRefs<HTMLDivElement>(rootRef, cellRef);

  const { register } = useDragAndDrop(({ registerDropTarget }) => ({ register: registerDropTarget }));

  const isToday = dateUtils.isToday(date);
  // a time frame keeps events out of the past, as on the timeline
  const isPast = preventOutBoundsChanges && !isToday && dateUtils.isBefore(date);

  const handleDrop = useEventCallback(async (items: TextDropItem[]) => {
    const [item] = await Promise.all(
      items.map(async (dropItem) => JSON.parse(await dropItem.getText(eventDragType)) as Partial<AllDayDragItem>)
    );
    const event = item?.key !== undefined ? eventMap.get(item.key) : undefined;
    if (!item || !event || item.date === undefined) return;
    const change = dropInAllDayRow(dateUtils, event, dateUtils.fromMillis(item.day ?? item.date), date);
    if (change) onEventChange(event.key, change.date, change.info);
  });

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return undefined;

    const data: DayWeekViewDropTargetData = { date, allDay: true };
    return register(element, {
      data,
      onDrop: (e) => {
        const own = textItemsOf(e.items, eventDragType);
        // a drag from elsewhere becomes an all-day event from the day: an all-day event of another
        // calendar keeps its days
        if (own.length === 0) {
          onExternalDrop(date, getExternalAllDayDrop(getDraggedFromElsewhere()), e.items);
        } else void handleDrop(own);
      },
      getDropOperationForPoint: (types, allowedOperations) => {
        if (disabled || getIsDayDisabled?.(date) || isPast) return "cancel";
        if (acceptsExternalDrop(types)) {
          // an all-day event of another calendar lands on every day it covers
          const drop = getExternalAllDayDrop(getDraggedFromElsewhere());
          return canCoverDates(dateUtils, date, drop, (day) => !getIsDayDisabled?.(day))
            ? pickDropOperation(allowedOperations, "copy")
            : "cancel";
        }
        return types.has(eventDragType) ? (allowedOperations[0] ?? "cancel") : "cancel";
      },
    });
  }, [
    acceptsExternalDrop,
    date,
    dateUtils,
    disabled,
    eventDragType,
    getDraggedFromElsewhere,
    getIsDayDisabled,
    handleDrop,
    isPast,
    onExternalDrop,
    register,
  ]);

  return (
    <div
      ref={handleRef}
      className={styles.root__allDayCell}
      style={{ gridColumn: column }}
      data-is-today={isToday || undefined}
      onDoubleClick={onDoubleClick}
    />
  );
}
