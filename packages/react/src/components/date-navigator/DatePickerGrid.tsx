import type { CalendarDate, DatePickerModel } from "@weekwise/core";
import { cx } from "@weekwise/core";
import type { KeyboardEvent, Ref } from "react";

import DatePickerCellButton from "./DatePickerCellButton";
import styles from "./DatePicker.module.css";

export type DatePickerGridProps = {
  model: DatePickerModel<CalendarDate>;
  focusedCellRef: Ref<HTMLButtonElement>;
  onPick: (date: CalendarDate) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
};

/** The picker's cells: weeks of days under their weekdays, or 3 × 4 months or years. */
export default function DatePickerGrid({ model, focusedCellRef, onPick, onKeyDown }: DatePickerGridProps) {
  const kind = model.level === "days" ? "day" : "unit";
  const renderRow = (row: DatePickerModel<CalendarDate>["rows"][number]) =>
    row.map((cell) => (
      <DatePickerCellButton
        key={cell.key}
        cell={cell}
        kind={kind}
        buttonRef={cell.isFocused ? focusedCellRef : undefined}
        onPick={onPick}
      />
    ));

  if (model.level !== "days") {
    return (
      <div className={styles.root__units} onKeyDown={onKeyDown}>
        {renderRow(model.rows.flat())}
      </div>
    );
  }

  return (
    <div className={cx(styles.root__days, { [styles.root__days_week]: model.isWeekPick })} onKeyDown={onKeyDown}>
      <div aria-hidden="true" className={styles.root__weekdays}>
        {/* keyed by the days of the first week, which the names head */}
        {(model.rows[0] ?? []).map((cell, idx) => (
          <div key={cell.key} className={styles.root__weekday}>
            {model.weekdays[idx]}
          </div>
        ))}
      </div>
      {model.rows.map((row) => (
        <div key={row[0]?.key} className={styles.root__week}>
          {renderRow(row)}
        </div>
      ))}
    </div>
  );
}
