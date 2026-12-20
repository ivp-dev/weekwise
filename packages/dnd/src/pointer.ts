import { HOLD_VIBRATION, TOUCH_HOLD_TOLERANCE } from "@weekwise/core";

// a touch has held and drives a gesture: the page must not scroll or open a menu
let touchHeld = false;

/**
 * Stops the page scrolling under a touch gesture inside `element` once it has held (see
 * `trackPointer`), and the context menu a long press opens on Android. Set up before any touch:
 * iOS sends the moves of a touch that started without a non-passive `touchmove` listener as not
 * cancelable. Returns a function that removes the listeners.
 */
export function blockTouchScroll(element: HTMLElement): () => void {
  const handleTouchMove = (e: TouchEvent) => {
    if (touchHeld && e.cancelable) e.preventDefault();
  };
  const handleContextMenu = (e: Event) => {
    if (touchHeld) e.preventDefault();
  };
  element.addEventListener("touchmove", handleTouchMove, { passive: false });
  element.addEventListener("contextmenu", handleContextMenu);
  return () => {
    element.removeEventListener("touchmove", handleTouchMove);
    element.removeEventListener("contextmenu", handleContextMenu);
  };
}

/** What a pointer gesture does as it goes: see `trackPointer`. */
export type PointerGesture = {
  /** The gesture starts, from the press: return `false` to give it up. */
  onStart?: (down: PointerEvent) => boolean | void;
  /** The pointer moved during the gesture; also right after it starts. */
  onMove: (e: PointerEvent) => void;
  /** The pointer was released during the gesture. */
  onEnd: (e: PointerEvent) => void;
  /** The gesture was cancelled: Escape, a cancelled pointer, or `abort()`. */
  onCancel?: () => void;
  /** The pointer is no longer followed, whether a gesture started or not. */
  onStop?: () => void;
};

/** The controls of a pointer that `trackPointer` follows. */
export type PointerTracking = {
  /** Cancels the gesture, or stops following a press that has not become one. */
  abort: () => void;
  /** Runs `onMove` again with the last pointer position, e.g. after the content scrolled. */
  refresh: () => void;
  /** The pointer is still followed: a press that never became a gesture ends it too. */
  isTracking: () => boolean;
};

/**
 * Follows a pointer from its press, `down`. The gesture starts once the pointer has moved
 * `threshold` pixels. With a `touchDelay`, a touch starts it only after holding still that long,
 * at once, under the finger, with a short buzz where the device can: moving earlier leaves the
 * touch to scroll the page (the element needs `blockTouchScroll`). Escape cancels a started
 * gesture.
 */
export function trackPointer(
  down: PointerEvent,
  threshold: number,
  gesture: PointerGesture,
  touchDelay = 0
): PointerTracking {
  const doc = (down.target as Node | null)?.ownerDocument ?? document;
  let started = false;
  let tracking = true;
  let last = down;

  const begin = () => {
    if (gesture.onStart?.(down) === false) {
      stop();
      return false;
    }
    started = true;
    return true;
  };

  const handleHold = () => {
    holdTimer = null;
    if (!begin()) return;
    touchHeld = true;
    // the hold has taken (no vibration in iOS Safari)
    if ("vibrate" in navigator) navigator.vibrate(HOLD_VIBRATION);
    gesture.onMove(last);
  };

  let holdTimer: ReturnType<typeof setTimeout> | null =
    down.pointerType === "touch" && touchDelay > 0 ? setTimeout(handleHold, touchDelay) : null;

  function stop() {
    if (!tracking) return;
    if (holdTimer !== null) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    touchHeld = false;
    tracking = false;
    doc.removeEventListener("pointermove", handleMove);
    doc.removeEventListener("pointerup", handleUp);
    doc.removeEventListener("pointercancel", handlePointerCancel);
    doc.removeEventListener("keydown", handleKey, true);
    gesture.onStop?.();
  }

  function handleMove(e: PointerEvent) {
    if (e.pointerId !== down.pointerId) return;
    last = e;
    if (holdTimer !== null) {
      // moved before the hold: a scroll, not a gesture
      if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > TOUCH_HOLD_TOLERANCE) stop();
      return;
    }
    if (!started) {
      if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < threshold) return;
      if (!begin()) return;
    }
    // no text selection while the gesture goes on
    e.preventDefault();
    gesture.onMove(e);
  }

  function handleUp(e: PointerEvent) {
    if (e.pointerId !== down.pointerId) return;
    stop();
    if (started) gesture.onEnd(e);
  }

  // another pointer's cancel, as a second finger's pan, is not this gesture's
  function handlePointerCancel(e: PointerEvent) {
    if (e.pointerId === down.pointerId) handleCancel();
  }

  function handleCancel() {
    // once: an abort after the gesture ended cancels nothing
    const active = tracking && started;
    stop();
    if (active) gesture.onCancel?.();
  }

  function handleKey(e: KeyboardEvent) {
    if (e.key === "Escape" && started) {
      e.stopPropagation();
      handleCancel();
    }
  }

  doc.addEventListener("pointermove", handleMove);
  doc.addEventListener("pointerup", handleUp);
  doc.addEventListener("pointercancel", handlePointerCancel);
  doc.addEventListener("keydown", handleKey, true);

  return {
    abort: handleCancel,
    refresh: () => {
      if (started) gesture.onMove(last);
    },
    isTracking: () => tracking,
  };
}
