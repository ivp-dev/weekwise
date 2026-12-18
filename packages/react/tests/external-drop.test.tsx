import { act, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TextDropItem } from "@weekwise/dnd";

import Calendar from "../src/Calendar";
import { createDragAndDropApi, WEEKWISE_EVENT_TYPE, type ExternalDrop } from "../src";

import { firePointer, getDragSource, renderWithLocalization } from "./test-utils";

type Item = { id: string; title: string; start: Date; end: Date };

// Wednesday 15 May 2024, 10:00. Week (Mon start) = 13…19 May.
const NOW = new Date(2024, 4, 15, 10, 0);
const ITEMS: Item[] = [{ id: "b", title: "Review", start: new Date(2024, 4, 16, 14), end: new Date(2024, 4, 16, 15) }];
const TASK = "application/x-task";

type Store = ReturnType<typeof createDragAndDropApi>;

function renderCalendar(props: Partial<Parameters<typeof Calendar<Item>>[0]> = {}) {
  return renderWithLocalization(
    <Calendar<Item>
      view="week"
      defaultViewValue={NOW}
      items={ITEMS}
      eventKeyResolver={(item) => item.id}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      renderEvent={(item) => <span>{item.title}</span>}
      {...props}
    />
  );
}

// jsdom has no layout: a day of the week is a 100px wide column from the top of the page. An hour
// row is 44px there, so a minute is 44/60px.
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

/** The column of a day of the week, by its number: 5 is Friday. */
function dayColumn(container: HTMLElement, day: number) {
  const element = container.querySelector<HTMLElement>(`[id="${day}"]`);
  if (!element) throw new Error(`No column of day ${day}`);
  return element;
}

/** A task of the page, a drag source of `store`. */
function task(store: Store, id: string) {
  const element = document.createElement("div");
  document.body.append(element);
  store.getState().registerDragSource(element, {
    getItems: () => [{ [TASK]: id }],
    getAllowedDropOperations: () => ["copy"],
  });
  return element;
}

/** A drag's data as the browser hands it over from another app: its types and their strings. */
function dataTransfer(data: Record<string, string>) {
  return {
    types: Object.keys(data),
    items: Object.keys(data).map((type) => ({ kind: "string", type })),
    getData: (type: string) => data[type] ?? "",
    effectAllowed: "copy",
    dropEffect: "none",
  };
}

/** A native drag from another app over `target`, dropped there; the last dragover is returned. */
function nativeDrop(target: Element, data: Record<string, string>) {
  const transfer = dataTransfer(data);
  let over: Event | undefined;
  for (const type of ["dragenter", "dragover", "drop"]) {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: transfer });
    target.dispatchEvent(event);
    if (type === "dragover") over = event;
  }
  return over;
}

/** A pointer drag from `source` to (x, y) over `target`, dropped there. */
async function drag(source: Element, target: Element, x: number, y: number) {
  await act(async () => {
    firePointer(source, "pointerdown", 2000, 2000);
    firePointer(target, "pointermove", x, y);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await act(async () => {
    firePointer(target, "pointerup", x, y);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function getDayCell(container: HTMLElement, day: number) {
  for (const element of container.querySelectorAll<HTMLElement>('[class*="dayNumber"]')) {
    if (element.textContent?.trim() === String(day) && element.parentElement) return element.parentElement;
  }
  throw new Error(`No cell of day ${day}`);
}

const textOf = (drop: ExternalDrop, type: string) => (drop.items[0] as TextDropItem).getText(type);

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

describe("drops from elsewhere", () => {
  it("makes a task of the page dropped on the timeline an hour from the step under the pointer", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    const { container } = renderCalendar({
      dragAndDrop: store,
      acceptExternalDrop: (types) => types.has(TASK),
      onExternalDrop,
    });
    const friday = dayColumn(container, 5);

    await act(async () => {
      firePointer(task(store, "t1"), "pointerdown", 2000, 2000);
      firePointer(friday, "pointermove", 550, y(10 * 60 + 5));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    // where it would go
    expect(friday.querySelector('[class*="spotlight"]')).not.toBeNull();

    await act(async () => {
      firePointer(friday, "pointerup", 550, y(10 * 60 + 5));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onExternalDrop).toHaveBeenCalledTimes(1);
    const [drop] = onExternalDrop.mock.calls[0] as [ExternalDrop];
    expect(drop).toMatchObject({ start: new Date(2024, 4, 17, 10), end: new Date(2024, 4, 17, 11), allDay: false });
    expect(await textOf(drop, TASK)).toBe("t1");
    expect(friday.querySelector('[class*="spotlight"]')).toBeNull();
  });

  it("lasts externalDropDuration", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    const { container } = renderCalendar({
      dragAndDrop: store,
      acceptExternalDrop: () => true,
      onExternalDrop,
      externalDropDuration: 30,
    });

    await drag(task(store, "t1"), dayColumn(container, 2), 150, y(9 * 60 + 5));

    expect(onExternalDrop).toHaveBeenCalledWith(
      expect.objectContaining({ start: new Date(2024, 4, 14, 9), end: new Date(2024, 4, 14, 9, 30) })
    );
  });

  it("takes text from another app on a day of the month as an all-day event", async () => {
    const onExternalDrop = vi.fn();
    const { container } = renderCalendar({
      view: "month",
      acceptExternalDrop: (types) => types.has("text/plain"),
      onExternalDrop,
    });

    await act(async () => {
      nativeDrop(getDayCell(container, 16), { "text/plain": "Call Bob" });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onExternalDrop).toHaveBeenCalledTimes(1);
    const [drop] = onExternalDrop.mock.calls[0] as [ExternalDrop];
    expect(drop).toMatchObject({ start: new Date(2024, 4, 16), end: new Date(2024, 4, 17), allDay: true });
    expect(await textOf(drop, "text/plain")).toBe("Call Bob");
  });

  it("leaves a drag it does not accept to the page", async () => {
    const onExternalDrop = vi.fn();
    const { container } = renderCalendar({
      view: "month",
      acceptExternalDrop: (types) => types.has(TASK),
      onExternalDrop,
    });

    let over: Event | undefined;
    await act(async () => {
      over = nativeDrop(getDayCell(container, 16), { "text/plain": "Call Bob" });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onExternalDrop).not.toHaveBeenCalled();
    expect(over?.defaultPrevented).toBe(false);
  });

  it("takes nothing without acceptExternalDrop", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    const { container } = renderCalendar({ dragAndDrop: store, onExternalDrop });

    await drag(task(store, "t1"), dayColumn(container, 5), 550, y(10 * 60 + 5));

    expect(onExternalDrop).not.toHaveBeenCalled();
  });
});

describe("events dragged out", () => {
  it("carries the event to a drop target of the page", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onEventChange = vi.fn();
    const { container } = renderCalendar({ dragAndDrop: store, onEventChange });
    const target = document.createElement("div");
    document.body.append(target);
    const onDrop = vi.fn();
    store.getState().registerDropTarget(target, {
      data: {},
      getDropOperation: (types) => (types.has(WEEKWISE_EVENT_TYPE) ? "move" : "cancel"),
      onDrop,
    });

    const event = getDragSource(container, "Review");
    await act(async () => {
      firePointer(event, "pointerdown", 350, 850);
      firePointer(target, "pointermove", 2000, 2000);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      firePointer(target, "pointerup", 2000, 2000);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onDrop).toHaveBeenCalledTimes(1);
    const [{ items }] = onDrop.mock.calls[0] as [{ items: TextDropItem[] }];
    expect(JSON.parse(await items[0].getText(WEEKWISE_EVENT_TYPE))).toEqual({
      key: "b",
      start: new Date(2024, 4, 16, 14).getTime(),
      end: new Date(2024, 4, 16, 15).getTime(),
      allDay: false,
    });
    expect(onEventChange).not.toHaveBeenCalled();
  });

  it("drops an event of one calendar on another sharing the store as a drop from elsewhere", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onEventChange = vi.fn();
    const onExternalDrop = vi.fn();
    const onOtherChange = vi.fn();
    const { container } = renderCalendar({ dragAndDrop: store, onEventChange });
    const { container: other } = renderCalendar({
      items: [],
      view: "month",
      dragAndDrop: store,
      acceptExternalDrop: (types) => types.has(WEEKWISE_EVENT_TYPE),
      onExternalDrop,
      onEventChange: onOtherChange,
    });

    const event = getDragSource(container, "Review");
    const cell = getDayCell(other, 20);
    await act(async () => {
      firePointer(event, "pointerdown", 350, 850);
      firePointer(cell, "pointermove", 2000, 2000);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      firePointer(cell, "pointerup", 2000, 2000);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onExternalDrop).toHaveBeenCalledTimes(1);
    const [drop] = onExternalDrop.mock.calls[0] as [ExternalDrop];
    expect(drop).toMatchObject({ start: new Date(2024, 4, 20), allDay: true });
    expect(JSON.parse(await textOf(drop, WEEKWISE_EVENT_TYPE))).toMatchObject({ key: "b" });
    expect(onEventChange).not.toHaveBeenCalled();
    expect(onOtherChange).not.toHaveBeenCalled();
  });
});
