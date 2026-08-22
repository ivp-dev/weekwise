import { getOwnerDocument } from "./getOwnerDocument";
import { isDocument, isHTMLElement, isNode, isWindow } from "./typeGuardes";

export default function getScrollableElement(element: EventTarget | null) {
  if (!element) {
    return null;
  }
  if (isWindow(element)) {
    return element;
  }

  if (!isNode(element)) {
    return null;
  }

  if (isDocument(element) || element === getOwnerDocument(element).scrollingElement) {
    return window;
  }

  if (isHTMLElement(element)) {
    return element;
  }

  return null;
}
