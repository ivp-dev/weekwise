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
import { cx, getViewHeading } from "@weekwise/core";

import DatePicker from "./DatePicker";
import styles from "./DateNavigator.module.css";

export type DateNavigatorProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  renderHeading?: (date: CalendarDate, view: CalendarView) => ReactNode;
};

/** The toolbar heading: a button that opens the date picker at the calendar view's level. */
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

  // `focus`: opened from the keyboard, the picker's grid takes the focus
  const [open, setOpen] = useState<{ focus: boolean } | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { addGlobalListener, removeGlobalListener } = useGlobalListeners();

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

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      const isInside = rootRef.current?.contains(target) || refs.floating.current?.contains(target);
      if (!isInside) {
        setOpen(null);
      }
    };

    addGlobalListener(document, "pointerdown", handlePointerDown);
    return () => removeGlobalListener(document, "pointerdown", handlePointerDown);
  }, [addGlobalListener, open, refs.floating, removeGlobalListener]);

  const heading = useMemo(
    () => (renderHeading ? renderHeading(viewValue, view) : getViewHeading(dateUtils, view, viewValue, startWeek)),
    [dateUtils, renderHeading, startWeek, view, viewValue]
  );

  const handleToggleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    // the picker mounts anew, on the period shown
    setOpen(open ? null : { focus: false });
  };

  const handleToggleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event);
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

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        type={type}
        aria-label={messages.chooseDate}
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
          >
            <DatePicker autoFocus={open.focus} onCommit={handleCommit} onClose={() => close(true)} />
          </div>
        </Portal>
      )}
    </div>
  );
}
