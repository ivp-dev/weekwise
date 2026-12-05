import { THEME_PROPERTIES } from "@weekwise/core";

type Child = Node | string | number | null | undefined | false;
type AttrValue = string | number | boolean | null | undefined;
type Attrs = Record<string, AttrValue | EventListener | Partial<Record<string, string | number>>>;

/** Minimal element factory: `h("div", { class: "a", onclick: fn }, child…)`. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Attrs | null,
  ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);

  for (const [name, value] of Object.entries(attrs ?? {})) {
    if (value == null || value === false) continue;
    if (name === "style" && typeof value === "object") {
      for (const [prop, propValue] of Object.entries(value)) {
        if (propValue != null) element.style.setProperty(prop, String(propValue));
      }
    } else if (name.startsWith("on") && typeof value === "function") {
      element.addEventListener(name.slice(2), value);
    } else if (typeof value === "object" || typeof value === "function") {
      // objects are only meaningful as `style`, functions only as `on*` listeners
      continue;
    } else {
      element.setAttribute(name, value === true ? "" : String(value));
    }
  }

  append(element, children);
  return element;
}

export function append(parent: Element, children: (Child | Child[])[]) {
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    parent.append(child instanceof Node ? child : String(child));
  }
}

const CHEVRON_PATH =
  "M1.77498 2.29504L6.35498 6.87504L10.945 2.29504L12.355 3.70504L6.35498 9.70504L0.35498 3.70504L1.77498 2.29504Z";

export function chevron(className: string): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 13 12");
  svg.setAttribute("width", "13");
  svg.setAttribute("height", "12");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", className);
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", CHEVRON_PATH);
  path.setAttribute("fill", "currentColor");
  svg.append(path);
  return svg;
}

/**
 * Places `popover`, in `document.body`, under `anchor` (above it when there is no room
 * below), centered on it or aligned with its end, and kept inside the window.
 */
export function placePopover(anchor: Element, popover: HTMLElement, align: "center" | "end" = "center") {
  const rect = anchor.getBoundingClientRect();
  const width = popover.offsetWidth;
  const height = popover.offsetHeight;
  const spaceBelow = window.innerHeight - rect.bottom;
  const top = spaceBelow < height + 8 && rect.top > height + 8 ? rect.top - height - 6 : rect.bottom + 6;
  const preferred = align === "end" ? rect.right - width : rect.left + rect.width / 2 - width / 2;
  const left = Math.min(Math.max(preferred, 8), Math.max(window.innerWidth - width - 8, 8));
  popover.style.top = `${top + window.scrollY}px`;
  popover.style.left = `${left + window.scrollX}px`;
}

/**
 * Elements rendered into `document.body` (popover, drag ghost, pointer preview)
 * do not inherit theme variables set on the calendar's container: copy them.
 */
export function inheritTheme(source: Element, target: HTMLElement) {
  const computed = getComputedStyle(source);
  for (const name of THEME_PROPERTIES) {
    const value = computed.getPropertyValue(name).trim();
    if (value) target.style.setProperty(name, value);
  }
}

/**
 * Cursor for the whole page during a drag: `grabbing`, `not-allowed` over a place the
 * event cannot be dropped, `null` when the drag ends. Set on the root element so it
 * holds over the ghost, the toolbar and outside the calendar too.
 */
export function setDragCursor(cursor: "grabbing" | "not-allowed" | null) {
  const root = document.documentElement;
  root.classList.toggle("ww-cursor-grabbing", cursor === "grabbing");
  root.classList.toggle("ww-cursor-not-allowed", cursor === "not-allowed");
}

/** Floating label that follows the pointer during drag, resize and create. */
export function createPointerPreview(themeSource: Element) {
  let element: HTMLElement | null = null;
  return {
    show(x: number, y: number, text: string) {
      if (!element) {
        element = h("span", { class: "ww-pointer-preview", role: "status" });
        inheritTheme(themeSource, element);
        document.body.append(element);
      }
      element.textContent = text;
      element.style.left = `${x + 20}px`;
      element.style.top = `${y + 20}px`;
    },
    hide() {
      element?.remove();
      element = null;
    },
  };
}

// a touch has held and drives a gesture: the page must not scroll or open a menu
let touchHeld = false;

/**
 * Stops the page scrolling under a touch gesture inside `element` once it has held (see
 * `trackPointer`). Set up before any touch: iOS sends the moves of a touch that started without a
 * non-passive `touchmove` listener as not cancelable.
 */
export function blockTouchScroll(element: HTMLElement) {
  element.addEventListener(
    "touchmove",
    (e) => {
      if (touchHeld && e.cancelable) e.preventDefault();
    },
    { passive: false }
  );
  // a long press opens the context menu on Android
  element.addEventListener("contextmenu", (e) => {
    if (touchHeld) e.preventDefault();
  });
}

/** How far a touch may drift while it holds for the `touchDelay` of `trackPointer`, in pixels. */
const TOUCH_HOLD_TOLERANCE = 10;

/** Buzz when a touch hold starts a gesture, in milliseconds. */
const HOLD_VIBRATION = 10;

export type PointerSession = {
  onStart?: (e: PointerEvent) => boolean | void;
  onMove: (e: PointerEvent) => void;
  onEnd: (e: PointerEvent) => void;
  onCancel?: () => void;
};

/**
 * Tracks a pointer gesture from `down`. The gesture only starts once the
 * pointer has moved `threshold` px; returning `false` from `onStart` aborts it.
 * With a `touchDelay`, a touch starts it only after holding still that long, and
 * at once, under the finger: moving earlier leaves the touch to scroll the page
 * (the element needs `blockTouchScroll`). Escape cancels an active gesture.
 * Returns the controls of the tracking.
 */
export function trackPointer(down: PointerEvent, threshold: number, session: PointerSession, touchDelay = 0) {
  const doc = (down.target as Node | null)?.ownerDocument ?? document;
  let started = false;
  let tracking = true;
  let last = down;

  const handleHold = () => {
    holdTimer = null;
    if (session.onStart?.(down) === false) {
      stop();
      return;
    }
    started = true;
    touchHeld = true;
    // the hold has taken: a short buzz where it is supported (not iOS Safari)
    if ("vibrate" in navigator) navigator.vibrate(HOLD_VIBRATION);
    session.onMove(last);
  };

  let holdTimer: ReturnType<typeof setTimeout> | null =
    down.pointerType === "touch" && touchDelay > 0 ? setTimeout(handleHold, touchDelay) : null;

  const stop = () => {
    if (holdTimer !== null) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    touchHeld = false;
    tracking = false;
    doc.removeEventListener("pointermove", handleMove);
    doc.removeEventListener("pointerup", handleUp);
    doc.removeEventListener("pointercancel", handleCancel);
    doc.removeEventListener("keydown", handleKey, true);
  };

  const handleMove = (e: PointerEvent) => {
    if (e.pointerId !== down.pointerId) return;
    last = e;
    if (holdTimer !== null) {
      // moved before the hold: a scroll, not a gesture
      if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > TOUCH_HOLD_TOLERANCE) stop();
      return;
    }
    if (!started) {
      if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < threshold) return;
      if (session.onStart?.(down) === false) {
        stop();
        return;
      }
      started = true;
    }
    e.preventDefault();
    session.onMove(e);
  };

  const handleUp = (e: PointerEvent) => {
    if (e.pointerId !== down.pointerId) return;
    stop();
    if (started) session.onEnd(e);
  };

  const handleCancel = () => {
    stop();
    if (started) session.onCancel?.();
  };

  const handleKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && started) {
      e.stopPropagation();
      handleCancel();
    }
  };

  doc.addEventListener("pointermove", handleMove);
  doc.addEventListener("pointerup", handleUp);
  doc.addEventListener("pointercancel", handleCancel);
  doc.addEventListener("keydown", handleKey, true);

  return {
    abort: handleCancel,
    /** Re-runs `onMove` with the last pointer position (e.g. after auto-scroll). */
    refresh: () => started && session.onMove(last),
    /** The pointer is still followed: a press that never became a gesture ends it too. */
    isTracking: () => tracking,
  };
}

/** Scrolls `container` while the pointer is near its top or bottom edge. */
export function createAutoScroller(container: HTMLElement, onScroll: () => void) {
  let frame = 0;
  let speed = 0;
  const EDGE = 40;
  const MAX_SPEED = 12;

  const tick = () => {
    if (!speed) {
      frame = 0;
      return;
    }
    const before = container.scrollTop;
    container.scrollTop += speed;
    if (container.scrollTop !== before) onScroll();
    frame = requestAnimationFrame(tick);
  };

  return {
    update(clientY: number) {
      const rect = container.getBoundingClientRect();
      if (clientY < rect.top + EDGE) {
        speed = -Math.ceil(((rect.top + EDGE - clientY) / EDGE) * MAX_SPEED);
      } else if (clientY > rect.bottom - EDGE) {
        speed = Math.ceil(((clientY - (rect.bottom - EDGE)) / EDGE) * MAX_SPEED);
      } else {
        speed = 0;
      }
      if (speed && !frame) frame = requestAnimationFrame(tick);
    },
    stop() {
      speed = 0;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}
