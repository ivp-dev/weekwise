import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { createCalendar, type CalendarInstance, type DateNavigatorRenderProps } from "../src";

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

let container: HTMLElement;
let calendar: CalendarInstance<unknown> | null = null;

beforeEach(() => {
  FakeResizeObserver.all = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  // jsdom has no layout: the calendar's grid, a column of the page's beside the toolbar and body
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const width = this.classList.contains("ww-calendar")
      ? ROOT_WIDTH
      : this.closest("aside")
        ? COLUMN_WIDTH
        : this.closest(".ww-calendar")
          ? BODY_WIDTH
          : ROOT_WIDTH;
    return { left: 0, top: 0, width, height: 600, right: width, bottom: 600, x: 0, y: 0 } as DOMRect;
  });
  container = document.createElement("div");
  document.body.append(container);
});

afterEach(() => {
  calendar?.destroy();
  calendar = null;
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a column of the page's in the calendar", () => {
  it("leaves the toolbar and the body their own width to pick the layout by", () => {
    const column = document.createElement("aside");
    calendar = createCalendar(container, {
      adapter: new DateFnsAdapter(),
      viewValue: VALUE,
      renderDateNavigator: ({ dateNavigator, datePicker }: DateNavigatorRenderProps) => {
        column.append(datePicker({ compact: true }));
        return dateNavigator({ picker: false });
      },
    });
    calendar.element.prepend(column);
    FakeResizeObserver.flush();

    // 736px for the week grid: the compact layout, as a calendar 736px wide has
    expect(calendar.element.classList.contains("ww-calendar--compact")).toBe(true);
  });
});
