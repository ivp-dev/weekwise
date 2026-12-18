import type { CalendarDate } from "@weekwise/core";
import { useEffect, useRef } from "react";
import type { HTMLAttributes, KeyboardEvent, MouseEvent, Ref } from "react";

import { useCalendarDateUtils } from "../../date-localization";
import { pickDropOperation } from "@weekwise/dnd";
import { useDragAndDrop } from "@weekwise/dnd/react";
import { useEventCallback, useMergedRefs } from "../../hooks";
import { cx } from "@weekwise/core";

import { toDayMinutes } from "@weekwise/core";
import { textItemsOf } from "../../utils/drag";
import { useCalendarContext } from "../../contexts/CalendarContext";
import type { MonthViewDragItem } from "./MonthViewEvent";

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
};

export interface MonthViewDropTargetData {
  date: CalendarDate;
}

export default function MonthViewDay(props: MonthViewDayProps) {
  const { elementRef, targetDate, onDayClick, children, onDoubleClick, onClick, onKeyDown, ...rootProps } = props;

  const {
    onEventChange,
    onEventCreate,
    getIsDayDisabled,
    disabled,
    eventMap,
    eventDragType,
    acceptsExternalDrop,
    onExternalDrop,
  } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const { getHours, getMinutes, getNow } = dateUtils;

  const rootRef = useRef<HTMLDivElement>(null);

  const { register, isOver } = useDragAndDrop(({ registerDropTarget, isOver }) => ({
    register: registerDropTarget,
    isOver: isOver(rootRef.current),
  }));

  useEffect(() => {
    const dropTargetElement = rootRef.current;

    if (!dropTargetElement) {
      return;
    }

    const dropTargetData: MonthViewDropTargetData = { date: targetDate };
    return register(dropTargetElement, {
      data: dropTargetData,
      onDrop: async (e) => {
        const own = textItemsOf(e.items, eventDragType);
        // a drag from elsewhere becomes an all-day event of the day
        if (own.length === 0) {
          onExternalDrop(targetDate, { from: 0, duration: 24 * 60, allDay: true }, e.items);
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
        const sourceDay = dateUtils.fromMillis(dragItem.day ?? dragItem.date);
        const shift = toDayMinutes(dateUtils, sourceDay, targetDate) / (24 * 60);
        if (shift === 0) {
          return;
        }
        onEventChange(eventData.key, dateUtils.addDays(dateUtils.getStartOfDay(eventData.date), shift), {
          from: getHours(eventData.date) * 60 + getMinutes(eventData.date),
          duration: eventData.duration,
        });
      },
      getDropOperationForPoint: (types, allowedOperations) => {
        if (disabled || getIsDayDisabled?.(targetDate)) return "cancel";
        if (acceptsExternalDrop(types)) return pickDropOperation(allowedOperations, "copy");
        return types.has(eventDragType) ? (allowedOperations[0] ?? "cancel") : "cancel";
      },
    });
  }, [
    acceptsExternalDrop,
    dateUtils,
    disabled,
    eventDragType,
    eventMap,
    getHours,
    getIsDayDisabled,
    getMinutes,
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

    if (disabled) {
      return;
    }

    if (getIsDayDisabled && getIsDayDisabled(targetDate)) {
      return;
    }

    const now = getNow();
    onEventCreate(targetDate, {
      from: getHours(now) * 60 + getMinutes(now),
      duration: 60,
    });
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
