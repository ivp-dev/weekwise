import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";

import { renderWithLocalization } from "./test-utils";

const FIXED_DATE = new Date(2024, 4, 15); // Wednesday, May 15 2024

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
      <Calendar view="month" defaultViewValue={FIXED_DATE} onEventCreate={onEventCreate}>
        {() => null}
      </Calendar>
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

  it("does not create events on disabled days", () => {
    const onEventCreate = vi.fn();
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        onEventCreate={onEventCreate}
        getIsDayDisabled={(date) => date.getDate() === 15}
      >
        {() => null}
      </Calendar>
    );

    fireEvent.doubleClick(getDayCell(container, 15)!);
    expect(onEventCreate).not.toHaveBeenCalled();

    fireEvent.doubleClick(getDayCell(container, 20)!);
    expect(onEventCreate).toHaveBeenCalledTimes(1);
  });

  it("does not create events when the calendar is disabled", () => {
    const onEventCreate = vi.fn();
    const { container } = renderWithLocalization(
      <Calendar view="month" defaultViewValue={FIXED_DATE} disabled onEventCreate={onEventCreate}>
        {() => null}
      </Calendar>
    );

    fireEvent.doubleClick(getDayCell(container, 15)!);
    expect(onEventCreate).not.toHaveBeenCalled();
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
      >
        {(item) => <span>{item.title}</span>}
      </Calendar>
    );

    expect(screen.getByText("Event 1")).toBeInTheDocument();
    expect(screen.getByText("Event 2")).toBeInTheDocument();
    expect(screen.getByText("Event 3")).toBeInTheDocument();
    expect(screen.queryByText("Event 4")).not.toBeInTheDocument();
    expect(screen.getByText("+1 more")).toBeInTheDocument();
  });

  it("moves an event to another day when dropped", async () => {
    const onEventChange = vi.fn();
    const items = [
      { id: "evt-1", title: "Standup", start: new Date(2024, 4, 13, 9, 0), end: new Date(2024, 4, 13, 9, 30) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        onEventChange={onEventChange}
      >
        {(item) => <span>{item.title}</span>}
      </Calendar>
    );

    const dayCell = getDayCell(container, 20);
    expect(dayCell).not.toBeNull();

    const dataTransfer = {
      types: ["event"],
      items: [{ kind: "string", type: "event" }],
      getData: (_type: string) =>
        JSON.stringify({
          key: "evt-1",
          date: new Date(2024, 4, 13, 9, 0),
          start: 540,
          duration: 30,
          value: items[0],
        }),
    };

    const event = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
    dayCell!.dispatchEvent(event);

    await waitFor(() => expect(onEventChange).toHaveBeenCalledTimes(1));
    const [item, start, end] = onEventChange.mock.calls[0];
    expect(item.id).toBe("evt-1");
    expect(start.getDate()).toBe(20);
    expect(start.getHours()).toBe(9);
    expect(start.getMinutes()).toBe(0);
    expect(end.getTime() - start.getTime()).toBe(30 * 60 * 1000);
  });

  it("shows a multi-day event in every day it covers", () => {
    const items = [
      // starts in April, before the visible grid's first day
      { id: "trip", title: "Trip", start: new Date(2024, 3, 20, 10), end: new Date(2024, 4, 2, 12) },
      { id: "conf", title: "Conference", start: new Date(2024, 4, 14, 18), end: new Date(2024, 4, 16, 12) },
    ];
    renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        startWeek={1}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
      >
        {(item) => <span>{item.title}</span>}
      </Calendar>
    );

    // grid: Mon 29 April – Sun 9 June
    expect(screen.getAllByText("Trip")).toHaveLength(4);
    const parts = screen.getAllByText("Conference").map((element) => element.parentElement!);
    expect(parts).toHaveLength(3);
    expect(parts.map((part) => [part.hasAttribute("data-continues-before"), part.hasAttribute("data-continues-after")])).toEqual([
      [false, true],
      [true, true],
      [true, false],
    ]);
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
      >
        {(item) => <span>{item.title}</span>}
      </Calendar>
    );

    // grabbed on the 16th, dropped on the 20th: four days later
    const dataTransfer = {
      types: ["event"],
      items: [{ kind: "string", type: "event" }],
      getData: () => JSON.stringify({ key: "conf", date: items[0].start, day: new Date(2024, 4, 16).getTime() }),
    };
    const event = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
    getDayCell(container, 20)!.dispatchEvent(event);

    await waitFor(() => expect(onEventChange).toHaveBeenCalledTimes(1));
    const [, start, end] = onEventChange.mock.calls[0];
    expect(start).toEqual(new Date(2024, 4, 18, 18));
    expect(end).toEqual(new Date(2024, 4, 20, 12));
  });

  it("ignores drops that carry no event payload", async () => {
    const onEventChange = vi.fn();
    const { container } = renderWithLocalization(
      <Calendar view="month" defaultViewValue={FIXED_DATE} onEventChange={onEventChange}>
        {() => null}
      </Calendar>
    );

    const dayCell = getDayCell(container, 15);
    expect(dayCell).not.toBeNull();

    const dataTransfer = {
      types: ["text/plain"],
      items: [{ kind: "string", type: "text/plain" }],
      getData: () => "plain text",
    };

    const event = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
    dayCell!.dispatchEvent(event);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onEventChange).not.toHaveBeenCalled();
  });

  it("serializes the event payload when an event chip drag starts", () => {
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
      >
        {(item) => <span>{item.title}</span>}
      </Calendar>
    );

    const chip = [...container.querySelectorAll('[draggable="true"]')].find((el) =>
      el.textContent?.includes("Standup")
    );
    expect(chip).toBeDefined();

    const added: Array<[string, string]> = [];
    const dataTransfer = {
      items: {
        add: (data: string, type: string) => {
          added.push([data, type]);
        },
      },
      setDragImage: () => {},
      setData: () => {},
      effectAllowed: "none",
    };

    const event = new Event("dragstart", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
    act(() => {
      chip!.dispatchEvent(event);
    });

    expect(added.length).toBeGreaterThan(0);
    const [data, type] = added[0];
    expect(type).toBe("event");
    const parsed = JSON.parse(data);
    expect(parsed.key).toBe("evt-1");
    expect(parsed.value.title).toBe("Standup");

    // end the drag so the shared drag-and-drop store resets
    const endDataTransfer = {
      items: { add: () => {} },
      setDragImage: () => {},
      setData: () => {},
      effectAllowed: "none",
    };
    const endEvent = new Event("dragend", { bubbles: true, cancelable: true });
    Object.defineProperty(endEvent, "dataTransfer", { value: endDataTransfer });
    act(() => {
      chip!.dispatchEvent(endEvent);
    });
  });

  it("renders the drag overlay ghost while dragging over a day cell", async () => {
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
      >
        {(item) => <span>{item.title}</span>}
      </Calendar>
    );

    expect(screen.getAllByText("Standup")).toHaveLength(1);

    const chip = [...container.querySelectorAll('[draggable="true"]')].find((el) =>
      el.textContent?.includes("Standup")
    )!;
    const dayCell = getDayCell(container, 20)!;

    const startDataTransfer = {
      items: { add: () => {} },
      setDragImage: () => {},
      setData: () => {},
      effectAllowed: "none",
    };
    const dragDataTransfer = {
      types: ["event"],
      items: [{ kind: "string", type: "event" }],
      effectAllowed: "all",
      getData: () =>
        JSON.stringify({
          key: "evt-1",
          date: items[0].start,
          start: 540,
          duration: 60,
          value: items[0],
        }),
    };

    const startEvent = new Event("dragstart", { bubbles: true, cancelable: true });
    Object.defineProperty(startEvent, "dataTransfer", { value: startDataTransfer });
    const enterEvent = new Event("dragenter", { bubbles: true, cancelable: true });
    Object.defineProperty(enterEvent, "dataTransfer", { value: dragDataTransfer });
    const overEvent = new Event("dragover", { bubbles: true, cancelable: true });
    Object.defineProperty(overEvent, "dataTransfer", { value: dragDataTransfer });

    await act(async () => {
      chip.dispatchEvent(startEvent);
      dayCell.dispatchEvent(enterEvent);
      dayCell.dispatchEvent(overEvent);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    // the ghost renders the event inside the viewport portal
    expect(screen.getAllByText("Standup")).toHaveLength(2);

    const endDataTransfer = {
      items: { add: () => {} },
      setDragImage: () => {},
      setData: () => {},
      effectAllowed: "none",
    };
    const endEvent = new Event("dragend", { bubbles: true, cancelable: true });
    Object.defineProperty(endEvent, "dataTransfer", { value: endDataTransfer });
    await act(async () => {
      chip.dispatchEvent(endEvent);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  });
});