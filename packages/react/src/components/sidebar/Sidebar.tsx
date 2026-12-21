import type { CalendarDate } from "@weekwise/core";
import { cx } from "@weekwise/core";
import { useMemo, useRef } from "react";
import type { KeyboardEvent } from "react";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useMessages } from "../../date-localization";
import { useEventCallback, useIsomorphicLayoutEffect } from "../../hooks";
import CrossIcon from "../../icons/cross";
import type { SidebarActions, SidebarOptions } from "../../sidebar/types";
import { DatePicker } from "../date-navigator";

import styles from "./Sidebar.module.css";

/**
 * The sidebar: the user's header, a month to pick a date in, the user's content. Static, it stays
 * beside the calendar; `offcanvas`, it slides in over the calendar from the toolbar's button and
 * closes on Escape, on the shade and when a date is picked.
 */
export default function Sidebar({ options }: { options: SidebarOptions }) {
  const { sidebar, view, changeViewValue } = useCalendarContext();
  const messages = useMessages();
  const rootRef = useRef<HTMLElement | null>(null);
  const offcanvas = options.mode === "offcanvas";
  const open = sidebar?.open ?? false;

  const close = useEventCallback(() => sidebar?.setOpen(false));
  const actions = useMemo<SidebarActions>(() => ({ close }), [close]);

  // hidden: out of the tab order and of the accessibility tree; shown, it takes the focus. Set on
  // the element, as React 18 does not know `inert`.
  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !offcanvas) return;
    root.toggleAttribute("inert", !open);
    if (open) root.focus({ preventScroll: true });
    // closed from inside: the focus goes back to the button that opened it
    else if (root.contains(root.ownerDocument.activeElement))
      sidebar?.toggleRef.current?.focus({ preventScroll: true });
  }, [offcanvas, open]);

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (offcanvas && event.key === "Escape") {
      event.preventDefault();
      close();
    }
  };

  const handleCommit = (date: CalendarDate) => {
    // the day itself, not its period's first: it stays selected in the other views
    changeViewValue(date, view);
    if (offcanvas) close();
  };

  const header = options.renderHeader?.(actions);
  const content = options.renderContent?.(actions);

  return (
    <>
      <aside
        ref={rootRef}
        id={sidebar?.id}
        aria-label={messages.sidebar}
        tabIndex={offcanvas ? -1 : undefined}
        onKeyDown={handleKeyDown}
        className={cx(styles.root, {
          [styles.root_static]: !offcanvas,
          [styles.root_offcanvas]: offcanvas,
          [styles.root_open]: offcanvas && open,
        })}
      >
        {offcanvas && (
          <button type="button" aria-label={messages.closeSidebar} className={styles.root__close} onClick={close}>
            <CrossIcon aria-hidden="true" />
          </button>
        )}
        {header != null && header !== false && <div className={styles.root__header}>{header}</div>}
        {options.datePicker !== false && (
          <div className={styles.root__picker}>
            <DatePicker compact follow level="days" autoFocus={false} onCommit={handleCommit} onClose={close} />
          </div>
        )}
        {content != null && content !== false && <div className={styles.root__content}>{content}</div>}
      </aside>
      {offcanvas && (
        <div aria-hidden="true" className={cx(styles.backdrop, { [styles.backdrop_open]: open })} onClick={close} />
      )}
    </>
  );
}
