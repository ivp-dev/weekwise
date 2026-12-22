import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { createCalendar, type CalendarInstance, type CalendarOptions, type EventPart } from "../src";

type Item = { id: string; title: string; start: Date; end: Date; allDay?: boolean };

// Wednesday 15 May 2024, 10:00. Week (Mon start) = 13…19 May.
const NOW = new Date(2024, 4, 15, 10, 0);
const day = (date: number, hours = 0) => new Date(2024, 4, date, hours);

const offsite: Item = { id: "offsite", title: "Offsite", start: day(15), end: day(18), allDay: true };
const holiday: Item = { id: "holiday", title: "Holiday", start: day(19), end: day(20), allDay: true };
const meeting: Item = { id: "meeting", title: "Meeting", start: day(15, 9), end: day(15, 10) };

let container: HTMLElement;
let calendar: CalendarInstance<Item> | null = null;

function mount(items: Item[], options: Partial<CalendarOptions<Item>> = {}) {
  calendar = createCalendar<Item>(container, {
    adapter: new DateFnsAdapter(),
    items,
    eventKeyResolver: (item) => item.id,
    eventTimeFrameResolver: (item) => ({ start: item.start, end: item.end }),
    eventAllDayResolver: (item) => item.allDay ?? false,
    renderEvent: (item) => item.title,
    ...options,
  });
  return calendar;
}

const $ = (selector: string) => {
  const element = container.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`No ${selector}`);
  return element;
};
const $$ = (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)];
const bar = (key: string) => $(`.ww-allday__event[data-key="${key}"]`);
const cell = (index: number) => $(`.ww-allday__cell[data-index="${index}"]`);

// ---------------------------------------------------------------- layout mocks
// jsdom has no layout. The row of all-day events is 100px tall above the timeline (y -100…0),
// day columns are 100px wide from x 0, the timeline starts at y 0 with 1px a minute.
function mockLayout() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const el = this as HTMLElement;
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;

    const allDayCell = el.closest<HTMLElement>(".ww-allday__cell");
    if (allDayCell) return rect(Number(allDayCell.dataset.index) * 100, -100, 100, 100);
    if (el.closest(".ww-allday")) return rect(0, -100, 700, 100);
    const drawer = el.closest<HTMLElement>(".ww-dayweek__drawer");
    if (drawer) return rect(Number(drawer.dataset.index) * 100, 0, 100, 1440);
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

function drag(from: Element, [x1, y1]: [number, number], [x2, y2]: [number, number]) {
  pointer("pointerdown", from, x1, y1);
  pointer("pointermove", document, x1 + (x2 - x1) / 2, y1 + (y2 - y1) / 2);
  pointer("pointermove", document, x2, y2);
  pointer("pointerup", document, x2, y2);
}

beforeEach(() => {
  if (!("PointerEvent" in window)) {
    class PointerEventPolyfill extends MouseEvent {
      pointerId: number;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
      }
    }
    Object.assign(window, { PointerEvent: PointerEventPolyfill });
  }
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  container = document.createElement("div");
  document.body.append(container);
});

afterEach(() => {
  calendar?.destroy();
  calendar = null;
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the row of all-day events", () => {
  it("is not shown without eventAllDayResolver", () => {
    mount([offsite, meeting], { eventAllDayResolver: undefined });
    expect(container.querySelector(".ww-allday")).toBeNull();
    // a midnight-to-midnight event without the resolver is on the timeline
    expect($$(".ww-dayweek__drawer .ww-event").some((el) => el.textContent === "Offsite")).toBe(true);
  });

  it("draws all-day events as bars across their days, and the others on the timeline", () => {
    const renderEvent = vi.fn((item: Item, _view: string, _part: EventPart) => item.title);
    mount([offsite, meeting], { renderEvent });

    expect($(".ww-allday__label").textContent).toBe("All day");
    // Wednesday to Friday: the third day of the week (after the label column) and two more
    expect(bar("offsite").style.getPropertyValue("--ww-column")).toBe("4");
    expect(bar("offsite").style.getPropertyValue("--ww-span")).toBe("3");
    expect(container.querySelector('.ww-allday [data-key="meeting"]')).toBeNull();
    expect($$(".ww-dayweek__drawer .ww-event").map((el) => el.textContent)).toEqual(["Meeting"]);

    const parts = (title: string) => renderEvent.mock.calls.filter(([item]) => item.title === title).map((c) => c[2]);
    expect(parts("Offsite")).toContainEqual({ isStart: true, isEnd: true, allDay: true });
    expect(parts("Meeting").every((part) => !part.allDay)).toBe(true);
  });

  it("collapses past two lanes, and its label expands it", () => {
    const items = [offsite, { ...offsite, id: "trip", title: "Trip" }, { ...offsite, id: "visit", title: "Visit" }];
    mount(items);
    expect($$(".ww-allday__event")).toHaveLength(2);
    expect($$(".ww-allday__more").map((el) => el.textContent)).toEqual(["+1 more", "+1 more", "+1 more"]);

    const toggle = $(".ww-allday__toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    toggle.click();
    expect($$(".ww-allday__event")).toHaveLength(3);
    expect($$(".ww-allday__more")).toHaveLength(0);
    expect($(".ww-allday__toggle").getAttribute("aria-expanded")).toBe("true");

    // it stays expanded across re-renders
    calendar?.update({ items: [...items] });
    expect($$(".ww-allday__event")).toHaveLength(3);
  });

  it("creates an all-day event by a double click on a day", () => {
    const onEventCreate = vi.fn();
    mount([offsite], { onEventCreate });
    cell(1).dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect(onEventCreate).toHaveBeenCalledWith(day(14), day(15), { allDay: true });
  });

  it("creates an all-day event drawn along the row", () => {
    mockLayout();
    const onEventCreate = vi.fn();
    mount([], { onEventCreate });
    drag(cell(0), [50, -50], [150, -50]);
    expect(onEventCreate).toHaveBeenCalledWith(day(13), day(15), { allDay: true });
  });

  it("moves an event along the row by the days it is dragged", () => {
    mockLayout();
    const onEventChange = vi.fn();
    mount([offsite], { onEventChange });
    // grabbed by its Thursday, dropped on Friday
    drag(bar("offsite"), [350, -50], [450, -50]);
    expect(onEventChange).toHaveBeenCalledWith(offsite, day(16), day(19), { allDay: true });
  });

  it("stretches an event by its edge into other days", () => {
    // Wednesday to Friday, stretched to Saturday: it ends at the midnight after it
    mockLayout();
    const onEventChange = vi.fn();
    mount([offsite], { onEventChange });
    drag($('.ww-allday__event[data-key="offsite"] .ww-allday__resize--end'), [490, -50], [550, -50]);
    expect(onEventChange).toHaveBeenCalledWith(offsite, day(15), day(19), { allDay: true });
  });

  it("keeps an event in sight where the row is full, while its start is moved and after", async () => {
    mockLayout();
    // on Tuesday two others take the lanes of the collapsed row
    let items: Item[] = [
      { id: "a", title: "A", start: day(13), end: day(15), allDay: true },
      { id: "b", title: "B", start: day(14), end: day(18), allDay: true },
      offsite,
    ];
    mount(items, {
      onEventChange: (item, start, end) => {
        items = items.map((it) => (it.id === item.id ? { ...it, start, end } : it));
        calendar?.update({ items });
      },
    });
    const place = () => {
      const { style } = $('.ww-allday__event[data-key="offsite"]');
      return ["--ww-column", "--ww-span", "--ww-row"].map((name) => style.getPropertyValue(name));
    };
    const isStretched = () => [
      $(".ww-allday").classList.contains("ww-allday--resizing"),
      bar("offsite").classList.contains("ww-allday__event--resizing"),
    ];
    expect(place()).toEqual(["4", "3", "1"]);
    pointer("pointerdown", $('.ww-allday__event[data-key="offsite"] .ww-allday__resize--start'), 210, -50);
    pointer("pointermove", document, 180, -50);
    pointer("pointermove", document, 150, -50);
    // in its lane, marked, with the others dimmed
    expect(place()).toEqual(["3", "4", "1"]);
    expect(isStretched()).toEqual([true, true]);
    pointer("pointerup", document, 150, -50);
    await Promise.resolve();
    expect($$('.ww-allday__event[data-key="offsite"]')).toHaveLength(1);
    expect(place()).toEqual(["3", "4", "1"]);
    expect(isStretched()).toEqual([false, false]);
  });

  it("stays where Tab stops after its bar is dragged", async () => {
    mockLayout();
    let items = [meeting, offsite, holiday];
    mount(items, {
      onEventChange: (item, start, end) => {
        items = items.map((it) => (it.id === item.id ? { ...it, start, end } : it));
        calendar?.update({ items });
      },
    });
    bar("holiday").focus();
    pointer("pointerdown", bar("holiday"), 650, -50);
    pointer("pointermove", document, 600, -50);
    pointer("pointermove", document, 550, -50);
    // the bars are read anew while it is dragged
    await Promise.resolve();
    pointer("pointerup", document, 550, -50);
    await Promise.resolve();
    expect($$('[data-ww-slot][tabindex="0"]').map((element) => element.dataset.key)).toEqual(["holiday"]);
  });

  it("stretches an event under way by its end with a time frame, its start not into the past", async () => {
    mockLayout();
    const onEventChange = vi.fn();
    // Tuesday and Wednesday, today
    const trip: Item = { id: "trip", title: "Trip", start: day(14), end: day(16), allDay: true };
    mount([trip], { onEventChange, timeFrame: { hourMin: 8, hourMax: 19 } });
    drag($('.ww-allday__event[data-key="trip"] .ww-allday__resize--start'), [110, -50], [50, -50]);
    expect(onEventChange).not.toHaveBeenCalled();
    // drawn anew
    await Promise.resolve();
    drag($('.ww-allday__event[data-key="trip"] .ww-allday__resize--end'), [290, -50], [350, -50]);
    expect(onEventChange).toHaveBeenCalledWith(trip, day(14), day(17), { allDay: true });
  });

  it("makes an all-day event dropped on the timeline an hour there", () => {
    mockLayout();
    const onEventChange = vi.fn();
    mount([holiday], { onEventChange });
    // Sunday, ten past three: the hour starts at three
    drag(bar("holiday"), [650, -50], [650, 190]);
    expect(onEventChange).toHaveBeenCalledWith(holiday, day(19, 3), day(19, 4), { allDay: false });
  });

  it("gives the new days to an event moved along the row, and to one of the timeline over it", () => {
    mockLayout();
    // the days a gesture would give it, the last one the day before the end
    const renderEvent: CalendarOptions<Item>["renderEvent"] = (item, _view, { preview }) =>
      preview ? `${item.title} ${preview.start.getDate()}-${preview.end.getDate() - 1}` : item.title;
    mount([offsite, meeting], { renderEvent });

    pointer("pointerdown", bar("offsite"), 350, -50);
    pointer("pointermove", document, 400, -50);
    pointer("pointermove", document, 450, -50);
    expect(bar("offsite").textContent).toBe("Offsite 16-18");
    pointer("pointerup", document, 450, -50);

    pointer("pointerdown", $('.ww-dayweek__drawer .ww-event[data-key="meeting"]'), 250, 560);
    pointer("pointermove", document, 150, 200);
    pointer("pointermove", document, 50, -50);
    expect($(".ww-allday__event--preview").textContent).toBe("Meeting 13-13");
    pointer("pointerup", document, 50, -50);
  });

  it("makes an event of the timeline dropped in the row all-day", () => {
    mockLayout();
    const onEventChange = vi.fn();
    mount([meeting], { onEventChange });
    const element = $('.ww-dayweek__drawer .ww-event[data-key="meeting"]');
    drag(element, [250, 560], [50, -50]);
    expect(onEventChange).toHaveBeenCalledWith(meeting, day(13), day(14), { allDay: true });
  });
});

describe("all-day events in the month view", () => {
  it("are marked as such", () => {
    mount([offsite, meeting], { view: "month" });
    const all = (key: string) => $(`.ww-month__event[data-key="${key}"]`);
    expect(all("offsite").classList.contains("ww-month__event--all-day")).toBe(true);
    expect(all("offsite").hasAttribute("data-all-day")).toBe(true);
    expect(all("meeting").classList.contains("ww-month__event--all-day")).toBe(false);
  });
});
