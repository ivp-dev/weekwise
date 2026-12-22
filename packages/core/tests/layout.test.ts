import { afterEach, describe, expect, it, vi } from "vitest";

import { getCalendarWidth, LayoutWatcher, measureCalendarSize, tabsFit, watchCalendarSize, watchTabsFit } from "../src";

/** An element laid out `width` px wide with the computed `style` given; no DOM in these tests. */
type FakeElement = Element & { style: Partial<CSSStyleDeclaration> };

function fakeElement(
  width: number,
  style: Partial<CSSStyleDeclaration> = {},
  children: FakeElement[] = []
): FakeElement {
  const element = {
    tagName: "DIV",
    style: Object.assign({ display: "flex", position: "static" }, style),
    children,
    hasAttribute: () => false,
    getBoundingClientRect: () => ({ width }),
    ownerDocument: {
      defaultView: { getComputedStyle: (target: FakeElement) => target.style },
    },
  };
  return element as unknown as FakeElement;
}

describe("getCalendarWidth", () => {
  const own = fakeElement(0);
  const isOwn = (child: Element) => child === own;

  it("leaves out a page's column with its margins", () => {
    const column = fakeElement(248, { marginInlineEnd: "16px" });
    expect(getCalendarWidth(fakeElement(1000, {}, [column, own]), isOwn)).toBe(736);
  });

  it("keeps a hidden column or one placed over the calendar", () => {
    const hidden = fakeElement(248, { display: "none" });
    const over = fakeElement(248, { position: "absolute" });
    expect(getCalendarWidth(fakeElement(1000, {}, [hidden, over, own]), isOwn)).toBe(1000);
  });

  it("is 0 until laid out, and at least 1 after", () => {
    expect(getCalendarWidth(fakeElement(0, {}, [own]), isOwn)).toBe(0);
    expect(getCalendarWidth(fakeElement(300, {}, [fakeElement(400), own]), isOwn)).toBe(1);
  });

  it("gives the layout for the width left", () => {
    expect(measureCalendarSize(fakeElement(1000, {}, [fakeElement(248), own]), isOwn)).toBe("compact");
  });
});

describe("tabsFit", () => {
  const toolbarStyle = { columnGap: "8px", paddingInlineStart: "0px", paddingInlineEnd: "0px" };

  // widths in 1/64 px, as the layout gives them
  it("counts the items, their gaps and the tabs to the fraction of a pixel", () => {
    const tabs = fakeElement(217.421875);
    const select = fakeElement(70);
    const items = [fakeElement(152.09375), fakeElement(127.921875), tabs, select];
    // 152.09375 + 8 + 127.921875 + 8 + 217.421875
    expect(tabsFit(fakeElement(513.4375, toolbarStyle, items), { tabs, select })).toBe(true);
    expect(tabsFit(fakeElement(513, toolbarStyle, items), { tabs, select })).toBe(false);
  });

  it("leaves out the toolbar's padding and items out of the flow", () => {
    const tabs = fakeElement(200);
    const items = [fakeElement(100), fakeElement(50, { display: "none" }), tabs];
    const padded = { ...toolbarStyle, paddingInlineStart: "10px", paddingInlineEnd: "10px" };
    expect(tabsFit(fakeElement(328, padded, items), { tabs, select: null })).toBe(true);
    expect(tabsFit(fakeElement(327, padded, items), { tabs, select: null })).toBe(false);
  });

  it("leaves out the items' margins: an `auto` one is the line's free room", () => {
    const tabs = fakeElement(200);
    const items = [fakeElement(100, { marginInlineEnd: "500px" }), tabs];
    expect(tabsFit(fakeElement(400, toolbarStyle, items), { tabs, select: null })).toBe(true);
  });

  it("fits until the toolbar is laid out", () => {
    const tabs = fakeElement(200);
    expect(tabsFit(fakeElement(0, toolbarStyle, [tabs]), { tabs, select: null })).toBe(true);
  });
});

/** Stand-ins for the observers: `trigger` calls their callback as the browser would. */
function stubObservers() {
  const resize = { targets: [] as Element[], callback: () => {} };
  const mutation = { roots: [] as Element[], callback: () => {} };
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resize.callback = callback;
      }
      observe(target: Element) {
        resize.targets.push(target);
      }
      disconnect() {
        resize.targets = [];
      }
    }
  );
  vi.stubGlobal(
    "MutationObserver",
    class {
      constructor(callback: () => void) {
        mutation.callback = callback;
      }
      observe(root: Element) {
        mutation.roots.push(root);
      }
      disconnect() {
        mutation.roots = [];
      }
    }
  );
  return { resize, mutation };
}

describe("LayoutWatcher", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("watches the targets as they are now, and measures on update and on their changes", () => {
    const { resize, mutation } = stubObservers();
    const root = fakeElement(100);
    let targets = [root];
    const measure = vi.fn();
    const watcher = new LayoutWatcher({ root, targets: () => targets, measure });
    expect(mutation.roots).toEqual([root]);

    watcher.update();
    expect(measure).toHaveBeenCalledTimes(1);
    expect(resize.targets).toEqual([root]);

    resize.callback();
    expect(measure).toHaveBeenCalledTimes(2);

    // a child put in: watched from then on
    const column = fakeElement(50);
    targets = [root, column];
    mutation.callback();
    expect(measure).toHaveBeenCalledTimes(3);
    expect(resize.targets).toEqual([root, column]);

    watcher.disconnect();
    expect(resize.targets).toEqual([]);
    expect(mutation.roots).toEqual([]);
  });

  it("runs the observers' measures by `schedule`, and `update`'s at once", () => {
    const { resize } = stubObservers();
    const root = fakeElement(100);
    const measure = vi.fn();
    const schedule = vi.fn((run: () => void) => run());
    const watcher = new LayoutWatcher({ root, targets: () => [root], measure, schedule });

    watcher.update();
    expect(schedule).not.toHaveBeenCalled();
    resize.callback();
    expect(schedule).toHaveBeenCalledTimes(1);
    expect(measure).toHaveBeenCalledTimes(2);
  });

  it("reports nothing for tabs hidden", () => {
    const tabs = fakeElement(0, { display: "none" });
    const onFit = vi.fn();
    watchTabsFit(fakeElement(300, {}, [tabs]), () => ({ tabs, select: null }), onFit).update();
    expect(onFit).not.toHaveBeenCalled();
  });

  it("measures only on update without the observers", () => {
    const root = fakeElement(100);
    const onSize = vi.fn();
    watchCalendarSize(root, () => false, onSize).update();
    expect(onSize).toHaveBeenCalledWith("narrow");
  });
});
