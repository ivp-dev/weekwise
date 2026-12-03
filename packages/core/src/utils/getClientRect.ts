import type { ClientRect } from "../types";

export default function getClientRect(element: Element) {
  const rect: ClientRect = element.getBoundingClientRect();

  const { top, left, width, height, bottom, right } = rect;

  return {
    top,
    left,
    width,
    height,
    bottom,
    right,
  };
}
