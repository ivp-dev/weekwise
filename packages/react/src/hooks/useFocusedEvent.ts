import { useCallback, useMemo, useState } from "react";
import type { FocusEvent, KeyboardEvent } from "react";

import type { EventKey } from "@weekwise/core";

/** The key of the event whose card `target` is, when the card shows its focus ring. */
function focusedCardKey(target: Element): string | undefined {
  if (!target.matches('[role="button"]:focus-visible')) return undefined;
  const card = target.closest<HTMLElement>("[data-key]");
  // the card itself, not a control in its content
  return card && (card === target || card === target.parentElement) ? card.dataset.key : undefined;
}

/**
 * The event focused by the keyboard, by its `data-key`: an event drawn in several parts, across
 * midnight or across weeks, shows its focus ring on each, though the focus is on one of them.
 */
export default function useFocusedEvent() {
  const [focusedEventKey, setFocusedEventKey] = useState<string>();

  const listeners = useMemo(() => {
    return {
      onFocus: (e: FocusEvent) => setFocusedEventKey(focusedCardKey(e.target)),
      onBlur: () => setFocusedEventKey(undefined),
      // a card focused by the pointer shows its ring once a key is pressed
      onKeyUp: (e: KeyboardEvent) => {
        const key = focusedCardKey(e.target as Element);
        if (key !== undefined) setFocusedEventKey(key);
      },
    };
  }, []);

  /** Shows the ring of the focused event: browsers take Alt with an arrow for no use of the keyboard. */
  const showFocus = useCallback((key: EventKey) => setFocusedEventKey(String(key)), []);

  return { focusedEventKey, showFocus, listeners };
}
