import { useMemo } from "react";

import { getScrollableAncestors } from "@weekwise/core";

const defaultValue: Element[] = [];

export function useScrollableAncestors(node: HTMLElement | null, limit?: number) {
  return useMemo<Element[]>(() => (node ? getScrollableAncestors(node, limit) : defaultValue), [node, limit]);
}
