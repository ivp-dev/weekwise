import type { CalendarDate } from "@weekwise/core";
import { cx } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import DatePicker from "../date-navigator/DatePicker";

import styles from "./CalendarDatePicker.module.css";

export type CalendarDatePickerProps = {
  /** Smaller, its title before the arrows: e.g. for a column beside the calendar. Defaults to `false`. */
  compact?: boolean;
  className?: string;
  /** A date was picked, after the calendar moved there: e.g. to close your drawer. */
  onPick?: () => void;
};

/** Always open: Escape has nothing to close. */
const noop = () => {};

/**
 * The calendar's date picker, always open: days, months or years, as the calendar's view; it shows
 * the period the calendar shows and follows it, and a pick moves the calendar there. For your own
 * place, e.g. a column beside the calendar or a drawer, from `renderDateNavigator`.
 */
export default function CalendarDatePicker({ compact = false, className, onPick }: CalendarDatePickerProps) {
  const { view, changeViewValue } = useCalendarContext();

  // the day itself, not its period's first: it stays selected in the other views
  const handleCommit = (date: CalendarDate) => {
    changeViewValue(date, view);
    onPick?.();
  };

  return (
    <div className={cx(className, styles.root)}>
      <DatePicker compact={compact} follow autoFocus={false} onCommit={handleCommit} onClose={noop} />
    </div>
  );
}
