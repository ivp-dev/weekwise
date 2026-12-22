import { act, cleanup } from "@testing-library/react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import { DateNavigator, DatePicker } from "../src";

import { renderWithLocalization } from "./test-utils";

// Wednesday 15 May 2024
const VALUE = new Date(2024, 4, 15);
// the calendar's element, its page's column, and the toolbar and the body beside it:
// 1000 - 248 - 16 (the column's margin)
const ROOT_WIDTH = 1000;
const COLUMN_WIDTH = 248;
const BODY_WIDTH = ROOT_WIDTH - COLUMN_WIDTH - 16;

/** A ResizeObserver that reports, on `flush`, each observed element's (mocked) own size. */
class FakeResizeObserver {
  static all: FakeResizeObserver[] = [];
  private _targets = new Set<Element>();
  constructor(private _callback: ResizeObserverCallback) {
    FakeResizeObserver.all.push(this);
  }
  observe(target: Element) {
    this._targets.add(target);
  }
  unobserve(target: Element) {
    this._targets.delete(target);
  }
  disconnect() {
    this._targets.clear();
  }
  static flush() {
    for (const observer of FakeResizeObserver.all) {
      const entries = [...observer._targets].map((target) => {
        const rect = target.getBoundingClientRect();
        return {
          target,
          contentRect: rect,
          borderBoxSize: [{ inlineSize: rect.width, blockSize: rect.height }],
          contentBoxSize: [{ inlineSize: rect.width, blockSize: rect.height }],
        } as unknown as ResizeObserverEntry;
      });
      if (entries.length > 0) observer._callback(entries, observer);
    }
  }
}

/** The calendar's element: the first child of the testing library's container. */
const isCalendarRoot = (element: Element) => element.parentElement?.parentElement === document.body;

beforeEach(() => {
  FakeResizeObserver.all = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  // jsdom has no layout: the calendar's grid, a column of the page's beside the toolbar and body
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const width = isCalendarRoot(this) ? ROOT_WIDTH : this.closest("aside") ? COLUMN_WIDTH : BODY_WIDTH;
    return { left: 0, top: 0, width, height: 600, right: width, bottom: 600, x: 0, y: 0 } as DOMRect;
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Page() {
  const [calendar, setCalendar] = useState<HTMLDivElement | null>(null);
  return (
    <Calendar
      ref={setCalendar}
      defaultViewValue={VALUE}
      renderEvent={() => null}
      renderDateNavigator={() => (
        <>
          <DateNavigator picker={false} />
          {calendar &&
            createPortal(
              <aside>
                <DatePicker compact />
              </aside>,
              calendar
            )}
        </>
      )}
    />
  );
}

describe("a column of the page's in the calendar", () => {
  it("leaves the toolbar and the body their own width to pick the layout by", () => {
    const { container } = renderWithLocalization(<Page />);
    expect(container.querySelector("aside")?.parentElement).toBe(container.firstElementChild);
    act(() => FakeResizeObserver.flush());

    // 736px for the week grid: the compact layout, as a calendar 736px wide has
    expect(container.firstElementChild?.getAttribute("data-ww-size")).toBe("compact");
  });
});
