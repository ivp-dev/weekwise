import type { Coordinates } from "../types";

import defaultCoordinates from "./defaultCoordinates";
import {
  getScrollCoordinates,
  getScrollXCoordinate,
  getScrollYCoordinate,
} from "./getScrollCoordinates";

export function getScrollOffsets(scrollableAncestors: Element[]): Coordinates {
  return scrollableAncestors.reduce<Coordinates>((acc, node) => {
    const scroll = getScrollCoordinates(node);
    scroll.x += acc.x;
    scroll.y += acc.y;
    return scroll;
  }, defaultCoordinates);
}

export function getScrollXOffset(scrollableAncestors: Element[]): number {
  return scrollableAncestors.reduce<number>((acc, node) => {
    return acc + getScrollXCoordinate(node);
  }, 0);
}

export function getScrollYOffset(scrollableAncestors: Element[]): number {
  return scrollableAncestors.reduce<number>((acc, node) => {
    return acc + getScrollYCoordinate(node);
  }, 0);
}
