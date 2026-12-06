import type { CalendarDate } from "@weekwise/core";
import { autoUpdate, flip, offset, shift, useFloating } from "@floating-ui/react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

import { useCalendarDateUtils, useMessages } from "../../date-localization";
import { useGlobalListeners } from "../../hooks";
import ChevronIcon from "../../icons/chevron";
import { useCalendarContext } from "../../contexts/CalendarContext";
import type { CalendarView } from "../../Calendar.types";
import Portal from "../../portal";
import { cx, formatMonthYear, getMonthGrid, getViewHeading, isInViewPeriod } from "@weekwise/core";

import styles from "./DateNavigator.module.css";

export type DateNavigatorProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  renderHeading?: (date: CalendarDate, view: CalendarView) => ReactNode;
};

export default function DateNavigator({
  renderHeading,
  type = "button",
  onClick,
  onKeyDown,
  className,
  ...buttonProps
}: DateNavigatorProps) {
  const { view, viewValue, changeViewValue, startWeek } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const messages = useMessages();
  const { getStartOfWeek, getStartOfMonth, addMonths } = dateUtils;

  const [open, setOpen] = useState(false);
  const [pickerMonth, setPickerMonth] = useState(() => getStartOfMonth(viewValue));
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { addGlobalListener, removeGlobalListener } = useGlobalListeners();

  const { refs, floatingStyles } = useFloating({
    placement: "bottom",
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  });

  useEffect(() => {
    if (open) {
      setPickerMonth(getStartOfMonth(viewValue));
    }
  }, [open, getStartOfMonth, viewValue]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      const isInside = rootRef.current?.contains(target) || refs.floating.current?.contains(target);
      if (!isInside) {
        setOpen(false);
      }
    };

    addGlobalListener(document, "pointerdown", handlePointerDown);
    return () => removeGlobalListener(document, "pointerdown", handlePointerDown);
  }, [addGlobalListener, open, refs.floating, removeGlobalListener]);

  const heading = useMemo(
    () => (renderHeading ? renderHeading(viewValue, view) : getViewHeading(dateUtils, view, viewValue, startWeek)),
    [dateUtils, renderHeading, startWeek, view, viewValue]
  );

  const gridDays = useMemo(() => getMonthGrid(dateUtils, pickerMonth, startWeek), [dateUtils, pickerMonth, startWeek]);

  const handleToggleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    setOpen((prev) => !prev);
  };

  const handleToggleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event);
    if (event.key === "Escape") {
      setOpen(false);
    }
  };

  const handleSelectDay = (day: CalendarDate) => {
    if (view === "week") {
      changeViewValue(getStartOfWeek(day, startWeek), view);
    } else {
      changeViewValue(day, view);
    }
    setOpen(false);
  };

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        type={type}
        aria-label={messages.chooseDate}
        aria-expanded={open}
        aria-haspopup="dialog"
        {...buttonProps}
        onClick={handleToggleClick}
        onKeyDown={handleToggleKeyDown}
        ref={refs.setReference}
        className={cx(className, styles.root__toggle)}
      >
        <span className={styles.root__toggleLabel}>{heading}</span>
        <ChevronIcon className={cx(styles.root__toggleIcon, { [styles.root__toggleIcon_open]: open })} />
      </button>

      {open && (
        <Portal>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            role="dialog"
            aria-label={messages.chooseDate}
            className={styles.popover}
          >
            <div className={styles.popover__header}>
              <button
                type="button"
                aria-label={messages.previousMonth}
                onClick={() => setPickerMonth((prev) => addMonths(prev, -1))}
              >
                <ChevronIcon className={styles.popover__navBackward} />
              </button>
              <div className={styles.popover__title}>{formatMonthYear(dateUtils, pickerMonth)}</div>
              <button
                type="button"
                aria-label={messages.nextMonth}
                onClick={() => setPickerMonth((prev) => addMonths(prev, 1))}
              >
                <ChevronIcon className={styles.popover__navForward} />
              </button>
            </div>

            <div className={styles.popover__grid}>
              {gridDays.slice(0, 7).map((day) => (
                <div key={dateUtils.getWeekDay(day)} className={styles.popover__weekday}>
                  {dateUtils.weekDayShortName(dateUtils.getWeekDay(day))}
                </div>
              ))}
              {gridDays.map((day, index) => {
                const isOutsideMonth = dateUtils.getMonths(day) !== dateUtils.getMonths(pickerMonth);
                const isToday = dateUtils.isToday(day);
                // Month and year views need no band: the picker already shows that month.
                const isSelected =
                  (view === "day" || view === "week") && isInViewPeriod(dateUtils, view, viewValue, day);
                const isRangeStart = isSelected && (view === "day" || index % 7 === 0);
                const isRangeEnd = isSelected && (view === "day" || index % 7 === 6);
                return (
                  <button
                    key={dateUtils.toMillis(day)}
                    type="button"
                    onClick={() => handleSelectDay(day)}
                    className={cx(styles.popover__day, {
                      [styles.popover__day_outside]: isOutsideMonth,
                      [styles.popover__day_today]: isToday,
                      [styles.popover__day_selected]: isSelected,
                      [styles.popover__day_rangeStart]: isRangeStart,
                      [styles.popover__day_rangeEnd]: isRangeEnd,
                    })}
                  >
                    {dateUtils.getMonthDay(day)}
                  </button>
                );
              })}
            </div>
          </div>
        </Portal>
      )}
    </div>
  );
}
