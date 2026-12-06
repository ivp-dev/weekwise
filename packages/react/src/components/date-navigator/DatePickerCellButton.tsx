import type { CalendarDate, DatePickerCell } from "@weekwise/core";
import { cx } from "@weekwise/core";
import type { Ref } from "react";

import styles from "./DatePicker.module.css";

export type DatePickerCellButtonProps = {
  cell: DatePickerCell<CalendarDate>;
  /** A day of the month grid, or a month or a year of the 3 × 4 grid. */
  kind: "day" | "unit";
  /** Set on the focused cell only: the picker moves the focus to it. */
  buttonRef?: Ref<HTMLButtonElement>;
  onPick: (date: CalendarDate) => void;
};

/** One cell of the picker's grid; the focused one is the grid's only tab stop. */
export default function DatePickerCellButton({ cell, kind, buttonRef, onPick }: DatePickerCellButtonProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      tabIndex={cell.isFocused ? 0 : -1}
      aria-label={cell.ariaLabel}
      aria-pressed={cell.isSelected}
      aria-current={cell.isToday ? "date" : undefined}
      onClick={() => onPick(cell.date)}
      className={cx(styles.root__cell, kind === "day" ? styles.root__day : styles.root__unit, {
        [styles.root__cell_outside]: cell.isOutside,
        [styles.root__cell_today]: cell.isToday,
        [styles.root__cell_selected]: cell.isSelected,
        [styles.root__cell_rangeStart]: cell.isRangeStart,
        [styles.root__cell_rangeEnd]: cell.isRangeEnd,
      })}
    >
      {cell.label}
    </button>
  );
}
