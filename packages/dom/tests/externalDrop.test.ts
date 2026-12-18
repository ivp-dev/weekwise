import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";
import type { TextDropItem } from "@weekwise/dnd";

import {
  createCalendar,
  createDragAndDropApi,
  WEEKWISE_EVENT_TYPE,
  type CalendarInstance,
  type CalendarOptions,
  type ExternalDrop,
} from "../src";

type Item = { id: string; title: string; start: Date; end: Date };

// Wednesday 15 May 2024, 10:00. Week (Mon start) = 13…19 May.
const NOW = new Date(2024, 4, 15, 10, 0);
const ITEMS: Item[] = [{ id: "b", title: "Review", start: new Date(2024, 4, 16, 14), end: new Date(2024, 4, 16, 15) }];
const TASK = "application/x-task";

let container: HTMLElement;
const calendars: CalendarInstance<Item>[] = [];

function mount(options: Partial<CalendarOptions<Item>> = {}, into = container) {
  const calendar = createCalendar<Item>(into, {
    adapter: new DateFnsAdapter(),
    items: ITEMS,
    eventKeyResolver: (item) => item.id,
    eventTimeFrameResolver: (item) => ({ start: item.start, end: item.end }),
    renderEvent: (item) => item.title,
    ...options,
  });
  calendars.push(calendar);
  return calendar;
}

const $ = (selector: string, root: ParentNode = container) => {
  const element = root.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`No ${selector}`);
  return element;
};

// jsdom has no layout: 1px = 1 minute on the timeline, day columns 100px wide, month cells 100×100px.
// An element marked `data-far` is far from the calendar.
function mockLayout() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const el = this as HTMLElement;
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
    if (el.closest("[data-far]")) return rect(2000, 2000, 50, 50);
    const drawer = el.closest<HTMLElement>(".ww-dayweek__drawer");
    if (drawer) return rect(Number(drawer.dataset.index) * 100, 0, 100, 1440);
    const day = el.closest<HTMLElement>(".ww-month__day");
    if (day) {
      const idx = Number(day.dataset.index);
      return rect((idx % 7) * 100, Math.floor(idx / 7) * 100, 100, 100);
    }
    return rect(0, 0, 1000, 1440);
  });
}

function pointer(type: string, target: EventTarget, x: number, y: number) {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      isPrimary: true,
      button: 0,
    })
  );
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

/** A native drag from another app over `target`, dropped there. */
function nativeDrop(target: Element, data: Record<string, string>, x: number, y: number) {
  const transfer = dataTransfer(data);
  for (const type of ["dragenter", "dragover", "drop"]) {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
    Object.defineProperty(event, "dataTransfer", { value: transfer });
    target.dispatchEvent(event);
  }
}

/** A task of the page, a drag source of `store`. */
function task(store: ReturnType<typeof createDragAndDropApi>, id: string) {
  const element = document.createElement("div");
  element.dataset.far = "";
  document.body.append(element);
  store.getState().registerDragSource(element, {
    getItems: () => [{ [TASK]: id }],
    getAllowedDropOperations: () => ["copy"],
  });
  return element;
}

const textOf = (drop: ExternalDrop, type: string) => (drop.items[0] as TextDropItem).getText(type);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  container = document.createElement("div");
  document.body.append(container);
  mockLayout();
});

afterEach(() => {
  calendars.splice(0).forEach((calendar) => calendar.destroy());
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("drops from elsewhere", () => {
  it("makes a task of the page dropped on the timeline an hour from the step under the pointer", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    mount({ dragAndDrop: store, acceptExternalDrop: (types) => types.has(TASK), onExternalDrop });

    pointer("pointerdown", task(store, "t1"), 2010, 2010);
    pointer("pointermove", document, 450, 610);
    // where it would go
    expect($(".ww-dayweek__drawer[data-index='4'] .ww-dayweek__spotlight").style.top).toBe("600px");
    pointer("pointerup", document, 450, 610);

    expect(onExternalDrop).toHaveBeenCalledTimes(1);
    const [drop] = onExternalDrop.mock.calls[0] as [ExternalDrop];
    expect(drop).toMatchObject({ start: new Date(2024, 4, 17, 10), end: new Date(2024, 4, 17, 11), allDay: false });
    expect(await textOf(drop, TASK)).toBe("t1");
    expect(container.querySelector(".ww-dayweek__spotlight")).toBeNull();
  });

  it("lasts externalDropDuration", () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    mount({ dragAndDrop: store, acceptExternalDrop: () => true, onExternalDrop, externalDropDuration: 30 });

    pointer("pointerdown", task(store, "t1"), 2010, 2010);
    pointer("pointermove", document, 150, 540);
    pointer("pointerup", document, 150, 540);

    expect(onExternalDrop).toHaveBeenCalledWith(
      expect.objectContaining({ start: new Date(2024, 4, 14, 9), end: new Date(2024, 4, 14, 9, 30) })
    );
  });

  it("takes text from another app on a day of the month as an all-day event", async () => {
    const onExternalDrop = vi.fn();
    mount({ view: "month", acceptExternalDrop: (types) => types.has("text/plain"), onExternalDrop });

    // 16 May is the 18th cell of the grid that starts on Monday 29 April
    const cell = $(".ww-month__day[data-index='17']");
    nativeDrop(cell, { "text/plain": "Call Bob" }, 350, 250);

    expect(onExternalDrop).toHaveBeenCalledTimes(1);
    const [drop] = onExternalDrop.mock.calls[0] as [ExternalDrop];
    expect(drop).toMatchObject({ start: new Date(2024, 4, 16), end: new Date(2024, 4, 17), allDay: true });
    expect(await textOf(drop, "text/plain")).toBe("Call Bob");
  });

  it("leaves a drag it does not accept to the page", () => {
    const onExternalDrop = vi.fn();
    mount({ view: "month", acceptExternalDrop: (types) => types.has(TASK), onExternalDrop });
    const cell = $(".ww-month__day[data-index='17']");
    const over = new MouseEvent("dragover", { bubbles: true, cancelable: true });
    Object.defineProperty(over, "dataTransfer", { value: dataTransfer({ "text/plain": "x" }) });

    nativeDrop(cell, { "text/plain": "Call Bob" }, 350, 250);
    cell.dispatchEvent(over);

    expect(onExternalDrop).not.toHaveBeenCalled();
    expect(over.defaultPrevented).toBe(false);
  });

  it("takes nothing without acceptExternalDrop", () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    mount({ dragAndDrop: store, onExternalDrop });

    pointer("pointerdown", task(store, "t1"), 2010, 2010);
    pointer("pointermove", document, 450, 610);
    pointer("pointerup", document, 450, 610);

    expect(onExternalDrop).not.toHaveBeenCalled();
  });
});

describe("events dragged out", () => {
  it("carries the event to a drop target of the page", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onEventChange = vi.fn();
    mount({ dragAndDrop: store, onEventChange });
    const target = document.createElement("div");
    target.dataset.far = "";
    document.body.append(target);
    const onDrop = vi.fn();
    store.getState().registerDropTarget(target, {
      data: {},
      getDropOperation: (types) => (types.has(WEEKWISE_EVENT_TYPE) ? "move" : "cancel"),
      onDrop,
    });

    pointer("pointerdown", $(".ww-event[data-key='b'] .ww-event__content"), 350, 850);
    pointer("pointermove", document, 2010, 2010);
    pointer("pointerup", document, 2010, 2010);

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
    mount({ dragAndDrop: store, onEventChange });
    const other = document.createElement("div");
    other.dataset.far = "";
    document.body.append(other);
    const onExternalDrop = vi.fn();
    const onOtherChange = vi.fn();
    mount(
      {
        items: [],
        view: "month",
        dragAndDrop: store,
        acceptExternalDrop: (types) => types.has(WEEKWISE_EVENT_TYPE),
        onExternalDrop,
        onEventChange: onOtherChange,
      },
      other
    );
    // the other calendar's first month cell is where the pointer lands
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      const el = this as HTMLElement;
      const rect = (left: number, top: number, width: number, height: number) =>
        ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
      const day = el.closest<HTMLElement>(".ww-month__day");
      if (day && other.contains(day)) return rect(2000 + Number(day.dataset.index) * 10, 2000, 10, 10);
      if (other.contains(el)) return rect(2000, 2000, 1000, 1000);
      const drawer = el.closest<HTMLElement>(".ww-dayweek__drawer");
      if (drawer) return rect(Number(drawer.dataset.index) * 100, 0, 100, 1440);
      return rect(0, 0, 1000, 1440);
    });

    pointer("pointerdown", $(".ww-event[data-key='b'] .ww-event__content"), 350, 850);
    pointer("pointermove", document, 2025, 2005);
    pointer("pointerup", document, 2025, 2005);

    expect(onExternalDrop).toHaveBeenCalledTimes(1);
    const [drop] = onExternalDrop.mock.calls[0] as [ExternalDrop];
    expect(JSON.parse(await textOf(drop, WEEKWISE_EVENT_TYPE))).toMatchObject({ key: "b" });
    expect(onEventChange).not.toHaveBeenCalled();
    expect(onOtherChange).not.toHaveBeenCalled();
  });
});
