import { act, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import { createDragAndDropApi } from "../src";

import { firePointer, getDragSource, renderWithLocalization } from "./test-utils";

type Item = { id: string; title: string; start: Date; end: Date };

// Wednesday 15 May 2024, 10:00. Week (Mon start) = 13…19 May.
const NOW = new Date(2024, 4, 15, 10, 0);
// Thursday 22:00 to Friday 02:00
const NIGHT: Item = { id: "n", title: "Deploy", start: new Date(2024, 4, 16, 22), end: new Date(2024, 4, 17, 2) };

function renderCalendar(props: Partial<Parameters<typeof Calendar<Item>>[0]> = {}) {
  return renderWithLocalization(
    <Calendar<Item>
      view="week"
      defaultViewValue={NOW}
      items={[NIGHT]}
      dragAndDrop={createDragAndDropApi({ input: "pointer" })}
      eventKeyResolver={(item) => item.id}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      renderEvent={(item) => <span>{item.title}</span>}
      {...props}
    />
  );
}

// jsdom has no layout: a day of the week is a 100px wide column from the top of the page, by its
// number (Sunday, 0, first). An hour row is 44px there, so a minute is 44/60px.
const y = (minutes: number) => (minutes * 44) / 60;
function mockLayout() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
    const column = Number(this.id);
    if (this.id !== "" && column >= 0 && column <= 6) return rect(column * 100, 0, 100, 1440);
    return rect(0, 0, 700, 1440);
  });
}

function dayColumn(container: HTMLElement, day: number) {
  const element = container.querySelector<HTMLElement>(`[id="${day}"]`);
  if (!element) throw new Error(`No column of day ${day}`);
  return element;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The moved event's preview parts in a day: their top and height. */
const previewsOf = (column: HTMLElement) =>
  [...column.querySelectorAll<HTMLElement>('[class*="root_isPreview"]')].map((part) => ({
    // in percent of the timeline, rounded as the style keeps it
    top: Math.round(parseFloat(part.style.top) * 100) / 100,
    height: Math.round(parseFloat(part.style.height) * 100) / 100,
    blocked: part.className.includes("root_isBlocked"),
  }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  mockLayout();
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("an event across midnight moved", () => {
  /** Grabs the event at its start on Thursday and drags it to `minute` of day `day`. */
  async function dragTo(container: HTMLElement, day: number, minute: number) {
    await act(async () => {
      firePointer(getDragSource(container, "Deploy"), "pointerdown", 450, y(22 * 60));
      firePointer(dayColumn(container, day), "pointermove", day * 100 + 50, y(minute));
      await settle();
    });
  }

  it("shows the whole event in every day it reaches, as the pointer moves", async () => {
    const { container } = renderCalendar();
    // 24 hours make the timeline: a part is placed in percent of it
    const percent = (minutes: number) => Math.round((minutes / 1440) * 10000) / 100;

    await dragTo(container, 6, 23 * 60);
    expect(previewsOf(dayColumn(container, 6))).toEqual([
      { top: percent(23 * 60), height: percent(60), blocked: false },
    ]);
    expect(previewsOf(dayColumn(container, 0))).toEqual([{ top: 0, height: percent(180), blocked: false }]);

    // an hour earlier: the parts change with it
    await act(async () => {
      firePointer(dayColumn(container, 6), "pointermove", 650, y(22 * 60));
      await settle();
    });
    expect(previewsOf(dayColumn(container, 6))).toEqual([
      { top: percent(22 * 60), height: percent(120), blocked: false },
    ]);
    expect(previewsOf(dayColumn(container, 0))).toEqual([{ top: 0, height: percent(120), blocked: false }]);
  });

  it("gives each part the time the whole event would have, the event itself none", async () => {
    const hhmm = (date: Date) => date.toTimeString().slice(0, 5);
    const { container } = renderCalendar({
      renderEvent: (item, _view, { preview }) => (
        <span>
          {preview
            ? `${item.title} ${preview.start.getDate()} ${hhmm(preview.start)}-${preview.end.getDate()} ${hhmm(preview.end)}`
            : item.title}
        </span>
      ),
    });
    await dragTo(container, 6, 23 * 60);

    const texts = (column: HTMLElement) =>
      [...column.querySelectorAll<HTMLElement>('[class*="root_isPreview"]')].map((part) => part.textContent);
    expect(texts(dayColumn(container, 6))).toEqual(["Deploy 18 23:00-19 03:00"]);
    expect(texts(dayColumn(container, 0))).toEqual(["Deploy 18 23:00-19 03:00"]);
    expect(getDragSource(container, "Deploy").textContent).toBe("Deploy");
  });

  it("marks every part of the event as dragged", async () => {
    const { container } = renderCalendar();
    await dragTo(container, 6, 23 * 60);

    const parts = [...container.querySelectorAll<HTMLElement>("[data-drag-source]")].filter((part) =>
      part.textContent?.includes("Deploy")
    );
    expect(parts).toHaveLength(2);
    for (const part of parts) expect(part.className).toContain("root_isDragging");
  });

  it("lands where it was shown", async () => {
    const onEventChange = vi.fn();
    const { container } = renderCalendar({ onEventChange });
    await dragTo(container, 6, 23 * 60);

    await act(async () => {
      firePointer(dayColumn(container, 6), "pointerup", 650, y(23 * 60));
      await settle();
    });
    expect(onEventChange).toHaveBeenCalledWith(NIGHT, new Date(2024, 4, 18, 23), new Date(2024, 4, 19, 3), {
      allDay: false,
    });
    expect(container.querySelector('[class*="root_isPreview"]')).toBeNull();
  });

  it("is shown blocked where it would end outside a time frame, and does not move", async () => {
    const onEventChange = vi.fn();
    const { container } = renderCalendar({ onEventChange, timeFrame: { hourMin: 0, hourMax: 23 } });
    await dragTo(container, 6, 20 * 60);
    expect(previewsOf(dayColumn(container, 6)).every((part) => part.blocked)).toBe(true);

    await act(async () => {
      firePointer(dayColumn(container, 6), "pointerup", 650, y(20 * 60));
      await settle();
    });
    expect(onEventChange).not.toHaveBeenCalled();
  });

  it("lands in a time frame when it starts and ends in it, whatever hours lie between", async () => {
    // Thursday 18:00 to Friday 09:00
    const shift: Item = { id: "s", title: "Shift", start: new Date(2024, 4, 16, 18), end: new Date(2024, 4, 17, 9) };
    const onEventChange = vi.fn();
    const { container } = renderCalendar({ items: [shift], onEventChange, timeFrame: { hourMin: 8, hourMax: 19 } });

    await act(async () => {
      firePointer(getDragSource(container, "Shift"), "pointerdown", 450, y(18 * 60));
      firePointer(dayColumn(container, 5), "pointermove", 550, y(17 * 60));
      await settle();
    });
    expect(previewsOf(dayColumn(container, 5)).every((part) => !part.blocked)).toBe(true);

    await act(async () => {
      firePointer(dayColumn(container, 5), "pointerup", 550, y(17 * 60));
      await settle();
    });
    expect(onEventChange).toHaveBeenCalledWith(shift, new Date(2024, 4, 17, 17), new Date(2024, 4, 18, 8), {
      allDay: false,
    });
  });
});
