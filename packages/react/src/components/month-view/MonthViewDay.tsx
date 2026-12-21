import type { CalendarDate } from "@weekwise/core";
import { useEffect, useRef } from "react";
import type { HTMLAttributes, KeyboardEvent, MouseEvent, Ref } from "react";

import { useCalendarDateUtils } from "../../date-localization";
import { pickDropOperation } from "@weekwise/dnd";
import { useDragAndDrop } from "@weekwise/dnd/react";
import { useEventCallback, useMergedRefs } from "../../hooks";
import { cx, getExternalDayDrop, getMonthNewEventInfo, moveToDay } from "@weekwise/core";

import { textItemsOf } from "../../utils/drag";
import { useCalendarContext } from "../../contexts/CalendarContext";
import type { MonthViewDragItem } from "./MonthViewEvent";
import type { MonthDropActions } from "./useMonthDrop";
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
  /** Where a drag is: the month draws it on the day it is over, whole. */
  drop: MonthDropActions;
};

export interface MonthViewDropTargetData {
  date: CalendarDate;
}

export default function MonthViewDay(props: MonthViewDayProps) {
  const { elementRef, targetDate, onDayClick, drop, children, onDoubleClick, onClick, onKeyDown, ...rootProps } = props;

  const {
    onEventChange,
    onEventCreate,
    preventOutBoundsChanges,
    allowAcrossMidnight,
    hourMin,
    hourMax,
    timeStep,
    eventMap,
    eventDragType,
    acceptsExternalDrop,
    getDraggedFromElsewhere,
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
        drop.hide(targetDate);
        const own = textItemsOf(e.items, eventDragType);
        // a drag from elsewhere lands on the day: an event of another calendar keeps its time and
        // length, anything else becomes an all-day event
        if (own.length === 0) {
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
        // where it may go, as showMove draws it: a drag it could not read was not judged before
        if (!move || !placement.canStartOn(targetDate) || !placement.fits(move.date, move.info, eventData)) return;
        onEventChange(eventData.key, move.date, move.info);
      },
      onDropExit: () => drop.hide(targetDate),
      getDropOperationForPoint: (types, allowedOperations) => {
        // drawn where it would land, blocked where it cannot
        if (acceptsExternalDrop(types)) {
          return drop.showExternal(targetDate, types) ? pickDropOperation(allowedOperations, "copy") : "cancel";
        }
        if (!types.has(eventDragType)) return "cancel";
        // the calendar's own event: where it would be moved to, all of it
        const moving = drop.showMove(targetDate);
        if (moving === false) return "cancel";
        // a drag it cannot read: the day itself at least
        if (moving === undefined && !placement.canStartOn(targetDate)) return "cancel";
        return allowedOperations[0] ?? "cancel";
      },
    });
  }, [
    acceptsExternalDrop,
    dateUtils,
    drop,
    eventDragType,
    eventMap,
    getDraggedFromElsewhere,
    onEventChange,
    onExternalDrop,
    placement,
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

    // an hour from the next time step, moved into the time frame
    const info = getMonthNewEventInfo(
      dateUtils,
      preventOutBoundsChanges ? { hourMin, hourMax } : undefined,
      timeStep,
      !allowAcrossMidnight
    );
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
