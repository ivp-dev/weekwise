import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createAutoScroller } from "../src";

/** A 100×200 container at the top left, its content 1000px tall, scrolled to `scrollTop`. */
function container(scrollTop = 100) {
  const element = document.createElement("div");
  document.body.append(element);
  const box = { top: 0, left: 0, right: 100, bottom: 200, width: 100, height: 200, x: 0, y: 0 };
  element.getBoundingClientRect = () => ({ ...box, toJSON: () => box });
  Object.defineProperties(element, {
    clientHeight: { value: 200 },
    clientWidth: { value: 100 },
    scrollHeight: { value: 1000 },
    scrollWidth: { value: 100 },
  });
  element.scrollTop = scrollTop;
  element.scrollBy = ((x: number, y: number) => {
    element.scrollLeft += x;
    element.scrollTop += y;
  }) as Element["scrollBy"];
  return element;
}

describe("createAutoScroller", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("scrolls a container while the pointer is held near the edge it moved toward", () => {
    const onScroll = vi.fn();
    const scroller = createAutoScroller({ onScroll });
    const element = container();

    scroller.update({ pointer: { x: 50, y: 150 }, containers: [element] });
    scroller.update({ pointer: { x: 50, y: 199 }, containers: [element] });
    vi.advanceTimersByTime(50);

    expect(element.scrollTop).toBeGreaterThan(100);
    expect(onScroll).toHaveBeenCalled();

    const scrolled = element.scrollTop;
    scroller.stop();
    vi.advanceTimersByTime(50);
    expect(element.scrollTop).toBe(scrolled);
  });

  it("does not scroll toward a side the move has not gone: a press near the edge stays", () => {
    const scroller = createAutoScroller();
    const element = container();

    scroller.update({ pointer: { x: 50, y: 199 }, containers: [element] });
    // moved up, away from the bottom edge it started at
    scroller.update({ pointer: { x: 50, y: 198 }, containers: [element] });
    vi.advanceTimersByTime(50);

    expect(element.scrollTop).toBe(100);
  });

  it("has its edges inside the container's scroll-padding: under a sticky header", () => {
    const scroller = createAutoScroller();
    const element = container();
    const padding = vi.spyOn(window, "getComputedStyle").mockReturnValue({
      scrollPaddingTop: "40px",
      scrollPaddingRight: "auto",
      scrollPaddingBottom: "auto",
      scrollPaddingLeft: "auto",
    } as CSSStyleDeclaration);

    scroller.update({ pointer: { x: 50, y: 100 }, containers: [element] });
    scroller.update({ pointer: { x: 50, y: 60 }, containers: [element] });
    vi.advanceTimersByTime(50);
    expect(element.scrollTop).toBe(100);
    // not at the header yet
    scroller.update({ pointer: { x: 50, y: 44 }, containers: [element] });
    vi.advanceTimersByTime(50);
    expect(element.scrollTop).toBeLessThan(100);
    scroller.stop();
    padding.mockRestore();
  });

  it("forgets the move on stop", () => {
    const scroller = createAutoScroller();
    const element = container();

    scroller.update({ pointer: { x: 50, y: 150 }, containers: [element] });
    scroller.update({ pointer: { x: 50, y: 199 }, containers: [element] });
    scroller.stop();
    scroller.update({ pointer: { x: 50, y: 199 }, containers: [element] });
    vi.advanceTimersByTime(50);

    expect(element.scrollTop).toBe(100);
  });

  it("skips a container canScroll refuses and tries the next", () => {
    const inner = container();
    const outer = container();
    const scroller = createAutoScroller({ canScroll: (element) => element !== outer });

    // innermost first; in tree order the outer one is tried first and refused
    scroller.update({ pointer: { x: 50, y: 150 }, containers: [inner, outer] });
    scroller.update({ pointer: { x: 50, y: 199 }, containers: [inner, outer] });
    vi.advanceTimersByTime(50);

    expect(outer.scrollTop).toBe(100);
    expect(inner.scrollTop).toBeGreaterThan(100);
  });

  it("scrolls the outermost container first in tree order, the innermost in reversed order", () => {
    for (const order of ["treeOrder", "reversedTreeOrder"] as const) {
      const inner = container();
      const outer = container();
      const scroller = createAutoScroller({ order });

      scroller.update({ pointer: { x: 50, y: 150 }, containers: [inner, outer] });
      scroller.update({ pointer: { x: 50, y: 199 }, containers: [inner, outer] });
      vi.advanceTimersByTime(50);
      scroller.stop();

      const [scrolled, still] = order === "treeOrder" ? [outer, inner] : [inner, outer];
      expect(scrolled.scrollTop).toBeGreaterThan(100);
      expect(still.scrollTop).toBe(100);
    }
  });

  it("takes the moved element's rect with the draggableRect activator", () => {
    const scroller = createAutoScroller({ activator: "draggableRect" });
    const element = container();
    const rectAt = (top: number) => ({ top, left: 10, width: 20, height: 40, right: 30, bottom: top + 40 });

    // the pointer stays in the middle; the element's bottom reaches the edge
    scroller.update({ pointer: { x: 50, y: 100 }, activeRect: rectAt(100), containers: [element] });
    scroller.update({ pointer: { x: 50, y: 150 }, activeRect: rectAt(159), containers: [element] });
    vi.advanceTimersByTime(50);

    expect(element.scrollTop).toBeGreaterThan(100);
  });

  it("stops at the end of the content", () => {
    const scroller = createAutoScroller();
    const element = container(800);

    scroller.update({ pointer: { x: 50, y: 150 }, containers: [element] });
    scroller.update({ pointer: { x: 50, y: 199 }, containers: [element] });
    vi.advanceTimersByTime(50);

    expect(element.scrollTop).toBe(800);
  });
});
