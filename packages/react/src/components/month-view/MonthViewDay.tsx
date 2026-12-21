import type { CalendarDate } from "@weekwise/core";
import { useEffect, useRef } from "react";
import type { HTMLAttributes, KeyboardEvent, MouseEvent, Ref } from "react";

import { useCalendarDateUtils } from "../../date-localization";
import { pickDropOperation, type IDragTypes } from "@weekwise/dnd";
import { useDragAndDrop } from "@weekwise/dnd/react";
import { useEventCallback, useMergedRefs } from "../../hooks";
import { cx, getExternalDayDrop, getMonthNewEventInfo, moveToDay } from "@weekwise/core";

import { textItemsOf } from "../../utils/drag";
import { useCalendarContext } from "../../contexts/CalendarContext";
import type { MonthViewDragItem } from "./MonthViewEvent";
import useMonthPlacement from "./useMonthPlacement";

import styles from "./MonthView.module.css";

export type MonthViewDayProps = HTMLAttributes<HTMLDivElement> & {
  /** The cell's element: a plain prop, as React 18 does not pass `ref` to a function component. */
  elementRef?: Ref<HTMLDivElement>;
  /**
   * Date associated to the day cell
   */
  targetDate: CalendarDate;
  /** Reports a click on the day; with it the cell is a button. */
  onDayClick?: (date: CalendarDate) => void;
  /** Where a drag from elsewhere is: the month draws it on the day it is over. */
  externalDrop?: MonthExternalDropActions;
};

/** A drag from elsewhere over the days of the month: the day it is over, by its types. */
export interface MonthExternalDropActions {
  show: (date: CalendarDate, types: IDragTypes) => void;
  /** The drag left the day `date`. */
  hide: (date: CalendarDate) => void;
}

export interface MonthViewDropTargetData {
  date: CalendarDate;
}

export default function MonthViewDay(props: MonthViewDayProps) {
  const {
    elementRef,
    targetDate,
    onDayClick,
    externalDrop,
    children,
    onDoubleClick,
    onClick,
    onKeyDown,
    ...rootProps
  } = props;

  const {
    onEventChange,
    onEventCreate,
    preventOutBoundsChanges,
    hourMin,
    hourMax,
    eventMap,
    eventDragType,
    acceptsExternalDrop,
    getDraggedFromElsewhere,
    getDraggedPayload,
    onExternalDrop,
  } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const placement = useMonthPlacement();

  const rootRef = useRef<HTMLDivElement>(null);

  const { register, isOver } = useDragAndDrop(({ registerDropTarget, isOver }) => ({
    register: registerDropTarget,
    isOver: isOver(rootRef.current),
  }));

  useEffect(() => {
    const dropTargetElement = rootRef.current;

    if (!dropTargetElement) {
      return undefined;
    }

    const dropTargetData: MonthViewDropTargetData = { date: targetDate };
    return register(dropTargetElement, {
      data: dropTargetData,
      onDrop: async (e) => {
        const own = textItemsOf(e.items, eventDragType);
        // a drag from elsewhere lands on the day: an event of another calendar keeps its time and
        // length, anything else becomes an all-day event
        if (own.length === 0) {
          externalDrop?.hide(targetDate);
          onExternalDrop(targetDate, getExternalDayDrop(dateUtils, getDraggedFromElsewhere()), e.items);
          return;
        }
        const [dragItem] = await Promise.all(
          own.map(async (item) => JSON.parse(await item.getText(eventDragType)) as MonthViewDragItem)
        );

        const eventData = dragItem && eventMap.get(dragItem.key);
        if (!eventData) {
          return;
        }

        // move by as many days as the event was dragged: a multi-day event can be
        // grabbed by any of its days. The time of the day stays.
        const move = moveToDay(dateUtils, eventData, dateUtils.fromMillis(dragItem.day ?? dragItem.date), targetDate);
        if (move) onEventChange(eventData.key, move.date, move.info);
      },
      onDropExit: () => externalDrop?.hide(targetDate),
      getDropOperationForPoint: (types, allowedOperations) => {
        if (!placement.canStartOn(targetDate)) {
          externalDrop?.hide(targetDate);
          return "cancel";
        }
        if (acceptsExternalDrop(types)) {
          // an event of another calendar lands on every day it covers
          const drop = getExternalDayDrop(dateUtils, getDraggedFromElsewhere());
          if (!placement.fits(targetDate, drop)) {
            externalDrop?.hide(targetDate);
            return "cancel";
          }
          externalDrop?.show(targetDate, types);
          return pickDropOperation(allowedOperations, "copy");
        }
        if (!types.has(eventDragType)) return "cancel";
        // the calendar's own event: where it would be moved to, all of it
        const payload = getDraggedPayload();
        const dragItem = payload ? (JSON.parse(payload) as MonthViewDragItem) : null;
        const eventData = dragItem && eventMap.get(dragItem.key);
        const move =
          dragItem &&
          eventData &&
          moveToDay(dateUtils, eventData, dateUtils.fromMillis(dragItem.day ?? dragItem.date), targetDate);
        if (move && eventData && !placement.fits(move.date, move.info, eventData.allDay)) return "cancel";
        return allowedOperations[0] ?? "cancel";
      },
    });
  }, [
    acceptsExternalDrop,
    dateUtils,
    externalDrop,
    eventDragType,
    eventMap,
    getDraggedFromElsewhere,
    getDraggedPayload,
    placement,
    onEventChange,
    onExternalDrop,
    register,
    targetDate,
  ]);

  const handleDoubleClick = useEventCallback((event: MouseEvent<HTMLDivElement>) => {
    onDoubleClick?.(event);
    if (event.defaultPrevented) {
      return;
    }

    if (!placement.canStartOn(targetDate)) {
      return;
    }

    // an hour from now, moved into the time frame
    const info = getMonthNewEventInfo(dateUtils, preventOutBoundsChanges ? { hourMin, hourMax } : undefined);
    if (placement.fits(targetDate, info)) onEventCreate(targetDate, info);
  });

  const handleClick = useEventCallback((event: MouseEvent<HTMLDivElement>) => {
    onClick?.(event);
    if (!event.defaultPrevented) onDayClick?.(targetDate);
  });

  const handleKeyDown = useEventCallback((event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    // the cell itself, not something focusable inside it
    if (!onDayClick || event.defaultPrevented || event.target !== event.currentTarget) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onDayClick?.(targetDate);
  });

  const handleRootRef = useMergedRefs(rootRef, elementRef);

  return (
    <div
      {...rootProps}
      ref={handleRootRef}
      onDoubleClick={handleDoubleClick}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      // a day that opens on click is a button, for the keyboard too
      {...(onDayClick && { role: "button", tabIndex: 0, "aria-label": dateUtils.format(targetDate, "dateLong") })}
      className={cx(rootProps.className, styles.root__day, {
        [styles.root__day_isOver]: isOver,
      })}
    >
      {children}
    </div>
  );
}
