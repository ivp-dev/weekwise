import { startTransition, useState } from "react";

import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";

import type { ScrollbarMeasurements } from "./useScrollBarSize.types";

function buildUseScrollbarSizeHook() {
  let element: HTMLElement | null = null;
  let count = 0;

  const elementFabric = (resizeCallback: () => void) => {
    count += 1;
    if (element === null) {
      // element was not created yet -- initialize
      element = document.createElement("div");
      element.style.width = "99px";
      element.style.height = "99px";
      element.style.overflow = "scroll";
      element.style.position = "absolute";
      element.style.top = "-9999px";
      element.setAttribute("aria-hidden", "true");
      element.setAttribute("role", "presentation");

      document.body.appendChild(element);
      window.addEventListener("resize", resizeCallback);
    }
    return {
      element,
      cleanup: () => {
        if (element && --count <= 0) {
          document.body.removeChild(element);
          window.removeEventListener("resize", resizeCallback);
          element = null;
          count = 0;
        }
      },
    };
  };

  return function (): ScrollbarMeasurements {
    const [dimensions, setDimensions] = useState({ height: 0, width: 0 });

    // initialize resize event handler and state when mounted
    useIsomorphicLayoutEffect(() => {
      const updateState = () => {
        const scrollbarHeight = element.offsetHeight - element.clientHeight;
        const scrollbarWidth = element.offsetWidth - element.clientWidth;

        startTransition(() => {
          setDimensions((currentDimensions) => {
            const { height, width } = currentDimensions;
            return height !== scrollbarHeight || width !== scrollbarWidth
              ? { height: scrollbarHeight, width: scrollbarWidth }
              : currentDimensions;
          });
        });
      };

      const { element, cleanup } = elementFabric(updateState);

      // initialize
      updateState();

      // cleanup
      return cleanup;
    }, []);

    return dimensions;
  };
}

export const useScrollBarSize = buildUseScrollbarSizeHook();
