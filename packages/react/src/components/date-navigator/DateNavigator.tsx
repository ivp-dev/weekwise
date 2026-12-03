import { autoUpdate, flip, offset, shift, useFloating } from "@floating-ui/react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

import { useDateUtils } from "../../date-localization";
import ChevronIcon from "../../icons/chevron";
import { useCalendarContext } from "../../contexts/CalendarContext";
import type { CalendarView } from "../../Calendar.types";
import Portal from "../../portal";
import { cx } from "@weekwise/core";

import styles from "./DateNavigator.module.css";

export type DateNavigatorProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  renderHeading?: (date: Date, view: CalendarView) => ReactNode;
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
  const dateUtils = useDateUtils();
  const { format, getStartOfWeek, getEndOfWeek, getYears, getStartOfMonth, addMonths, addDays } =
    dateUtils;

  const [open, setOpen] = useState(false);
  const [pickerMonth, setPickerMonth] = useState(() => getStartOfMonth(viewValue));
  const rootRef = useRef<HTMLDivElement | null>(null);

  const { refs, floatingStyles } = useFloating({
    placement: "bottom",
    middleware: [offset(4), flip(), shift()],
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

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open, refs.floating]);

  const heading = useMemo(() => {
    if (renderHeading) {
      return renderHeading(viewValue, view);
    }

    if (view === "day") {
      return format(viewValue, "dateLong");
    }

    if (view === "week") {
      const startOfWeek = getStartOfWeek(viewValue, startWeek);
      const endOfWeek = getEndOfWeek(viewValue, startWeek);
      return `${format(startOfWeek, "dayNum")} - ${format(endOfWeek, "dayNum")} ${format(
        viewValue,
        "monthLong"
      )}, ${getYears(startOfWeek)}`;
    }

    return `${format(viewValue, "monthLong")} ${getYears(viewValue)}`;
  }, [format, getEndOfWeek, getStartOfWeek, getYears, renderHeading, startWeek, view, viewValue]);

  const gridDays = useMemo(() => {
    const start = getStartOfWeek(pickerMonth, startWeek);
    return Array.from({ length: 42 }, (_, index) => addDays(start, index));
  }, [addDays, getStartOfWeek, pickerMonth, startWeek]);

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

  const handleSelectDay = (day: Date) => {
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
        aria-label="Choose date"
        aria-expanded={open}
        aria-haspopup="dialog"
        {...buttonProps}
        onClick={handleToggleClick}
        onKeyDown={handleToggleKeyDown}
        ref={refs.setReference}
        className={cx(className, styles.root__toggle)}
      >
        {heading}
        <ChevronIcon
          className={cx(styles.root__toggleIcon, { [styles.root__toggleIcon_open]: open })}
        />
      </button>

      {open && (
        <Portal>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            role="dialog"
            aria-label="Choose date"
            className={styles.popover}
          >
            <div className={styles.popover__header}>
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => setPickerMonth((prev) => addMonths(prev, -1))}
              >
                <ChevronIcon className={styles.popover__navBackward} />
              </button>
              <div className={styles.popover__title}>
                {format(pickerMonth, "monthLong")} {getYears(pickerMonth)}
              </div>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => setPickerMonth((prev) => addMonths(prev, 1))}
              >
                <ChevronIcon className={styles.popover__navForward} />
              </button>
            </div>

            <div className={styles.popover__grid}>
              {gridDays.slice(0, 7).map((day) => (
                <div key={day.getDay()} className={styles.popover__weekday}>
                  {dateUtils.weekDayShortName(dateUtils.getWeekDay(day))}
                </div>
              ))}
              {gridDays.map((day) => {
                const isOutsideMonth = dateUtils.getMonths(day) !== dateUtils.getMonths(pickerMonth);
                const isToday = dateUtils.isToday(day);
                return (
                  <button
                    key={day.getTime()}
                    type="button"
                    onClick={() => handleSelectDay(day)}
                    className={cx(styles.popover__day, {
                      [styles.popover__day_outside]: isOutsideMonth,
                      [styles.popover__day_today]: isToday,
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