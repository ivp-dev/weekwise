import { act, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import { createDragAndDropApi } from "../src";

import { firePointer, getDragSource, renderWithLocalization } from "./test-utils";

type Item = { id: string; title: string; start: Date; end: Date };

// Wednesday 15 May 2024, 10:00. Week (Mon start) = 13…19 May.
const NOW = new Date(2024, 4, 15, 10, 0);
// Thursday 10:00-11:00
const REVIEW: Item = { id: "r", title: "Review", start: new Date(2024, 4, 16, 10), end: new Date(2024, 4, 16, 11) };

// jsdom has no layout: a day of the week is a 100px wide column from the top of the page, by its
// number (Sunday, 0, first), as tall as the timeline: 24 rows of 44px. An event is where its style
// puts it in its column.
const PX_PER_MINUTE = 44 / 60;
const HEIGHT = 24 * 44;
const y = (minutes: number) => minutes * PX_PER_MINUTE;
function mockLayout() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
    const column = Number(this.id);
    if (this.id !== "" && column >= 0 && column <= 6) return rect(column * 100, 0, 100, HEIGHT);
    const el = this as HTMLElement;
    const drawer = el.closest<HTMLElement>("[data-day-index] [id]");
    if (el.hasAttribute("data-drag-source") && drawer && el.style.top) {
      const top = (parseFloat(el.style.top) / 100) * HEIGHT;
      const height = (parseFloat(el.style.height) / 100) * HEIGHT;
      return rect(Number(drawer.id) * 100, top, 100, height);
    }
    return rect(0, 0, 700, HEIGHT);
  });
}

function dayColumn(container: HTMLElement, day: number) {
  const element = container.querySelector<HTMLElement>(`[id="${day}"]`);
  if (!element) throw new Error(`No column of day ${day}`);
  return element;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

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

describe("an event within a day moved in a time frame", () => {
  it("lands where the cursor allowed it, at the frame's end", async () => {
    const onEventChange = vi.fn();
    const { container } = renderWithLocalization(
      <Calendar<Item>
        view="week"
        defaultViewValue={NOW}
        items={[REVIEW]}
        timeFrame={{ hourMin: 9, hourMax: 17 }}
        dragAndDrop={createDragAndDropApi({ input: "pointer" })}
        eventKeyResolver={(item) => item.id}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        onEventChange={onEventChange}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );

    // grabbed at 10:10, ten minutes after its start, and let go at 16:16: from the pointer it starts
    // at 16:06, on the step 16:00, and ends at 17:00, in the frame; the overlay, snapped by the
    // distance moved, draws it from 16:15 to 17:15, out of it. Either may decide, as long as the
    // cursor and the drop agree.
    await act(async () => {
      firePointer(getDragSource(container, "Review"), "pointerdown", 450, y(10 * 60 + 10));
      firePointer(dayColumn(container, 4), "pointermove", 450, y(13 * 60));
      firePointer(dayColumn(container, 4), "pointermove", 450, y(16 * 60 + 16));
      await settle();
    });
    const allowed = !document.documentElement.classList.contains("ww-cursor-not-allowed");

    await act(async () => {
      firePointer(dayColumn(container, 4), "pointerup", 450, y(16 * 60 + 16));
      await settle();
    });
    const end = onEventChange.mock.lastCall?.[2] as Date | undefined;
    const outcome =
      end === undefined ? "kept" : end <= new Date(2024, 4, 16, 17) ? "moved in the frame" : "moved out of it";
    // what the cursor told is what happens
    expect(outcome).toBe(allowed ? "moved in the frame" : "kept");
  });

  it("lands on the frame's end where its pixels do not add up to a whole number", async () => {
    const onEventChange = vi.fn();
    const { container } = renderWithLocalization(
      <Calendar<Item>
        view="week"
        defaultViewValue={NOW}
        items={[REVIEW]}
        timeFrame={{ hourMin: 8, hourMax: 19 }}
        dragAndDrop={createDragAndDropApi({ input: "pointer" })}
        eventKeyResolver={(item) => item.id}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        onEventChange={onEventChange}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );
    // to 18:00-19:00: at 44px an hour, 792px + 44px is a hair past the frame's end, by the floats
    await act(async () => {
      firePointer(getDragSource(container, "Review"), "pointerdown", 450, y(10 * 60 + 10));
      firePointer(dayColumn(container, 4), "pointermove", 450, y(13 * 60));
      firePointer(dayColumn(container, 4), "pointermove", 450, y(18 * 60 + 10));
      await settle();
    });
    expect(document.documentElement.classList.contains("ww-cursor-not-allowed")).toBe(false);
    await act(async () => {
      firePointer(dayColumn(container, 4), "pointerup", 450, y(18 * 60 + 10));
      await settle();
    });
    expect(onEventChange.mock.lastCall?.slice(1, 3)).toEqual([new Date(2024, 4, 16, 18), new Date(2024, 4, 16, 19)]);
  });
});
