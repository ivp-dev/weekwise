import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import {
  createCalendar,
  createDragAndDropApi,
  type CalendarInstance,
  type CalendarOptions,
  type CalendarResource,
  type ResourceKey,
} from "../src";

type Item = { id: string; title: string; start: Date; end: Date; of?: ResourceKey[] };

const at = (hour: number, minute = 0) => new Date(2024, 4, 15, hour, minute);
const RESOURCES: CalendarResource[] = [
  { id: "anna", title: "Anna" },
  { id: "boris", title: "Boris" },
  { id: 3, title: "Room 3" },
];
const PLANNING: Item = { id: "planning", title: "Planning", start: at(11), end: at(12), of: ["anna", "boris"] };

let container: HTMLElement;
let calendar: CalendarInstance<Item>;

function mount(options: Partial<CalendarOptions<Item>> = {}) {
  calendar = createCalendar<Item>(container, {
    adapter: new DateFnsAdapter(),
    items: [PLANNING],
    view: "day",
    viewValue: at(0),
    resources: RESOURCES,
    eventResourceResolver: (item) => item.of,
    views: { day: { resources: true } },
    eventKeyResolver: (item) => item.id,
    eventTimeFrameResolver: (item) => ({ start: item.start, end: item.end }),
    renderEvent: (item) => item.title,
    ...options,
  });
}

const cards = () => [...container.querySelectorAll<HTMLElement>('[data-key="planning"]')];
const cardOf = (resource: string) => {
  const card = cards().find((element) => element.dataset.resource === resource);
  if (!card) throw new Error(`No card of ${resource}`);
  return card;
};
const columnNames = () =>
  [...container.querySelectorAll(".ww-dayweek__drawer")].map(
    (drawer) => drawer.closest('[role="group"]')?.getAttribute("aria-label")?.split(",")[0]
  );

/** A drag from `source` to (x, y): a column is 100px wide, a minute 1px. */
function drag(source: HTMLElement, from: [number, number], to: [number, number]) {
  const fire = (type: string, target: EventTarget, [clientX, clientY]: [number, number]) =>
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX,
        clientY,
        pointerId: 1,
        isPrimary: true,
        button: 0,
      })
    );
  fire("pointerdown", source, from);
  fire("pointermove", document, to);
  fire("pointerup", document, to);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(10));
  container = document.createElement("div");
  document.body.append(container);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const drawer = this.closest<HTMLElement>(".ww-dayweek__drawer");
    if (this.closest("[data-far]")) return new DOMRect(2000, 2000, 50, 50);
    return drawer ? new DOMRect(Number(drawer.dataset.index) * 100, 0, 100, 1440) : new DOMRect(0, 0, 1000, 1440);
  });
});

afterEach(() => {
  calendar.destroy();
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("resources", () => {
  it("splits the day into a column for each, and one for the events of none", () => {
    mount();
    expect(columnNames()).toEqual(["Anna", "Boris", "Room 3"]);
    expect(cards().map((card) => card.dataset.resource)).toEqual(["anna", "boris"]);

    calendar.update({ items: [{ ...PLANNING, of: undefined }] });
    expect(columnNames()).toEqual(["Anna", "Boris", "Room 3", "No resource"]);
    expect(cards().map((card) => card.dataset.resource)).toEqual([""]);
  });

  it("orders the columns of the week by day or by resource", () => {
    mount({ view: "week", views: { week: { resources: "byDay" } } });
    expect(columnNames().slice(0, 4)).toEqual(["Anna", "Boris", "Room 3", "Anna"]);
    expect(columnNames()).toHaveLength(21);

    calendar.update({ views: { week: { resources: "byResource" } } });
    expect(columnNames().slice(0, 8)).toEqual([...Array<string>(7).fill("Anna"), "Boris"]);
  });

  it("keeps a column a day in a view without its option", () => {
    mount({ views: {} });
    expect(container.querySelectorAll(".ww-dayweek__drawer")).toHaveLength(1);
    expect(cards()).toHaveLength(1);
  });

  it("reports everything a moved event belongs to", () => {
    const onEventChange = vi.fn();
    mount({ onEventChange });
    drag(cardOf("boris"), [150, 670], [250, 730]);
    expect(onEventChange.mock.calls).toEqual([[PLANNING, at(12), at(13), { allDay: false, resources: ["anna", 3] }]]);
  });

  it("reports the resource a new event is drawn in", () => {
    const onEventCreate = vi.fn();
    mount({ onEventCreate });
    const drawer = container.querySelector<HTMLElement>('.ww-dayweek__drawer[data-index="2"]');
    if (!drawer) throw new Error("No column");
    drag(drawer, [250, 840], [250, 899]);
    expect(onEventCreate.mock.calls).toEqual([[at(14), at(15), { allDay: false, resources: [3] }]]);
  });

  it("reports the resource something from elsewhere is dropped on", () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    mount({ dragAndDrop: store, acceptExternalDrop: () => true, onExternalDrop });
    const task = document.createElement("div");
    task.dataset.far = "";
    document.body.append(task);
    store.getState().registerDragSource(task, {
      getItems: () => [{ "text/plain": "Task" }],
      getAllowedDropOperations: () => ["copy"],
    });
    drag(task, [2010, 2010], [150, 840]);
    expect(onExternalDrop).toHaveBeenCalledWith(expect.objectContaining({ start: at(14), resources: ["boris"] }));
  });

  it("moves an event to the next resource by the keyboard", () => {
    const onEventChange = vi.fn();
    mount({ onEventChange });
    const press = (key: string) =>
      document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key, altKey: true, bubbles: true }));
    cardOf("boris").focus();
    // it is Anna's already, and there is nothing before her
    press("ArrowLeft");
    expect(onEventChange).not.toHaveBeenCalled();
    press("ArrowRight");
    expect(onEventChange).toHaveBeenCalledWith(PLANNING, at(11), at(12), { allDay: false, resources: ["anna", 3] });
  });

  it("says nothing of resources in a calendar without them", () => {
    const onEventChange = vi.fn();
    mount({ resources: undefined, onEventChange });
    drag(cards()[0], [50, 670], [50, 730]);
    expect(onEventChange.mock.calls[0]?.[3]).toEqual({ allDay: false });
  });
});
