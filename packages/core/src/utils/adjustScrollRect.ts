import type { ClientRect, Coordinates } from "../types";

export default function adjustScrollRect(rect: ClientRect | null, coordinates: Coordinates) {
  if (!rect) return null;

  return {
    ...rect,
    top: rect.top + coordinates.y,
    left: rect.left + coordinates.x,
  };
}
