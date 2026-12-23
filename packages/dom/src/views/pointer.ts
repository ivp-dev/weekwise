import { EVENT_SLOT_ATTRIBUTE } from "@weekwise/core";
import type { PointerTracking } from "@weekwise/dnd";

import { createAutoScroller, trackPointer } from "../dom";
import type { ViewContext } from "./context";

/** A view's own pointer gesture (a resize, a new event), one at a time: it does not outlive the render. */
export function createGestureSession(ctx: ViewContext) {
  let tracking: PointerTracking | null = null;
  ctx.onCleanup(() => tracking?.abort());
  const isTracking = () => tracking?.isTracking() ?? false;

  return {
    isTracking,
    /** Whether a press may start a gesture: of the main button, with none in progress. */
    accepts: (down: PointerEvent) => down.button === 0 && !ctx.disabled && !isTracking(),
    /** Follows the pointer from its press (see `trackPointer`). */
    start(...press: Parameters<typeof trackPointer>) {
      tracking = trackPointer(...press);
    },
    /** The content moved under the pointer: the gesture goes on from what is there now. */
    refresh() {
      if (isTracking()) tracking?.refresh();
    },
  };
}

/** Scrolls `container` while the pointer of a gesture or a drag is held near its edges. */
export function createEdgeScroller(ctx: ViewContext, container: HTMLElement, onScroll?: () => void) {
  const { update, stop } = createAutoScroller({ onScroll });
  ctx.onCleanup(stop);
  return {
    update: (x: number, y: number) => update({ pointer: { x, y }, containers: [container] }),
    stop,
  };
}

/**
 * The bar a gesture or a drag started on. A touch sends all its events to the element it started
 * on, and they reach the page only while that element is in it: the bars drawn meanwhile leave this
 * one in place, hidden, until the gesture ends.
 */
export function createHeldBar() {
  let held: HTMLElement | null = null;
  return {
    hold(element: HTMLElement) {
      held = element;
    },
    /** Takes away the bars drawn before, to draw them anew. */
    clear(bars: Iterable<HTMLElement>) {
      for (const bar of bars) {
        if (bar !== held) {
          bar.remove();
          continue;
        }
        bar.style.display = "none";
        bar.removeAttribute("data-key");
        bar.removeAttribute(EVENT_SLOT_ATTRIBUTE);
      }
    },
    release() {
      // not redrawn meanwhile, it is still the event's bar
      if (held && !held.hasAttribute("data-key")) held.remove();
      held = null;
    },
  };
}
