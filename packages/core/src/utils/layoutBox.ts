/** Pixels of a computed length such as `"12.5px"`; 0 for none or another unit's. */
export function parsePixels(value: string | undefined): number {
  return Number.parseFloat(value ?? "") || 0;
}

/**
 * Whether an element of `style` takes room among its siblings: not hidden, and not placed over
 * them (`position: absolute` or `fixed`).
 */
export function isInFlow(style: CSSStyleDeclaration | undefined): boolean {
  return style?.display !== "none" && style?.position !== "absolute" && style?.position !== "fixed";
}

/** Width an element of `style` takes in a line: its border box and its inline margins. */
export function getOuterInlineSize(element: Element, style: CSSStyleDeclaration | undefined): number {
  return (
    element.getBoundingClientRect().width + parsePixels(style?.marginInlineStart) + parsePixels(style?.marginInlineEnd)
  );
}

/**
 * Width inside an element of `style`'s padding and border, to the fraction of a pixel as the
 * layout has it: `clientWidth` is rounded.
 */
export function getContentInlineSize(element: Element, style: CSSStyleDeclaration | undefined): number {
  return (
    element.getBoundingClientRect().width -
    parsePixels(style?.paddingInlineStart) -
    parsePixels(style?.paddingInlineEnd) -
    parsePixels(style?.borderInlineStartWidth) -
    parsePixels(style?.borderInlineEndWidth)
  );
}
