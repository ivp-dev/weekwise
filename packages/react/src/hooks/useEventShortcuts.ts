import type { KeyboardEvent, MouseEvent } from "react";

import type { ColumnResource, EventKey } from "@weekwise/core";

import { useCalendarContext } from "../contexts/CalendarContext";

import useEventCallback from "./useEventCallback";

/**
 * Opening, deleting, moving and resizing an event from its card, as in @weekwise/dom: a double
 * click or Enter calls `onEventEdit`, Delete or Backspace `onEventDelete`, Alt with an arrow moves
 * the event and with Shift its end (see `useKeyboardEditing`). A disabled calendar does none.
 *
 * `onKeyDown` goes on the card's focusable element: keys pressed in a control inside it are
 * the control's. `resource` is that of the column the card is in, if the view has them.
 */
export default function useEventShortcuts(key: EventKey, resource?: ColumnResource) {
  const { disabled, onEventEdit, onEventDelete, onEventKey } = useCalendarContext();

  const onDoubleClick = useEventCallback((e: MouseEvent) => {
    // not the day's double click, which creates an event
    e.stopPropagation();
    if (!disabled) onEventEdit(key);
  });

  const onKeyDown = useEventCallback((e: KeyboardEvent) => {
    if (disabled || e.target !== e.currentTarget) return;
    if (onEventKey(key, e, resource)) return;
    if (e.key === "Enter") {
      e.preventDefault();
      onEventEdit(key);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      onEventDelete(key);
    }
  });

  return { onDoubleClick, onKeyDown };
}
