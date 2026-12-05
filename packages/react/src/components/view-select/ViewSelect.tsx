import { autoUpdate, flip, offset, shift, useFloating } from "@floating-ui/react-dom";
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";

import { cx } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useMessages } from "../../date-localization";
import { useGlobalListeners } from "../../hooks";
import ChevronIcon from "../../icons/chevron";
import Portal from "../../portal";
import type { CalendarView } from "../../Calendar.types";

import styles from "./ViewSelect.module.css";

const VIEWS: readonly CalendarView[] = ["day", "week", "month"];

export type ViewSelectProps = { className?: string };

/**
 * The view (day, week, month) as one button with a list: the view tabs of a calendar too
 * narrow for them.
 */
export default function ViewSelect({ className }: ViewSelectProps) {
  const { view, changeView } = useCalendarContext();
  const messages = useMessages();
  const { addGlobalListener, removeGlobalListener } = useGlobalListeners();
  const id = useId();

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(view);
  const optionRefs = useRef(new Map<CalendarView, HTMLDivElement>());

  const { refs, floatingStyles } = useFloating({
    placement: "bottom-end",
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  });

  const close = (returnFocus: boolean) => {
    setOpen(false);
    const reference = refs.reference.current;
    if (returnFocus && reference instanceof HTMLElement) reference.focus();
  };

  const openList = (focused: CalendarView = view) => {
    setActive(focused);
    setOpen(true);
  };

  const select = (next: CalendarView) => {
    close(true);
    changeView(next);
  };

  // the active option has the focus while the list is open
  useEffect(() => {
    if (open) optionRefs.current.get(active)?.focus();
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      const reference = refs.reference.current;
      const inside =
        (reference instanceof Node && reference.contains(target)) || refs.floating.current?.contains(target);
      if (!inside) setOpen(false);
    };
    addGlobalListener(document, "pointerdown", handlePointerDown);
    return () => removeGlobalListener(document, "pointerdown", handlePointerDown);
  }, [addGlobalListener, open, refs.floating, refs.reference, removeGlobalListener]);

  const handleToggleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openList();
    }
  };

  const handleListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = VIEWS.indexOf(active);
    const moveTo = (next: number) => {
      event.preventDefault();
      setActive(VIEWS[(next + VIEWS.length) % VIEWS.length] ?? active);
    };

    switch (event.key) {
      case "ArrowDown":
        return moveTo(index + 1);
      case "ArrowUp":
        return moveTo(index - 1);
      case "Home":
        return moveTo(0);
      case "End":
        return moveTo(VIEWS.length - 1);
      case "Enter":
      case " ":
        event.preventDefault();
        return select(active);
      case "Escape":
        event.preventDefault();
        return close(true);
      case "Tab":
        return close(false);
    }
  };

  const listId = `${id}-list`;

  return (
    <>
      <button
        ref={refs.setReference}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${messages.chooseView}: ${messages[view]}`}
        className={cx(className, styles.root)}
        onClick={() => (open ? close(false) : openList())}
        onKeyDown={handleToggleKeyDown}
      >
        {messages[view]}
        <ChevronIcon aria-hidden="true" className={cx(styles.root__icon, { [styles.root__icon_open]: open })} />
      </button>

      {open && (
        <Portal>
          <div
            ref={refs.setFloating}
            id={listId}
            role="listbox"
            aria-label={messages.chooseView}
            style={floatingStyles}
            className={styles.list}
            onKeyDown={handleListKeyDown}
          >
            {VIEWS.map((option) => (
              <div
                key={option}
                ref={(element) => {
                  if (element) optionRefs.current.set(option, element);
                  else optionRefs.current.delete(option);
                }}
                id={`${id}-${option}`}
                role="option"
                tabIndex={-1}
                aria-selected={option === view}
                className={cx(styles.list__option, { [styles.list__option_active]: option === active })}
                onClick={() => select(option)}
                onPointerMove={() => setActive(option)}
              >
                {messages[option]}
                {option === view && (
                  <svg aria-hidden="true" className={styles.list__check} viewBox="0 0 16 16" width="14" height="14">
                    <path
                      d="M3 8.5 6.5 12 13 4.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </div>
            ))}
          </div>
        </Portal>
      )}
    </>
  );
}
