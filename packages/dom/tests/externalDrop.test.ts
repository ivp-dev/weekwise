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
    // the row of all-day events is 100px tall above the timeline
    const allDayCell = el.closest<HTMLElement>(".ww-allday__cell");
    if (allDayCell) return rect(Number(allDayCell.dataset.index) * 100, -100, 100, 100);
    if (el.closest(".ww-allday")) return rect(0, -100, 700, 100);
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

/** A task of the page, a drag source of `store`; `extra` items go with it. */
function task(store: ReturnType<typeof createDragAndDropApi>, id: string, extra: Record<string, string> = {}) {
  const element = document.createElement("div");
  element.dataset.far = "";
  document.body.append(element);
  store.getState().registerDragSource(element, {
    getItems: () => [{ [TASK]: id, ...extra }],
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

  it("refuses an all-day event of another calendar on the row of all-day events over a disabled day", () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    mount({
      dragAndDrop: store,
      eventAllDayResolver: () => false,
      acceptExternalDrop: () => true,
      onExternalDrop,
      getIsDayDisabled: (day) => day.getDate() === 15,
    });
    // three days, Tuesday to Thursday, over the disabled Wednesday
    const offsite = JSON.stringify({
      key: "o",
      start: +new Date(2024, 4, 14),
      end: +new Date(2024, 4, 17),
      allDay: true,
    });
    const source = task(store, "t1", { [WEEKWISE_EVENT_TYPE]: offsite });

    pointer("pointerdown", source, 2010, 2010);
    pointer("pointermove", document, 150, -50);
    expect(container.querySelector(".ww-allday__draft")).toBeNull();
    pointer("pointerup", document, 150, -50);
    expect(onExternalDrop).not.toHaveBeenCalled();

    // from Thursday it covers no disabled day
    pointer("pointerdown", source, 2010, 2010);
    pointer("pointermove", document, 350, -50);
    pointer("pointerup", document, 350, -50);
    expect(onExternalDrop).toHaveBeenCalledWith(
      expect.objectContaining({ start: new Date(2024, 4, 16), end: new Date(2024, 4, 19), allDay: true })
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

  it("lets a drag from another app through the month's bars to the days while it is over them", () => {
    mount({
      view: "month",
      acceptExternalDrop: (types) => types.has("text/plain"),
      onExternalDrop: () => {},
      renderExternalDrop: () => "Drop",
      getIsDayDisabled: (day) => day.getDate() === 14,
    });
    const fire = (index: number, type: string) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, "dataTransfer", { value: dataTransfer({ "text/plain": "Call Bob" }) });
      $(`.ww-month__day[data-index='${index}']`).dispatchEvent(event);
    };
    // the 16th takes it, the 14th refuses it: both draw it, and the bar must not take the pointer
    for (const index of [17, 15]) {
      fire(index, "dragenter");
      fire(index, "dragover");
      expect($(".ww-month__event[data-external]").textContent).toBe("Drop");
      expect($(".ww-month").classList.contains("ww-month--drag")).toBe(true);
      fire(index, "dragleave");
      expect(container.querySelector(".ww-month__event[data-external]")).toBeNull();
      expect($(".ww-month").classList.contains("ww-month--drag")).toBe(false);
    }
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
      // grabbed at 14:10, 1px a minute
      grab: 10,
    });
    expect(onEventChange).not.toHaveBeenCalled();
  });

  /** This calendar's week beside another one's month, sharing a drag and drop store. */
  function besideMonth(options: Partial<CalendarOptions<Item>> = {}, items = ITEMS) {
    const store = createDragAndDropApi({ input: "pointer" });
    const onEventChange = vi.fn();
    mount({ dragAndDrop: store, onEventChange, items });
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
        ...options,
      },
      other
    );
    // the other calendar's month cells sit from x 2000, 10px each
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
    return { other, onEventChange, onExternalDrop, onOtherChange };
  }

  it("drops an event of one calendar on another sharing the store as a drop from elsewhere", async () => {
    const { onEventChange, onExternalDrop, onOtherChange } = besideMonth();
    // the pointer lands on the third cell of the other calendar, 1 May
    pointer("pointerdown", $(".ww-event[data-key='b'] .ww-event__content"), 350, 850);
    pointer("pointermove", document, 2025, 2005);
    pointer("pointerup", document, 2025, 2005);

    expect(onExternalDrop).toHaveBeenCalledTimes(1);
    const [drop] = onExternalDrop.mock.calls[0] as [ExternalDrop];
    // on a day of the month it keeps its time and length, as a move in the month view does
    expect(drop).toMatchObject({ start: new Date(2024, 4, 1, 14), end: new Date(2024, 4, 1, 15), allDay: false });
    expect(JSON.parse(await textOf(drop, WEEKWISE_EVENT_TYPE))).toMatchObject({ key: "b" });
    expect(onEventChange).not.toHaveBeenCalled();
    expect(onOtherChange).not.toHaveBeenCalled();
  });

  it("draws an event of another calendar over a day of the month by renderExternalDrop", () => {
    const hhmm = (date: Date) => date.toTimeString().slice(0, 5);
    const render = vi.fn<NonNullable<CalendarOptions<Item>["renderExternalDrop"]>>((drag, view, { preview }) =>
      drag.event && preview
        ? `${view} #${drag.event.key} ${preview.start.getDate()} ${hhmm(preview.start)}-${hhmm(preview.end)}`
        : null
    );
    const { other } = besideMonth({ renderExternalDrop: render });
    const drawn = () => [...other.querySelectorAll(".ww-month__event[data-external]")].map((bar) => bar.textContent);

    pointer("pointerdown", $(".ww-event[data-key='b'] .ww-event__content"), 350, 850);
    pointer("pointermove", document, 2025, 2005);
    expect(drawn()).toEqual(["month #b 1 14:00-15:00"]);
    pointer("pointermove", document, 2035, 2005);
    expect(drawn()).toEqual(["month #b 2 14:00-15:00"]);
    // once a day it is over: what it gave is what is drawn
    expect(render).toHaveBeenCalledTimes(2);

    pointer("pointerup", document, 2035, 2005);
    expect(drawn()).toEqual([]);
  });

  it("draws blocked and refuses an event of another calendar on a day of the month when a day it reaches is disabled", () => {
    // Thursday 22:00 to Friday 02:00
    const night: Item = { id: "n", title: "Deploy", start: new Date(2024, 4, 16, 22), end: new Date(2024, 4, 17, 2) };
    const { other, onExternalDrop } = besideMonth(
      {
        getIsDayDisabled: (day) => day.getDate() === 2,
        renderExternalDrop: (drag) => (drag.event ? "drawn" : null),
      },
      [night]
    );

    // over 1 May it would reach the disabled 2 May
    pointer("pointerdown", $(".ww-event[data-key='n'] .ww-event__content"), 350, 22 * 60 + 10);
    pointer("pointermove", document, 2025, 2005);
    const bars = [...other.querySelectorAll(".ww-month__event[data-external]")];
    expect(bars.length).toBeGreaterThan(0);
    expect(bars.every((bar) => bar.classList.contains("ww-month__event--blocked"))).toBe(true);
    pointer("pointerup", document, 2025, 2005);
    expect(onExternalDrop).not.toHaveBeenCalled();
    expect(other.querySelector(".ww-month__event[data-external]")).toBeNull();
  });

  it("keeps the length of an event of another calendar dropped on the timeline, and where it was grabbed", () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const long: Item = {
      id: "l",
      title: "Workshop",
      start: new Date(2024, 4, 16, 9),
      end: new Date(2024, 4, 16, 10, 30),
    };
    mount({ dragAndDrop: store, items: [long] });
    const other = document.createElement("div");
    other.dataset.far = "";
    document.body.append(other);
    const onExternalDrop = vi.fn();
    mount(
      {
        items: [],
        views: { week: { hourHeight: 60 } },
        dragAndDrop: store,
        acceptExternalDrop: () => true,
        onExternalDrop,
      },
      other
    );
    // the other calendar's days sit from x 2000, 100px each; 1px = 1 minute from y 2000
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      const el = this as HTMLElement;
      const rect = (left: number, top: number, width: number, height: number) =>
        ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
      const drawer = el.closest<HTMLElement>(".ww-dayweek__drawer");
      const origin = other.contains(el) ? 2000 : 0;
      if (drawer) return rect(origin + Number(drawer.dataset.index) * 100, origin, 100, 1440);
      return rect(origin, origin, 1000, 1440);
    });

    // grabbed an hour after its start: that point stays under the pointer
    pointer("pointerdown", $(".ww-event[data-key='l'] .ww-event__content"), 350, 10 * 60);
    pointer("pointermove", document, 2150, 2000 + 14 * 60 + 5);
    const spotlight = $(".ww-dayweek__spotlight", other);
    expect([spotlight.style.top, spotlight.style.height]).toEqual([`${13 * 60}px`, "90px"]);
    pointer("pointerup", document, 2150, 2000 + 14 * 60 + 5);

    expect(onExternalDrop).toHaveBeenCalledWith(
      expect.objectContaining({ start: new Date(2024, 4, 14, 13), end: new Date(2024, 4, 14, 14, 30), allDay: false })
    );
  });

  describe("an event of another calendar across midnight", () => {
    // Thursday 22:00 to Friday 02:00
    const night: Item = { id: "n", title: "Deploy", start: new Date(2024, 4, 16, 22), end: new Date(2024, 4, 17, 2) };

    function mountPair(options: Partial<CalendarOptions<Item>>) {
      const store = createDragAndDropApi({ input: "pointer" });
      mount({ dragAndDrop: store, items: [night] });
      const other = document.createElement("div");
      other.dataset.far = "";
      document.body.append(other);
      const onExternalDrop = vi.fn();
      mount(
        {
          items: [],
          views: { week: { hourHeight: 60 } },
          dragAndDrop: store,
          acceptExternalDrop: () => true,
          onExternalDrop,
          ...options,
        },
        other
      );
      // the other calendar's days sit from x 2000, 100px each; 1px = 1 minute from y 2000
      vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
        const el = this as HTMLElement;
        const rect = (left: number, top: number, width: number, height: number) =>
          ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
        const drawer = el.closest<HTMLElement>(".ww-dayweek__drawer");
        const origin = other.contains(el) ? 2000 : 0;
        if (drawer) return rect(origin + Number(drawer.dataset.index) * 100, origin, 100, 1440);
        return rect(origin, origin, 1000, 1440);
      });
      // grabbed at its start, on Thursday
      pointer("pointerdown", $(".ww-event[data-key='n'] .ww-event__content"), 350, 22 * 60);
      return { other, onExternalDrop };
    }

    it("lands whole, in every day it reaches", () => {
      const { other, onExternalDrop } = mountPair({});

      // at 23:00 on Saturday
      pointer("pointermove", document, 2550, 2000 + 23 * 60);
      const spots = [...other.querySelectorAll<HTMLElement>(".ww-dayweek__spotlight")];
      expect(
        spots.map((spot) => [
          spot.closest<HTMLElement>(".ww-dayweek__drawer")?.dataset.index,
          spot.style.top,
          spot.style.height,
        ])
      ).toEqual([
        ["5", `${23 * 60}px`, "60px"],
        ["6", "0px", "180px"],
      ]);
      pointer("pointerup", document, 2550, 2000 + 23 * 60);

      expect(onExternalDrop).toHaveBeenCalledWith(
        expect.objectContaining({ start: new Date(2024, 4, 18, 23), end: new Date(2024, 4, 19, 3), allDay: false })
      );
    });

    it("is drawn by renderExternalDrop in every day it reaches, with the time it would have", () => {
      const hhmm = (date: Date) => date.toTimeString().slice(0, 5);
      const { other } = mountPair({
        renderExternalDrop: (drag, _view, { preview }) =>
          drag.event && preview ? `#${drag.event.key} ${hhmm(preview.start)}-${hhmm(preview.end)}` : null,
      });

      pointer("pointermove", document, 2550, 2000 + 23 * 60);
      const ghosts = [...other.querySelectorAll<HTMLElement>(".ww-event--ghost")];
      expect(
        ghosts.map((ghost) => [ghost.closest<HTMLElement>(".ww-dayweek__drawer")?.dataset.index, ghost.textContent])
      ).toEqual([
        ["5", "#n 23:00-03:00"],
        ["6", "#n 23:00-03:00"],
      ]);
      expect(other.querySelector(".ww-dayweek__spotlight")).toBeNull();
      pointer("pointerup", document, 2550, 2000 + 23 * 60);
      expect(other.querySelector(".ww-event--ghost")).toBeNull();
    });

    it("is refused where a time frame leaves out the hours it passes", () => {
      const { other, onExternalDrop } = mountPair({ timeFrame: { hourMin: 8, hourMax: 20 } });

      pointer("pointermove", document, 2550, 2000 + 18 * 60);
      expect(other.querySelector(".ww-dayweek__spotlight")).toBeNull();
      pointer("pointerup", document, 2550, 2000 + 18 * 60);

      expect(onExternalDrop).not.toHaveBeenCalled();
    });

    it("is refused by a calendar that keeps events within a day", () => {
      const { other, onExternalDrop } = mountPair({ allowAcrossMidnight: false });

      pointer("pointermove", document, 2550, 2000 + 23 * 60);
      expect(other.querySelector(".ww-dayweek__spotlight")).toBeNull();
      pointer("pointerup", document, 2550, 2000 + 23 * 60);

      expect(onExternalDrop).not.toHaveBeenCalled();
    });

    it("is drawn blocked by renderExternalDrop where it cannot land", () => {
      const { other, onExternalDrop } = mountPair({
        timeFrame: { hourMin: 8, hourMax: 20 },
        renderExternalDrop: (drag) => (drag.event ? `#${drag.event.key}` : null),
      });

      // 18:00 to 22:00 on Saturday, past the end of the frame: under the pointer, not moved into it
      pointer("pointermove", document, 2550, 2000 + 18 * 60);
      const ghosts = [...other.querySelectorAll<HTMLElement>(".ww-event--ghost")];
      expect(ghosts.map((ghost) => [ghost.style.top, ghost.classList.contains("ww-event--blocked")])).toEqual([
        ["75%", true],
      ]);
      expect(other.querySelector(".ww-dayweek__spotlight")).toBeNull();
      pointer("pointerup", document, 2550, 2000 + 18 * 60);

      expect(onExternalDrop).not.toHaveBeenCalled();
      expect(other.querySelector(".ww-event--ghost")).toBeNull();
    });
  });
});
