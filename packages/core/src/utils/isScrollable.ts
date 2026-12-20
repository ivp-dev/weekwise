import { isString } from "./isString";

import getWindow from "./getWindow";

export function isScrollable(
  element: HTMLElement,
  computedStyle: CSSStyleDeclaration = getWindow(element).getComputedStyle(element)
): boolean {
  const overflowRegex = /(auto|scroll|overlay)/;
  const properties = ["overflow", "overflowX", "overflowY"];

  return properties.some((property) => {
    const value = computedStyle[property as keyof CSSStyleDeclaration];

    return isString(value) ? overflowRegex.test(value) : false;
  });
}
