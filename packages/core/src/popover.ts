const TABBABLE = "button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex]";

/** The elements in `root` the Tab key stops at. */
export const getTabbables = (root: Element) =>
  [...root.querySelectorAll<HTMLElement>(TABBABLE)].filter((element) => element.tabIndex >= 0);

/** The part of a `keydown` event the popover reads: a DOM event and React's both have it. */
export interface PopoverKeyEvent {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  preventDefault(): void;
}

/**
 * Tab between a button and the popover it opened. The popover is drawn at the end of the page, above
 * everything; Tab goes through it as if it stood right after its button: from the button into it, and
 * out of it past the button or back to it. Nothing is trapped: whether the focus leaves both, so that
 * the popover is to close.
 */
export function movePopoverFocus(e: PopoverKeyEvent, toggle: HTMLElement, popover: HTMLElement): boolean {
  // with Alt too: Safari's Tab through every control, whose plain one passes over the buttons
  if (e.key !== "Tab" || e.ctrlKey || e.metaKey) return false;
  const stops = [toggle, ...getTabbables(popover)];
  const index = stops.findIndex((stop) => stop === toggle.ownerDocument.activeElement);
  // on what is no stop (the picker's text pressed by the pointer): in from the button
  const next = stops[Math.max(index, 0) + (e.shiftKey ? -1 : 1)];
  if (next) {
    e.preventDefault();
    next.focus({ preventScroll: true });
    return next === toggle;
  }
  // the browser goes on from the button, to what is after it or before
  toggle.focus({ preventScroll: true });
  return true;
}
