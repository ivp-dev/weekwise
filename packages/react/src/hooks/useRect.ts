import { useReducer } from "react";

import { useIsomorphicLayoutEffect, useResizeObserver } from "../hooks";
import type { ClientRect } from "@weekwise/core";
import { shallowEqual } from "@weekwise/core";

import { getClientRect, isHTMLElement } from "@weekwise/core";
import { useMutationObserver } from "./useMutationObserver";

export default function useRect(
  element: HTMLElement | null,
  measure: (element: HTMLElement) => ClientRect = getClientRect,
  fallbackRect?: ClientRect | null
) {
  const [rect, measureRect] = useReducer(reducer, null);

  const mutationObserver = useMutationObserver((records) => {
    if (!element) {
      return;
    }

    for (const record of records) {
      const { type, target } = record;

      if (type === "childList" && isHTMLElement(target) && target.contains(element)) {
        measureRect();
        break;
      }
    }
  });

  const resizeObserver = useResizeObserver(measureRect);

  useIsomorphicLayoutEffect(() => {
    measureRect();

    if (element) {
      resizeObserver?.observe(element);
      mutationObserver?.observe(document.body, { childList: true, subtree: true });
    } else {
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    }
  }, [element, mutationObserver, resizeObserver]);

  return rect;

  function reducer(currentRect: ClientRect | null) {
    if (!element) {
      return null;
    }

    if (element.isConnected === false) {
      // Fallback to last rect we measured if the element is
      // no longer connected to the DOM.
      return currentRect ?? fallbackRect ?? null;
    }

    const newRect = measure(element);

    if (shallowEqual(newRect, currentRect)) {
      return currentRect;
    }

    return newRect;
  }
}
