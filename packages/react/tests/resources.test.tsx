import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import { createDragAndDropApi, type CalendarResource, type ResourceKey } from "../src";

import { firePointer, LocalizationWrapper, renderWithLocalization } from "./test-utils";

type Item = { id: string; title: string; start: Date; end: Date; of?: ResourceKey[] };

const at = (hour: number, minute = 0) => new Date(2024, 4, 15, hour, minute);
const RESOURCES: CalendarResource[] = [
  { id: "anna", title: "Anna" },
  { id: "boris", title: "Boris" },
  { id: 3, title: "Room 3" },
];
const PLANNING: Item = { id: "planning", title: "Planning", start: at(11), end: at(12), of: ["anna", "boris"] };

function renderCalendar(props: Partial<Parameters<typeof Calendar<Item>>[0]> = {}) {
  const { container } = renderWithLocalization(
    <Calendar<Item>
      view="day"
      defaultViewValue={at(0)}
      items={[PLANNING]}
      resources={RESOURCES}
      eventResourceResolver={(item) => item.of}
      views={{ day: { resources: true, hourHeight: 60 } }}
      eventKeyResolver={(item) => item.id}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      renderEvent={(item) => <span>{item.title}</span>}
      {...props}
    />
  );
  const columns = () => [...container.querySelectorAll<HTMLElement>('[role="group"][aria-label*=","]')];
  const columnNames = () => columns().map((column) => column.getAttribute("aria-label")?.split(",")[0]);
  const cards = () => [...container.querySelectorAll<HTMLElement>('[data-key="planning"]')];
  const cardOf = (resource: string) => {
    const card = cards().find((element) => element.dataset.resource === resource);
    if (!card) throw new Error(`No card of ${resource}`);
    return card;
  };
  return { container, columns, columnNames, cards, cardOf };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A pointer drag from `source` to (x, y) over `target`: a column is 100px wide, a minute 1px. */
async function drag(source: Element, [x0, y0]: [number, number], target: Element, [x, y]: [number, number]) {
  await act(async () => {
    firePointer(source, "pointerdown", x0, y0);
    firePointer(target, "pointermove", x, y);
    await settle();
  });
  await act(async () => {
    firePointer(target, "pointerup", x, y);
    await settle();
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(10));
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const column = this.closest('[role="group"][aria-label*=","]');
    if (!column) return new DOMRect(0, 0, 1000, 1440);
    const left = [...document.querySelectorAll('[role="group"][aria-label*=","]')].indexOf(column) * 100;
    // the only event there is
    return this.closest('[data-key="planning"]') ? new DOMRect(left, 660, 100, 60) : new DOMRect(left, 0, 100, 1440);
  });
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("resources", () => {
  it("splits the day into a column for each, and one for the events of none", () => {
    const { columnNames, cards } = renderCalendar();
    expect(columnNames()).toEqual(["Anna", "Boris", "Room 3"]);
    expect(cards().map((card) => card.dataset.resource)).toEqual(["anna", "boris"]);

    const other = renderCalendar({ items: [{ ...PLANNING, of: undefined }] });
    expect(other.columnNames()).toEqual(["Anna", "Boris", "Room 3", "No resource"]);
    expect(other.cards().map((card) => card.dataset.resource)).toEqual([""]);
  });

  it("orders the columns of the week by day or by resource", () => {
    const byDay = renderCalendar({ view: "week", views: { week: { resources: "byDay" } } });
    expect(byDay.columnNames().slice(0, 4)).toEqual(["Anna", "Boris", "Room 3", "Anna"]);
    expect(byDay.columnNames()).toHaveLength(21);

    const byResource = renderCalendar({ view: "week", views: { week: { resources: "byResource" } } });
    expect(byResource.columnNames().slice(0, 8)).toEqual([...Array<string>(7).fill("Anna"), "Boris"]);
  });

  it("keeps a column a day in a view without its option", () => {
    const { cards } = renderCalendar({ views: {} });
    expect(cards()).toHaveLength(1);
  });

  it("reports everything a moved event belongs to", async () => {
    const onEventChange = vi.fn();
    const { columns, cardOf } = renderCalendar({ onEventChange });
    const source = cardOf("boris").closest("[data-drag-source]") ?? cardOf("boris").querySelector("[data-drag-source]");
    if (!source) throw new Error("No drag source");
    await drag(source, [150, 670], columns()[2], [250, 730]);
    expect(onEventChange.mock.calls).toEqual([[PLANNING, at(12), at(13), { allDay: false, resources: ["anna", 3] }]]);
  });

  it("reports the resource something from elsewhere is dropped on", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    const { columns } = renderCalendar({ dragAndDrop: store, acceptExternalDrop: () => true, onExternalDrop });
    const task = document.createElement("div");
    document.body.append(task);
    store.getState().registerDragSource(task, {
      getItems: () => [{ "text/plain": "Task" }],
      getAllowedDropOperations: () => ["copy"],
    });
    await drag(task, [2010, 2010], columns()[1], [150, 840]);
    expect(onExternalDrop).toHaveBeenCalledWith(expect.objectContaining({ start: at(14), resources: ["boris"] }));
  });

  it("moves an event to the next resource by the keyboard", () => {
    const onEventChange = vi.fn();
    const { cardOf } = renderCalendar({ onEventChange });
    const root = cardOf("boris");
    const card = root.matches('[role="button"]') ? root : root.querySelector<HTMLElement>('[role="button"]');
    if (!card) throw new Error("No card");
    act(() => card.focus());
    // it is Anna's already, and there is nothing before her
    fireEvent.keyDown(card, { key: "ArrowLeft", altKey: true });
    expect(onEventChange).not.toHaveBeenCalled();
    fireEvent.keyDown(card, { key: "ArrowRight", altKey: true });
    expect(onEventChange).toHaveBeenCalledWith(PLANNING, at(11), at(12), { allDay: false, resources: ["anna", 3] });
  });

  it("scrolls the row of all-day events with the timeline, shown later too", () => {
    const calendar = (props: Partial<Parameters<typeof Calendar<Item>>[0]> = {}) => (
      <LocalizationWrapper>
        <Calendar<Item>
          view="day"
          defaultViewValue={at(0)}
          items={[PLANNING]}
          resources={RESOURCES}
          eventResourceResolver={(item) => item.of}
          views={{ day: { resources: true } }}
          eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
          {...props}
        />
      </LocalizationWrapper>
    );
    const { container, rerender } = render(calendar());
    rerender(calendar({ eventAllDayResolver: () => false }));
    const timeline = container.querySelector("[data-ww-scroll]");
    const row = container.querySelector('[class*="allDay"]');
    if (!timeline || !row) throw new Error("No timeline or row");
    timeline.scrollLeft = 120;
    fireEvent.scroll(timeline);
    expect(row.scrollLeft).toBe(120);
  });

  it("says nothing of resources in a calendar without them", () => {
    const onEventChange = vi.fn();
    const { container } = renderCalendar({ resources: undefined, onEventChange });
    const card = container.querySelector<HTMLElement>(
      '[data-key="planning"][role="button"], [data-key="planning"] [role="button"]'
    );
    if (!card) throw new Error("No card");
    act(() => card.focus());
    fireEvent.keyDown(card, { key: "ArrowDown", altKey: true });
    expect(onEventChange.mock.calls[0]?.[3]).toEqual({ allDay: false });
  });
});
