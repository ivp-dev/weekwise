import getWindow from "./getWindow";

export function isNode(node: unknown): node is Node {
  return !!node && typeof node === "object" && "nodeType" in node;
}

export function isDocument(node: Node): node is Document {
  const { Document } = getWindow(node);

  return node instanceof Document;
}

export function isWindow(element: unknown): element is typeof window {
  const elementString = Object.prototype.toString.call(element);
  return elementString === "[object Window]" || elementString === "[object global]";
}

export function isHTMLElement(element: Node | Window): element is HTMLElement {
  if (isWindow(element)) {
    return false;
  }

  return element instanceof getWindow(element).HTMLElement;
}
