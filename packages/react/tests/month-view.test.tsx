import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";

import { firePointer, getDragSource, renderWithLocalization } from "./test-utils";

const FIXED_DATE = new Date(2024, 4, 15); // Wednesday, May 15 2024

/** Drags native data onto `target` and drops it there, as the browser sends it: enter, over, drop. */
function dropOn(target: HTMLElement, data: object) {
  // what a browser always sets, "uninitialized" when the source set nothing
  const dataTransfer = { effectAllowed: "uninitialized", dropEffect: "none", ...data };
  for (const type of ["dragenter", "dragover", "drop"]) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
    target.dispatchEvent(event);
  }
}

function getDayCell(container: HTMLElement, day: number): HTMLElement | null {
  const dayNumbers = container.querySelectorAll<HTMLElement>('[class*="dayNumber"]');
  for (const element of dayNumbers) {
    if (element.textContent?.trim() === String(day)) {
      return element.parentElement;
    }
  }
  return null;
}

describe("MonthView", () => {
  it("creates a one-hour event when a day cell is double clicked", () => {
    const onEventCreate = vi.fn();
    const { container } = renderWithLocalization(
      <Calendar view="month" defaultViewValue={FIXED_DATE} onEventCreate={onEventCreate} renderEvent={() => null} />
    );

    const dayCell = getDayCell(container, 15);
    expect(dayCell).not.toBeNull();

    fireEvent.doubleClick(dayCell!);

    expect(onEventCreate).toHaveBeenCalledTimes(1);
    const [start, end] = onEventCreate.mock.calls[0];
    expect(start.getFullYear()).toBe(2024);
    expect(start.getMonth()).toBe(4);
    expect(start.getDate()).toBe(15);
    expect(end.getTime() - start.getTime()).toBe(60 * 60 * 1000);
  });

  it("starts an event created by a double click at the next time step", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2024, 4, 15, 9, 54));
    const onEventCreate = vi.fn();
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        views={{ month: { timeStep: 30 } }}
        onEventCreate={onEventCreate}
        renderEvent={() => null}
      />
    );
    const dayCell = getDayCell(container, 20);
    if (!dayCell) throw new Error("No cell of May 20");

    fireEvent.doubleClick(dayCell);
    expect(onEventCreate.mock.calls[0]?.slice(0, 2)).toEqual([
      new Date(2024, 4, 20, 10, 0),
      new Date(2024, 4, 20, 11, 0),
    ]);
    vi.useRealTimers();
  });

  it("does not create events on disabled days", () => {
    const onEventCreate = vi.fn();
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        onEventCreate={onEventCreate}
        getIsDayDisabled={(date) => date.getDate() === 15}
        renderEvent={() => null}
      />
    );

    fireEvent.doubleClick(getDayCell(container, 15)!);
    expect(onEventCreate).not.toHaveBeenCalled();

    fireEvent.doubleClick(getDayCell(container, 20)!);
    expect(onEventCreate).toHaveBeenCalledTimes(1);
  });

  it("does not create events when the calendar is disabled", () => {
    const onEventCreate = vi.fn();
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        disabled
        onEventCreate={onEventCreate}
        renderEvent={() => null}
      />
    );

    fireEvent.doubleClick(getDayCell(container, 15)!);
    expect(onEventCreate).not.toHaveBeenCalled();
  });

  it("renders the user's content of a day in place of its bars", () => {
    const items = [
      { id: "a", title: "Standup", start: new Date(2024, 4, 16, 9), end: new Date(2024, 4, 16, 9, 30) },
      { id: "b", title: "Review", start: new Date(2024, 4, 16, 14), end: new Date(2024, 4, 16, 15) },
    ];
    const renderMonthDay = vi.fn((_date: Date, dayItems: typeof items) =>
      dayItems.length > 0 ? <b>{dayItems.map((item) => item.title).join(", ")}</b> : null
    );
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item) => <span>{item.title}</span>}
        views={{ month: { renderDay: renderMonthDay } }}
      />
    );

    expect(screen.queryByText("Standup")).not.toBeInTheDocument();
    expect(getDayCell(container, 16)).toHaveTextContent("16Standup, Review");
    expect(container.querySelectorAll('[class*="dayContent"]')).toHaveLength(1);
  });

  it("reports a clicked day, by pointer and by keyboard", () => {
    const onDayClick = vi.fn();
    const { container } = renderWithLocalization(
      <Calendar view="month" defaultViewValue={FIXED_DATE} renderEvent={() => null} views={{ month: { onDayClick } }} />
    );
    const day = (n: number) => {
      const cell = getDayCell(container, n);
      if (!cell) throw new Error(`No month cell for day ${n}`);
      return cell;
    };

    expect(day(20)).toHaveAttribute("role", "button");
    expect(day(20)).toHaveAttribute("aria-label", "20 May 2024");
    fireEvent.click(day(20));
    expect(onDayClick).toHaveBeenLastCalledWith(new Date(2024, 4, 20));
    fireEvent.keyDown(day(21), { key: "Enter" });
    expect(onDayClick).toHaveBeenLastCalledWith(new Date(2024, 4, 21));
    expect(onDayClick).toHaveBeenCalledTimes(2);
  });

  it("leaves days plain without onDayClick", () => {
    const { container } = renderWithLocalization(
      <Calendar view="month" defaultViewValue={FIXED_DATE} renderEvent={() => null} />
    );
    expect(container.querySelectorAll('[role="button"][class*="day"]')).toHaveLength(0);
  });

  it("collapses overflow events into a +N more indicator", () => {
    const items = Array.from({ length: 4 }, (_, index) => ({
      id: `evt-${index + 1}`,
      title: `Event ${index + 1}`,
      start: new Date(2024, 4, 15, 9 + index, 0),
      end: new Date(2024, 4, 15, 9 + index + 1, 0),
    }));

    renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );

    expect(screen.getByText("Event 1")).toBeInTheDocument();
    expect(screen.getByText("Event 2")).toBeInTheDocument();
    expect(screen.getByText("Event 3")).toBeInTheDocument();
    expect(screen.queryByText("Event 4")).not.toBeInTheDocument();
    expect(screen.getByText("+1 more")).toBeInTheDocument();
  });

  it("draws a multi-day event as one bar across its days", () => {
    const items = [
      // starts in April, before the visible grid's first day (Mon 29 April)
      { id: "trip", title: "Trip", start: new Date(2024, 3, 20, 10), end: new Date(2024, 4, 2, 12) },
      { id: "conf", title: "Conference", start: new Date(2024, 4, 14, 18), end: new Date(2024, 4, 16, 12) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        startWeek={1}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );

    const bar = (key: string) => {
      const element = container.querySelector<HTMLElement>(`[data-key="${key}"]`);
      if (!element) throw new Error(`No bar for ${key}`);
      return {
        column: element.style.getPropertyValue("--ww-column"),
        span: element.style.getPropertyValue("--ww-span"),
        continuesBefore: element.hasAttribute("data-continues-before"),
        continuesAfter: element.hasAttribute("data-continues-after"),
        handles: [...element.querySelectorAll<HTMLElement>("[data-edge]")].map((handle) => handle.dataset.edge),
      };
    };

    expect(screen.getAllByText("Trip")).toHaveLength(1);
    expect(bar("trip")).toEqual({
      column: "1",
      span: "4",
      continuesBefore: true,
      continuesAfter: false,
      handles: ["end"],
    });
    expect(screen.getAllByText("Conference")).toHaveLength(1);
    expect(bar("conf")).toEqual({
      column: "2",
      span: "3",
      continuesBefore: false,
      continuesAfter: false,
      handles: ["start", "end"],
    });
  });

  it("stretches an event into later days by the right edge of its bar", () => {
    // jsdom has no layout: each day cell is 100×100px, by its index in the grid
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const cell = this.closest<HTMLElement>("[data-day-index]");
      const idx = Number(cell?.dataset.dayIndex ?? 0);
      const [left, top] = cell ? [(idx % 7) * 100, Math.floor(idx / 7) * 100] : [0, 0];
      const [width, height] = cell ? [100, 100] : [700, 600];
      return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top } as DOMRect;
    });
    const pointAt = (day: number) => {
      const cell = getDayCell(container, day);
      if (!cell) throw new Error(`No cell for day ${day}`);
      const idx = Number(cell.dataset.dayIndex);
      return { clientX: (idx % 7) * 100 + 50, clientY: Math.floor(idx / 7) * 100 + 50 };
    };

    const onEventChange = vi.fn();
    const items = [{ id: "lunch", title: "Lunch", start: new Date(2024, 4, 14, 12), end: new Date(2024, 4, 14, 13) }];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        onEventChange={onEventChange}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );

    const handle = container.querySelector('[data-key="lunch"] [data-edge="end"]');
    if (!handle) throw new Error("No resize handle");
    // the edge's useMove follows its pointer on the document
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, ...pointAt(14) });
    fireEvent.pointerMove(document, { pointerId: 1, ...pointAt(16) });

    // the bar shows the new range while the edge is dragged; the original steps aside
    const preview = container.querySelector<HTMLElement>('[aria-hidden="true"][data-key="lunch"]');
    expect(preview?.style.getPropertyValue("--ww-span")).toBe("3");
    expect(onEventChange).not.toHaveBeenCalled();

    fireEvent.pointerUp(document, { pointerId: 1, ...pointAt(16) });
    expect(onEventChange).toHaveBeenCalledTimes(1);
    const [item, start, end] = onEventChange.mock.calls[0];
    expect(item.id).toBe("lunch");
    expect(start).toEqual(new Date(2024, 4, 14, 12));
    expect(end).toEqual(new Date(2024, 4, 16, 13));
    vi.restoreAllMocks();
  });

  it("gives the new days to an event stretched by its edge", () => {
    // jsdom has no layout: each day cell is 100×100px, by its index in the grid
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const cell = this.closest<HTMLElement>("[data-day-index]");
      const idx = Number(cell?.dataset.dayIndex ?? 0);
      const [left, top] = cell ? [(idx % 7) * 100, Math.floor(idx / 7) * 100] : [0, 0];
      const [width, height] = cell ? [100, 100] : [700, 600];
      return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top } as DOMRect;
    });
    const pointAt = (day: number) => {
      const cell = getDayCell(container, day);
      if (!cell) throw new Error(`No cell for day ${day}`);
      const idx = Number(cell.dataset.dayIndex);
      return { clientX: (idx % 7) * 100 + 50, clientY: Math.floor(idx / 7) * 100 + 50 };
    };
    const items = [{ id: "lunch", title: "Lunch", start: new Date(2024, 4, 14, 12), end: new Date(2024, 4, 14, 13) }];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item, _view, { preview }) => (
          <span>{preview ? `${item.title} ${preview.start.getDate()}-${preview.end.getDate()}` : item.title}</span>
        )}
      />
    );

    const handle = container.querySelector('[data-key="lunch"] [data-edge="end"]');
    if (!handle) throw new Error("No resize handle");
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, ...pointAt(14) });
    fireEvent.pointerMove(document, { pointerId: 1, ...pointAt(16) });

    const preview = container.querySelector<HTMLElement>('[aria-hidden="true"][data-key="lunch"]');
    expect(preview?.textContent).toBe("Lunch 14-16");
    fireEvent.pointerUp(document, { pointerId: 1, ...pointAt(16) });
    vi.restoreAllMocks();
  });

  it("draws a moved event on the day it is over, with the time it would have there", async () => {
    const items = [
      { id: "evt-1", title: "Standup", start: new Date(2024, 4, 15, 9, 0), end: new Date(2024, 4, 15, 10, 0) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item, _view, { preview }) => (
          <span>{preview ? `${item.title} ${preview.start.getDate()} ${preview.start.getHours()}` : item.title}</span>
        )}
      />
    );
    const dayCell = getDayCell(container, 20);
    if (!dayCell) throw new Error("No cell of May 20");

    await act(async () => {
      firePointer(getDragSource(container, "Standup"), "pointerdown", 0, 0);
      firePointer(dayCell, "pointermove", 10, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByText("Standup 20 9")).toBeInTheDocument();

    await act(async () => {
      fireEvent.keyDown(document, { key: "Escape" });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  });

  it("draws a moved event across midnight whole, into the next week, the event itself dimmed", async () => {
    const items = [
      { id: "evt-1", title: "Deploy", start: new Date(2024, 4, 15, 22, 0), end: new Date(2024, 4, 16, 2, 0) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item, _view, { preview }) => (
          <span>{preview ? `${item.title} ${preview.start.getDate()}-${preview.end.getDate()}` : item.title}</span>
        )}
      />
    );
    // Sunday 19 May: it would end on Monday 20, in the next week
    const dayCell = getDayCell(container, 19);
    if (!dayCell) throw new Error("No cell of May 19");
    const source = getDragSource(container, "Deploy");

    await act(async () => {
      firePointer(source, "pointerdown", 0, 0);
      firePointer(dayCell, "pointermove", 10, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    // a bar in each week it covers, at its full length
    expect(screen.getAllByText("Deploy 19-20")).toHaveLength(2);
    expect(source.className).toContain("isDragging");

    // Escape cancels the drag: the bars go
    await act(async () => {
      fireEvent.keyDown(document, { key: "Escape" });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.queryByText("Deploy 19-20")).toBeNull();
  });

  it("marks every bar of a dragged event, dimmed once it is drawn on another day", async () => {
    // Sunday 19 to Monday 20: a bar in each week
    const items = [
      { id: "evt-1", title: "Deploy", start: new Date(2024, 4, 19, 22, 0), end: new Date(2024, 4, 20, 2, 0) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );
    const bars = () => [...container.querySelectorAll('[data-key="evt-1"]:not([aria-hidden])')];
    const isMoving = () => [...container.querySelectorAll("*")].some((el) => el.className.includes?.("root_isMoving"));
    const [first] = bars();
    const sameDay = getDayCell(container, 19);
    const otherDay = getDayCell(container, 22);
    if (!first || !sameDay || !otherDay) throw new Error("No bar or day cells");

    await act(async () => {
      firePointer(first, "pointerdown", 0, 0);
      firePointer(sameDay, "pointermove", 10, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(bars()).toHaveLength(2);
    expect(bars().every((bar) => bar.className.includes("isDragging"))).toBe(true);
    expect(isMoving()).toBe(false);

    await act(async () => {
      firePointer(otherDay, "pointermove", 20, 20);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(isMoving()).toBe(true);

    await act(async () => {
      fireEvent.keyDown(document, { key: "Escape" });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(bars().some((bar) => bar.className.includes("isDragging"))).toBe(false);
    expect(isMoving()).toBe(false);
  });

  it("draws an event across midnight on the days it has room, past a day it shares", () => {
    // one lane a week
    const height = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(90);
    const items = [
      { id: "a", title: "Shift", start: new Date(2024, 4, 16, 20), end: new Date(2024, 4, 17, 2) },
      { id: "b", title: "Deploy", start: new Date(2024, 4, 17, 22), end: new Date(2024, 4, 19, 2) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );
    // Deploy goes on from Saturday, after Friday where Shift takes the lane
    const deploy = [...container.querySelectorAll<HTMLElement>('[data-key="b"]')];
    expect(deploy).toHaveLength(1);
    expect(deploy[0]?.style.getPropertyValue("--ww-column")).toBe("6");
    expect(deploy[0]?.hasAttribute("data-continues-before")).toBe(true);
    // "+1 more" on Friday alone
    const more = [...container.querySelectorAll<HTMLElement>('[class*="root__more"]')];
    expect(more.map((label) => label.style.getPropertyValue("--ww-column"))).toEqual(["5"]);
    height.mockRestore();
  });

  it("keeps a dragged event's bar where it was, marked, when the drop takes its lane", async () => {
    // one lane a week: the event where it would land takes it, the event itself stays where it was
    const height = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(90);
    const items = [
      { id: "evt-1", title: "Deploy", start: new Date(2024, 4, 15, 22, 0), end: new Date(2024, 4, 16, 2, 0) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );
    const bars = () => [...container.querySelectorAll('[data-key="evt-1"]:not([aria-hidden])')];
    const sourceDay = getDayCell(container, 15);
    const nextDay = getDayCell(container, 16);
    if (!sourceDay || !nextDay) throw new Error("No day cells");

    await act(async () => {
      firePointer(getDragSource(container, "Deploy"), "pointerdown", 0, 0);
      firePointer(nextDay, "pointermove", 10, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    // not among "+N more": drawn where it was, over the lane
    expect(bars()).toHaveLength(1);
    expect(bars()[0]?.className).toContain("isDragging");
    expect(container.querySelector('[class*="root__more"]')).toBeNull();

    await act(async () => {
      firePointer(sourceDay, "pointermove", 0, 0);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(bars()).toHaveLength(1);
    expect(bars()[0]?.className).toContain("isDragging");

    await act(async () => {
      fireEvent.keyDown(document, { key: "Escape" });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    height.mockRestore();
  });

  it("draws a moved event on a day whose lanes are full, ahead of the events there", async () => {
    const early = (id: string, minute: number) => ({
      id,
      title: `Early ${id}`,
      start: new Date(2024, 4, 20, 8, minute),
      end: new Date(2024, 4, 20, 8, minute + 5),
    });
    const items = [
      { id: "evt-1", title: "Standup", start: new Date(2024, 4, 15, 9, 0), end: new Date(2024, 4, 15, 10, 0) },
      ...[0, 10, 20, 30].map((minute, idx) => early(String(idx), minute)),
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item, _view, { preview }) => (
          <span>{preview ? `${item.title} ${preview.start.getDate()}` : item.title}</span>
        )}
      />
    );
    const dayCell = getDayCell(container, 20);
    if (!dayCell) throw new Error("No cell of May 20");

    await act(async () => {
      firePointer(getDragSource(container, "Standup"), "pointerdown", 0, 0);
      firePointer(dayCell, "pointermove", 10, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByText("Standup 20")).toBeInTheDocument();

    await act(async () => {
      fireEvent.keyDown(document, { key: "Escape" });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  });

  it("draws a moved event blocked where a day it reaches is disabled, and keeps it", async () => {
    const onEventChange = vi.fn();
    const items = [
      { id: "evt-1", title: "Deploy", start: new Date(2024, 4, 15, 22, 0), end: new Date(2024, 4, 16, 2, 0) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        getIsDayDisabled={(day) => day.getDate() === 21}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        onEventChange={onEventChange}
        renderEvent={(item, _view, { preview }) => (
          <span>{preview ? `${item.title} ${preview.start.getDate()}-${preview.end.getDate()}` : item.title}</span>
        )}
      />
    );
    // over 20 May it would reach the disabled 21 May
    const dayCell = getDayCell(container, 20);
    if (!dayCell) throw new Error("No cell of May 20");

    await act(async () => {
      firePointer(getDragSource(container, "Deploy"), "pointerdown", 0, 0);
      firePointer(dayCell, "pointermove", 10, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const bar = screen.getByText("Deploy 20-21").closest("[aria-hidden=true]");
    expect(bar?.className).toContain("isBlocked");
    expect(document.documentElement).toHaveClass("ww-cursor-not-allowed");

    await act(async () => {
      firePointer(dayCell, "pointerup", 10, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(onEventChange).not.toHaveBeenCalled();
    expect(screen.queryByText("Deploy 20-21")).toBeNull();
  });

  it("marks the days that take no event: disabled, and past with a time frame", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2024, 4, 15, 10));
    try {
      const render = (timeFrame?: { hourMin: number; hourMax: number }) =>
        renderWithLocalization(
          <Calendar
            view="month"
            defaultViewValue={FIXED_DATE}
            timeFrame={timeFrame}
            getIsDayDisabled={(day) => day.getDate() === 20}
            renderEvent={() => null}
          />
        );
      const marks = (container: HTMLElement, day: number) => {
        const cell = getDayCell(container, day);
        return [cell?.dataset.isDisabled, cell?.dataset.isPast];
      };

      const { container, unmount } = render({ hourMin: 8, hourMax: 19 });
      expect(marks(container, 20)).toEqual(["true", undefined]);
      expect(marks(container, 14)).toEqual([undefined, "true"]);
      // today takes events from now on, tomorrow all day
      expect(marks(container, 15)).toEqual([undefined, undefined]);
      expect(marks(container, 16)).toEqual([undefined, undefined]);
      unmount();

      // without a time frame a past day takes events
      expect(marks(render().container, 14)).toEqual([undefined, undefined]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("flies a moved event back onto its bar when it is let go where it cannot go", async () => {
    const onEventChange = vi.fn();
    const items = [
      { id: "evt-1", title: "Standup", start: new Date(2024, 4, 15, 9, 0), end: new Date(2024, 4, 15, 10, 0) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        getIsDayDisabled={(day) => day.getDate() === 20}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        onEventChange={onEventChange}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );
    const dayCell = getDayCell(container, 20);
    if (!dayCell) throw new Error("No cell of May 20");

    await act(async () => {
      firePointer(getDragSource(container, "Standup"), "pointerdown", 0, 0);
      firePointer(dayCell, "pointermove", 10, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(container.querySelector('[class*="root_isReturning"]')).toBeNull();

    await act(async () => {
      firePointer(dayCell, "pointerup", 10, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(onEventChange).not.toHaveBeenCalled();
    // from the blocked bar on the 20th back onto the event, which it draws meanwhile
    const returning = container.querySelector<HTMLElement>('[class*="root_isReturning"]');
    expect(returning?.textContent).toBe("Standup");
    expect(returning?.className).toContain("root__dragOverlay");
  });

  it("moves a multi-day event by the days it is dragged, from any of its days", async () => {
    const onEventChange = vi.fn();
    const items = [
      { id: "conf", title: "Conference", start: new Date(2024, 4, 14, 18), end: new Date(2024, 4, 16, 12) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        onEventChange={onEventChange}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );

    // jsdom has no layout: each day cell is 100×100px, by its index in the grid
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const cell = this.closest<HTMLElement>("[data-day-index]");
      const idx = Number(cell?.dataset.dayIndex ?? 0);
      const [left, top] = cell ? [(idx % 7) * 100, Math.floor(idx / 7) * 100] : [0, 0];
      const [width, height] = cell ? [100, 100] : [700, 600];
      return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top } as DOMRect;
    });
    const xOf = (day: number) => (Number(getDayCell(container, day)?.dataset.dayIndex) % 7) * 100 + 50;

    // grabbed on the 16th, dropped on the 20th: four days later
    const bar = getDragSource(container, "Conference");
    const target = getDayCell(container, 20);
    if (!target) throw new Error("No cell for day 20");
    await act(async () => {
      firePointer(bar, "pointerdown", xOf(16), 0);
      firePointer(target, "pointermove", xOf(20), 0);
      firePointer(target, "pointerup", xOf(20), 0);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    vi.restoreAllMocks();

    await waitFor(() => expect(onEventChange).toHaveBeenCalledTimes(1));
    const [, start, end] = onEventChange.mock.calls[0];
    expect(start).toEqual(new Date(2024, 4, 18, 18));
    expect(end).toEqual(new Date(2024, 4, 20, 12));
  });

  it("keeps a moved event to a time frame: its start and end in it, no past day", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2024, 4, 15, 10));
    const onEventChange = vi.fn();
    const items = [
      // Thursday 18:00 to Friday 09:00, Thursday 22:00 to Friday 02:00, Thursday 09:00
      { id: "s", title: "Shift", start: new Date(2024, 4, 16, 18), end: new Date(2024, 4, 17, 9) },
      { id: "d", title: "Deploy", start: new Date(2024, 4, 16, 22), end: new Date(2024, 4, 17, 2) },
      { id: "a", title: "Standup", start: new Date(2024, 4, 16, 9), end: new Date(2024, 4, 16, 9, 30) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        timeFrame={{ hourMin: 8, hourMax: 19 }}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        onEventChange={onEventChange}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );

    // jsdom has no layout: each day cell is 100×100px, by its index in the grid
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const cell = this.closest<HTMLElement>("[data-day-index]");
      const idx = Number(cell?.dataset.dayIndex ?? 0);
      const [left, top] = cell ? [(idx % 7) * 100, Math.floor(idx / 7) * 100] : [0, 0];
      const [width, height] = cell ? [100, 100] : [700, 600];
      return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top } as DOMRect;
    });
    const pointOf = (day: number) => {
      const idx = Number(getDayCell(container, day)?.dataset.dayIndex);
      return [(idx % 7) * 100 + 50, Math.floor(idx / 7) * 100 + 50] as const;
    };
    const move = async (title: string, from: number, to: number) => {
      const target = getDayCell(container, to);
      if (!target) throw new Error(`No cell for day ${to}`);
      await act(async () => {
        firePointer(getDragSource(container, title), "pointerdown", ...pointOf(from));
        firePointer(target, "pointermove", ...pointOf(to));
        firePointer(target, "pointerup", ...pointOf(to));
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    };

    try {
      // starts after 19:00; a past day
      await move("Deploy", 16, 21);
      await move("Standup", 16, 14);
      expect(onEventChange).not.toHaveBeenCalled();
      await move("Shift", 16, 21);
      expect(onEventChange).toHaveBeenCalledTimes(1);
      const [, start, end] = onEventChange.mock.calls[0];
      expect(start).toEqual(new Date(2024, 4, 21, 18));
      expect(end).toEqual(new Date(2024, 4, 22, 9));
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it("stretches an event under way by its end edge with a time frame, as on the timeline", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2024, 4, 15, 10));
    // jsdom has no layout: each day cell is 100×100px, by its index in the grid
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const cell = this.closest<HTMLElement>("[data-day-index]");
      const idx = Number(cell?.dataset.dayIndex ?? 0);
      const [left, top] = cell ? [(idx % 7) * 100, Math.floor(idx / 7) * 100] : [0, 0];
      const [width, height] = cell ? [100, 100] : [700, 600];
      return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top } as DOMRect;
    });
    const pointAt = (day: number) => {
      const cell = getDayCell(container, day);
      if (!cell) throw new Error(`No cell for day ${day}`);
      const idx = Number(cell.dataset.dayIndex);
      return { clientX: (idx % 7) * 100 + 50, clientY: Math.floor(idx / 7) * 100 + 50 };
    };

    const onEventChange = vi.fn();
    // Wednesday 09:00-11:00, under way at 10:00: its start is before now, its end edge moves
    const items = [{ id: "m", title: "Meeting", start: new Date(2024, 4, 15, 9), end: new Date(2024, 4, 15, 11) }];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        timeFrame={{ hourMin: 8, hourMax: 19 }}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        onEventChange={onEventChange}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );

    try {
      const handle = container.querySelector('[data-key="m"] [data-edge="end"]');
      if (!handle) throw new Error("No resize handle");
      fireEvent.pointerDown(handle, { button: 0, pointerId: 1, ...pointAt(15) });
      fireEvent.pointerMove(document, { pointerId: 1, ...pointAt(16) });
      expect(document.documentElement).not.toHaveClass("ww-cursor-not-allowed");
      fireEvent.pointerUp(document, { pointerId: 1, ...pointAt(16) });

      expect(onEventChange).toHaveBeenCalledTimes(1);
      const [, start, end] = onEventChange.mock.calls[0];
      expect(start).toEqual(new Date(2024, 4, 15, 9));
      expect(end).toEqual(new Date(2024, 4, 16, 11));
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it("refuses the calendar's own event dropped on a disabled day when the drag gives no payload to read", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2024, 4, 15, 10));
    // the calendar's drag type is random: made known here, as createEventDragType builds it
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const dragType = `application/x-weekwise-calendar-${(0.5).toString(36).slice(2)}${Date.now().toString(36)}`;
    const onEventChange = vi.fn();
    const items = [
      { id: "evt-1", title: "Standup", start: new Date(2024, 4, 15, 11, 0), end: new Date(2024, 4, 15, 12, 0) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        getIsDayDisabled={(day) => day.getDate() === 20}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        onEventChange={onEventChange}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );

    try {
      const dayCell = getDayCell(container, 20);
      if (!dayCell) throw new Error("No cell of May 20");
      // a native drag of the event: the calendar's pointer drag holds no payload of it
      const payload = JSON.stringify({ key: "evt-1", date: items[0].start.getTime() });
      dropOn(dayCell, {
        types: [dragType],
        items: [{ kind: "string", type: dragType }],
        getData: (type: string) => (type === dragType ? payload : ""),
      });
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(onEventChange).not.toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it("ignores drops that carry no event payload", async () => {
    const onEventChange = vi.fn();
    const { container } = renderWithLocalization(
      <Calendar view="month" defaultViewValue={FIXED_DATE} onEventChange={onEventChange} renderEvent={() => null} />
    );

    const dayCell = getDayCell(container, 15);
    expect(dayCell).not.toBeNull();

    const dataTransfer = {
      types: ["text/plain"],
      items: [{ kind: "string", type: "text/plain" }],
      getData: () => "plain text",
    };

    dropOn(dayCell!, dataTransfer);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onEventChange).not.toHaveBeenCalled();
  });

  it("moves an event chip dropped on another day", async () => {
    const onEventChange = vi.fn();
    const items = [
      { id: "evt-1", title: "Standup", start: new Date(2024, 4, 15, 9, 0), end: new Date(2024, 4, 15, 10, 0) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        onEventChange={onEventChange}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );

    const chip = getDragSource(container, "Standup");
    const dayCell = getDayCell(container, 20);
    if (!dayCell) throw new Error("No cell of May 20");

    await act(async () => {
      firePointer(chip, "pointerdown", 0, 0);
      firePointer(dayCell, "pointermove", 10, 10);
      firePointer(dayCell, "pointerup", 10, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onEventChange).toHaveBeenCalledTimes(1);
    const [item, start, end] = onEventChange.mock.calls[0];
    expect(item.id).toBe("evt-1");
    expect(start.getDate()).toBe(20);
    expect(start.getHours()).toBe(9);
    expect(start.getMinutes()).toBe(0);
    expect(end.getTime() - start.getTime()).toBe(60 * 60 * 1000);
  });

  it("draws the moved event in the grid and the grabbing cursor while dragging over a day cell", async () => {
    const items = [
      { id: "evt-1", title: "Standup", start: new Date(2024, 4, 15, 9, 0), end: new Date(2024, 4, 15, 10, 0) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );

    expect(screen.getAllByText("Standup")).toHaveLength(1);

    const chip = getDragSource(container, "Standup");
    const dayCell = getDayCell(container, 20);
    if (!dayCell) throw new Error("No cell of May 20");

    await act(async () => {
      firePointer(chip, "pointerdown", 0, 0);
      firePointer(dayCell, "pointermove", 10, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    // the event where it would move, besides the event itself
    expect(screen.getAllByText("Standup")).toHaveLength(2);
    expect(document.documentElement).toHaveClass("ww-cursor-grabbing");

    // Escape cancels the drag: the page gets its cursors back
    await act(async () => {
      fireEvent.keyDown(document, { key: "Escape" });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(document.documentElement).not.toHaveClass("ww-cursor-grabbing");
  });
});
