import { useEffect, useRef } from "react";
import type { DetailedHTMLProps, HTMLAttributes, MouseEvent, Ref } from "react";

import { useDateUtils } from "../../date-localization";
import { useDragAndDrop, useEventCallback, useMergedRefs } from "../../hooks";
import { cx } from "@weekwise/core";
import type { TextDropItem } from "../../hooks/useDragAndDrop.types";

import type { EventData } from "../../Calendar.types";
import { useCalendarContext } from "../../contexts/CalendarContext";

import styles from "./MonthView.module.css";

export type MonthViewDayProps = DetailedHTMLProps<HTMLAttributes<HTMLDivElement>, HTMLDivElement> & {
  /**
   * Date associated to the day cell
   */
  targetDate: Date;
};

export interface MonthViewDropTargetData {
  date: Date;
}

export default function MonthViewDay(props: MonthViewDayProps) {
  const { ref: forwardedRef, targetDate, children, onDoubleClick, ...rootProps } = props;

  const { onEventChange, onEventCreate, getIsDayDisabled, disabled } = useCalendarContext();
  const { getHours, getMinutes, getNow } = useDateUtils();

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
        const [eventData] = await Promise.all(
          e.items
            .filter(
              (item): item is TextDropItem =>
                item.kind === "text" && item.types.has("event") && "getText" in item
            )
            .map(async (item) => {
              const data = await item.getText("event");
              return JSON.parse(data) as EventData<unknown>;
            })
        );

        if (!eventData) {
          return;
        }

        // keep the original time of the day when moving between days
        onEventChange(eventData.key, targetDate, {
          from: getHours(eventData.date) * 60 + getMinutes(eventData.date),
          duration: eventData.duration,
        });
      },
      getDropOperationForPoint: (types, allowedOperations) => {
        if (disabled || !types.has("event")) return "cancel";

        if (getIsDayDisabled && getIsDayDisabled(targetDate)) {
          return "cancel";
        }

        return allowedOperations[0];
      },
    });
  }, [
    disabled,
    getHours,
    getIsDayDisabled,
    getMinutes,
    onEventChange,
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

  const handleRootRef = useMergedRefs(
    rootRef,
    forwardedRef as Ref<HTMLDivElement> | undefined
  );

  return (
    <div
      {...rootProps}
      ref={handleRootRef}
      onDoubleClick={handleDoubleClick}
      className={cx(rootProps.className, styles.root__day, {
        [styles.root__day_isOver]: isOver,
      })}
    >
      {children}
    </div>
  );
}