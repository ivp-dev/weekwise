import type { CalendarDate, DatePickerCell } from "@weekwise/core";
import { cx, getDatePickerLabels } from "@weekwise/core";

import { useMessages } from "../../date-localization";
import ChevronIcon from "../../icons/chevron";

import useDatePicker, { type UseDatePickerParams } from "./useDatePicker";
import styles from "./DateNavigator.module.css";

export type DatePickerProps = UseDatePickerParams;

/**
 * The picker in the date navigator's popover: days, months or years, as the calendar's view.
 * Its title zooms out; a pick above the view's level zooms back in, at it commits.
 */
export default function DatePicker(props: DatePickerProps) {
  const messages = useMessages();
  const { model, refAt, pick, shift, zoomOut, handleKeyDown, handleGridKeyDown } = useDatePicker(props);
  const labels = getDatePickerLabels(messages, model.level);
  const renderCell = (cell: DatePickerCell<CalendarDate>, index: number, kind: "day" | "unit") => (
    <button
      key={cell.key}
      ref={refAt(index)}
      type="button"
      tabIndex={cell.isFocused ? 0 : -1}
      aria-label={cell.ariaLabel}
      aria-pressed={cell.isSelected}
      aria-current={cell.isToday ? "date" : undefined}
      onClick={() => pick(cell.date)}
      className={cx(styles.popover__cell, kind === "day" ? styles.popover__day : styles.popover__unit, {
        [styles.popover__cell_outside]: cell.isOutside,
        [styles.popover__cell_today]: cell.isToday,
        [styles.popover__cell_selected]: cell.isSelected,
        [styles.popover__cell_rangeStart]: cell.isRangeStart,
        [styles.popover__cell_rangeEnd]: cell.isRangeEnd,
      })}
    >
      {cell.label}
    </button>
  );

  return (
    <div onKeyDown={handleKeyDown}>
      <div className={styles.popover__header}>
        <button type="button" aria-label={labels.previous} className={styles.popover__nav} onClick={() => shift(-1)}>
          <ChevronIcon aria-hidden="true" className={styles.popover__navBackward} />
        </button>
        <button
          type="button"
          aria-live="polite"
          // not `disabled`: a disabled button drops the focus it has
          aria-disabled={model.canZoomOut ? undefined : true}
          aria-label={labels.zoomOut ? `${model.title}, ${labels.zoomOut}` : undefined}
          className={styles.popover__title}
          onClick={zoomOut}
        >
          <span>{model.title}</span>
          {model.canZoomOut && <ChevronIcon aria-hidden="true" className={styles.popover__titleIcon} />}
        </button>
        <button type="button" aria-label={labels.next} className={styles.popover__nav} onClick={() => shift(1)}>
          <ChevronIcon aria-hidden="true" className={styles.popover__navForward} />
        </button>
      </div>

      {model.level === "days" ? (
        <div
          className={cx(styles.popover__days, { [styles.popover__days_week]: model.isWeekPick })}
          onKeyDown={handleGridKeyDown}
        >
          <div aria-hidden="true" className={styles.popover__weekdays}>
            {model.weekdays.map((name, idx) => (
              <div key={idx} className={styles.popover__weekday}>
                {name}
              </div>
            ))}
          </div>
          {model.rows.map((row, rowIndex) => (
            <div key={row[0]?.key} className={styles.popover__week}>
              {row.map((cell, column) => renderCell(cell, rowIndex * row.length + column, "day"))}
            </div>
          ))}
        </div>
      ) : (
        <div className={styles.popover__units} onKeyDown={handleGridKeyDown}>
          {model.rows.flat().map((cell, index) => renderCell(cell, index, "unit"))}
        </div>
      )}
    </div>
  );
}
