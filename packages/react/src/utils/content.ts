import { createElement, Fragment, isValidElement } from "react";
import type { ReactNode } from "react";

import { EVENT_CARD_CLASS } from "@weekwise/core";

/** Whether content renders anything: not nothing, `false` or empty text. */
export function hasContent(content: ReactNode): boolean {
  return content !== undefined && content !== null && content !== false && content !== "";
}

/** The card of an event: the page's element, or the calendar's own card around text. */
export function toEventCard(content: ReactNode): ReactNode {
  // a fragment has no box to be the card
  if (isValidElement(content) && content.type !== Fragment) return content;
  return createElement("div", { className: EVENT_CARD_CLASS }, content);
}
