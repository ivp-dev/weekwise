import { useEffect, useMemo, useRef } from "react";

import { getScrollableAncestors } from "@weekwise/core";

const defaultValue: Element[] = [];

export function useScrollableAncestors(node: HTMLElement | null, limit?: number) {
  const previousNode = useRef(node);

  const ancestors = useMemo<Element[]>(
    () => {
      if (!node) {
        return defaultValue;
      }

      return getScrollableAncestors(node, limit);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [node, limit]
  );

  useEffect(() => {
    previousNode.current = node;
  }, [node]);

  return ancestors;
}