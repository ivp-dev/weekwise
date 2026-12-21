import { cleanup, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import { createDragAndDropApi } from "../src";

import { renderWithLocalization } from "./test-utils";

type Item = { id: string; title: string; start: Date; end: Date };

// Wednesday 15 May 2024, 10:00. Week (Mon start) = 13…19 May.
const NOW = new Date(2024, 4, 15, 10, 0);
const THU = (h: number, m = 0) => new Date(2024, 4, 16, h, m);
const REVIEW: Item = { id: "r", title: "Review", start: THU(14), end: THU(15) };

function renderCalendar(props: Partial<Parameters<typeof Calendar<Item>>[0]> = {}) {
  return renderWithLocalization(
    <Calendar<Item>
      view="week"
      defaultViewValue={NOW}
      items={[REVIEW]}
      allowAcrossMidnight={false}
      dragAndDrop={createDragAndDropApi({ input: "pointer" })}
      eventKeyResolver={(item) => item.id}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      renderEvent={(item) => <span>{item.title}</span>}
      {...props}
    />
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// a resize on the timeline is in e2e/calendar.spec.ts: jsdom has no layout for it
describe("allowAcrossMidnight false", () => {
  describe("in the month view", () => {
    // jsdom has no layout: each day cell is 100×100px, by its index in the grid
    beforeEach(() => {
      vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
        const cell = this.closest<HTMLElement>("[data-day-index]");
        const idx = Number(cell?.dataset.dayIndex ?? 0);
        const [left, top] = cell ? [(idx % 7) * 100, Math.floor(idx / 7) * 100] : [0, 0];
        const [width, height] = cell ? [100, 100] : [700, 600];
        return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top } as DOMRect;
      });
    });

    const dayCell = (container: HTMLElement, day: number) => {
      const number = [...container.querySelectorAll<HTMLElement>('[class*="dayNumber"]')].find(
        (element) => element.textContent?.trim() === String(day)
      );
      const cell = number?.parentElement;
      if (!cell) throw new Error(`No cell for day ${day}`);
      return cell;
    };

    it("does not stretch an event at a time of day into other days", () => {
      const onEventChange = vi.fn();
      const { container } = renderCalendar({ view: "month", onEventChange });
      const pointAt = (day: number) => {
        const idx = Number(dayCell(container, day).dataset.dayIndex);
        return { clientX: (idx % 7) * 100 + 50, clientY: Math.floor(idx / 7) * 100 + 50 };
      };
      const handle = container.querySelector('[data-key="r"] [data-edge="end"]');
      if (!handle) throw new Error("No resize handle");
      fireEvent.pointerDown(handle, { button: 0, pointerId: 1, ...pointAt(16) });
      fireEvent.pointerMove(document, { pointerId: 1, ...pointAt(18) });
      fireEvent.pointerUp(document, { pointerId: 1, ...pointAt(18) });
      expect(onEventChange).not.toHaveBeenCalled();
    });

    it("cuts an event created late in the day at midnight", () => {
      vi.setSystemTime(new Date(2024, 4, 15, 23, 30));
      const onEventCreate = vi.fn();
      const { container } = renderCalendar({ view: "month", onEventCreate });
      fireEvent.doubleClick(dayCell(container, 20));
      expect(onEventCreate).toHaveBeenCalledWith(new Date(2024, 4, 20, 23, 30), new Date(2024, 4, 21), {
        allDay: false,
      });
    });
  });
});
