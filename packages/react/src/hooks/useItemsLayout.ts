import { useEffect, type RefObject } from "react";

import { getClientRect, Rect } from "@weekwise/core";

import useRefWithInit from "./useRefWithInit";

/** An item's box from the container's top left corner: it scrolls with the container. */
interface ItemBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface ItemsLayout {
  /**
   * Measures the container and its items for a gesture, and again whenever the container
   * changes size, until {@link ItemsLayout.release}. `false` without a container.
   */
  measure: () => boolean;
  /** Ends the gesture: the measurements stop following the container's size. */
  release: () => void;
  /**
   * The container's box where it is now: it follows the scroll of the container's scrollable
   * ancestors without measuring again. `null` before {@link ItemsLayout.measure}.
   */
  container: () => Rect | null;
  /**
   * Index of the item under the point, or of the nearest one; `-1` without items. With
   * `axis: "x"` only the horizontal distance counts (columns as tall as the container).
   */
  nearestIndex: (x: number, y: number, axis?: "x" | "xy") => number;
}

/**
 * Where a container and the items in it (day columns, day cells) are during a pointer gesture,
 * measured once at its start instead of on every move. The items scroll with the container, so
 * their boxes are kept from its corner and only the container follows the scroll.
 */
export default function useItemsLayout(
  containerRef: RefObject<HTMLElement | null>,
  /** The items by index, e.g. from `useRefList`; an unmounted one is `null`. */
  itemsRef: ItemsRef
): ItemsLayout {
  const layout = useRefWithInit(createItemsLayout, { containerRef, itemsRef }).current;
  // a gesture cut short by unmounting stops observing the container
  useEffect(() => layout.release, [layout]);
  return layout;
}

type ItemsRef = { readonly current: readonly (HTMLElement | null)[] };

interface ItemsLayoutSources {
  containerRef: RefObject<HTMLElement | null>;
  itemsRef: ItemsRef;
}

function createItemsLayout({ containerRef, itemsRef }: ItemsLayoutSources): ItemsLayout {
  let container: Rect | null = null;
  let items: (ItemBox | null)[] = [];
  // a container that changes size (a window resized, a phone turned) moves its items: measure again
  let resizeObserver: ResizeObserver | null = null;

  function take() {
    const element = containerRef.current;
    if (!element) return false;

    const rect = new Rect(getClientRect(element), element);
    container = rect;
    items = itemsRef.current.map((item) => {
      if (!item) return null;
      const { left, top, right, bottom } = item.getBoundingClientRect();
      return { left: left - rect.left, top: top - rect.top, right: right - rect.left, bottom: bottom - rect.top };
    });
    return true;
  }

  return {
    measure() {
      if (!take()) return false;
      if (typeof ResizeObserver !== "undefined" && containerRef.current) {
        resizeObserver ??= new ResizeObserver(() => {
          if (container) take();
        });
        resizeObserver.observe(containerRef.current);
      }
      return true;
    },
    release() {
      resizeObserver?.disconnect();
      container = null;
      items = [];
    },
    container: () => container,
    nearestIndex(x, y, axis = "xy") {
      if (!container) return -1;

      const left = x - container.left;
      const top = y - container.top;
      let best = -1;
      let bestDistance = Infinity;

      items.forEach((box, index) => {
        if (!box) return;
        const dx = left < box.left ? box.left - left : left >= box.right ? left - box.right : 0;
        const dy = axis === "x" ? 0 : top < box.top ? box.top - top : top >= box.bottom ? top - box.bottom : 0;
        const distance = Math.hypot(dx, dy);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = index;
        }
      });

      return best;
    },
  };
}
