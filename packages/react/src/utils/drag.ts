import type { DropItem, TextDropItem } from "@weekwise/dnd";

/** The dropped items that hold text of `type`, e.g. the calendar's own event. */
export const textItemsOf = (items: readonly DropItem[], type: string) =>
  items.filter((item): item is TextDropItem => item.kind === "text" && item.types.has(type) && "getText" in item);
