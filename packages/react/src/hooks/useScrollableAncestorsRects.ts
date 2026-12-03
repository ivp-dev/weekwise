import { useReducer } from "react";

import { useIsomorphicLayoutEffect, useResizeObserver } from "../hooks";
import type { ClientRect } from "@weekwise/core";

import { getClientRect, Rect } from "@weekwise/core";
import { getWindow } from "@weekwise/core";

const defaultValue: ClientRect[] = [];

export default function useScrollableAncestorsRects(
  elements: Element[],
  measure = getClientRect
): ClientRect[] {
  const [rects, measureRects] = useReducer(reducer, defaultValue);
  const resizeObserver = useResizeObserver(measureRects);

  if (elements.length > 0 && rects === defaultValue) {
    measureRects();
  }

  useIsomorphicLayoutEffect(() => {
    if (elements.length) {
      elements.forEach((element) => resizeObserver?.observe(element));
    } else {
      resizeObserver?.disconnect();
      measureRects();
    }
  }, [elements, resizeObserver]);

  return rects;

  function reducer(): ClientRect[] {
    if (!elements.length) {
      return defaultValue;
    }

    return elements.map((element) => {
      if (element === document.scrollingElement) {
        const window = getWindow(element);
        const width = window.innerWidth;
        const height = window.innerHeight;

        return {
          top: 0,
          left: 0,
          right: width,
          bottom: height,
          width,
          height,
        };
      }

      return new Rect(measure(element), element);
    });
  }
}
