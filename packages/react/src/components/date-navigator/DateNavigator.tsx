import type { CalendarDate } from "@weekwise/core";
import { autoUpdate, flip, offset, shift, useFloating } from "@floating-ui/react-dom";
import { useMemo, useRef, useState } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

import { useCalendarDateUtils, useMessages } from "../../date-localization";
import { usePointerDownOutside } from "../../hooks";
import ChevronIcon from "../../icons/chevron";
import { useCalendarContext } from "../../contexts/CalendarContext";
import type { CalendarView } from "../../Calendar.types";
import Portal from "../../portal";
import { cx, getViewHeading, movePopoverFocus } from "@weekwise/core";

import DatePicker from "./DatePicker";
import styles from "./DateNavigator.module.css";

export type DateNavigatorProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  renderHeading?: (date: CalendarDate, view: CalendarView) => ReactNode;
  /**
   * Opens the date picker in a popover. `false`: the heading alone, e.g. with the date picker in a
   * column of yours (`DatePicker`). Defaults to `true`.
   */
  picker?: boolean;
};

/**
 * The toolbar heading: a button that opens the date picker at the calendar view's level, or the
 * heading alone (`picker={false}`).
 */
export default function DateNavigator({
  renderHeading,
  picker = true,
  type = "button",
  onClick,
  onKeyDown,
  className,
  ...buttonProps
}: DateNavigatorProps) {
  const { view, viewValue, changeViewValue, startWeek, shownDays } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const messages = useMessages();

  // `focus`: opened from the keyboard, the picker's grid takes the focus
  const [open, setOpen] = useState<{ focus: boolean } | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const { refs, floatingStyles } = useFloating({
    placement: "bottom",
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  });

  const close = (returnFocus: boolean) => {
    setOpen(null);
    const reference = refs.reference.current;
    if (returnFocus && reference instanceof HTMLElement) reference.focus({ preventScroll: true });
  };

  usePointerDownOutside(
    Boolean(open),
    () => [rootRef.current, refs.floating.current],
    () => setOpen(null)
  );

  const period = useMemo(
    () => getViewHeading(dateUtils, view, viewValue, startWeek, shownDays),
    [dateUtils, shownDays, startWeek, view, viewValue]
  );
  const heading = renderHeading ? renderHeading(viewValue, view) : period;

  const handleToggleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    // the picker mounts anew, on the period shown
    setOpen(open ? null : { focus: false });
  };

  const handleTab = (event: React.KeyboardEvent) => {
    const toggle = refs.reference.current;
    const popover = refs.floating.current;
    if (toggle instanceof HTMLElement && popover && movePopoverFocus(event, toggle, popover)) setOpen(null);
  };

  const handleToggleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event);
    handleTab(event);
    if (event.key === "Escape") {
      setOpen(null);
    } else if (event.key === "ArrowDown" && !open) {
      // into the grid, as from a combobox
      event.preventDefault();
      setOpen({ focus: true });
    }
  };

  const handleCommit = (date: CalendarDate) => {
    close(true);
    // the day itself, not its period's first: it stays selected in the other views
    changeViewValue(date, view);
  };

  if (!picker) {
    return (
      <div className={styles.root}>
        <span className={cx(className, styles.root__toggle, styles.root__toggle_static)}>
          <span className={styles.root__toggleLabel}>{heading}</span>
        </span>
      </div>
    );
  }

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        type={type}
        aria-label={`${messages.chooseDate}: ${typeof heading === "string" ? heading : period}`}
        aria-expanded={Boolean(open)}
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
            onKeyDown={handleTab}
          >
            <DatePicker autoFocus={open.focus} onCommit={handleCommit} onClose={() => close(true)} />
          </div>
        </Portal>
      )}
    </div>
  );
}
