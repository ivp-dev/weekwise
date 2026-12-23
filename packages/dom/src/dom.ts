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
 * Index of the element under a point, or of the nearest one; -1 without elements. Without `y` only
 * the horizontal distance counts: the columns of a timeline.
 */
export function nearestIndex(elements: readonly Element[], x: number, y?: number): number {
  let best = -1;
  let bestDistance = Infinity;
  elements.forEach((element, idx) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    const dx = Math.max(left - x, x - right, 0);
    const dy = y === undefined ? 0 : Math.max(top - y, y - bottom, 0);
    const distance = Math.hypot(dx, dy);
    if (distance < bestDistance) {
      best = idx;
      bestDistance = distance;
    }
  });
  return best;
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

const DRAG_CURSORS = ["grabbing", "not-allowed", "ew-resize", "ns-resize"] as const;

/**
 * Cursor for the whole page during a drag or a resize: `not-allowed` over a place the event
 * cannot go, `null` when it ends. Set on the root element so it holds over the ghost, the
 * toolbar and outside the calendar too, and off the edge being dragged, which goes by steps.
 */
export function setDragCursor(cursor: (typeof DRAG_CURSORS)[number] | null) {
  for (const name of DRAG_CURSORS) document.documentElement.classList.toggle(`ww-cursor-${name}`, cursor === name);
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

// the pointer gestures of drag and drop: the same touch hold, threshold, Escape and auto-scroll
// in both packages
export { blockTouchScroll, createAutoScroller, trackPointer } from "@weekwise/dnd";
