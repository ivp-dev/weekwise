import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import { enUS } from "date-fns/locale/en-US";
import { ru } from "date-fns/locale/ru";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import {
  createCalendar,
  createCalendarBase,
  dayView,
  monthView,
  weekView,
  yearView,
  type CalendarInstance,
  type CalendarOptions,
} from "../src";

type Item = { id: string; title: string; start: Date; end: Date; kind?: string };

// Wednesday 15 May 2024, 10:00. Week (Mon start) = 13…19 May.
const NOW = new Date(2024, 4, 15, 10, 0);
const THU = (h: number, m = 0) => new Date(2024, 4, 16, h, m);

const ITEMS: Item[] = [
  { id: "a", title: "Standup", start: THU(9), end: THU(9, 30), kind: "meeting" },
  { id: "b", title: "Review", start: THU(14), end: THU(15) },
];

/** The kind of a change or a new event at a time of day. */
const TIMED = { allDay: false };

let container: HTMLElement;
let calendar: CalendarInstance<Item> | null = null;

function mount(options: Partial<CalendarOptions<Item>> = {}) {
  calendar = createCalendar<Item>(container, {
    adapter: new DateFnsAdapter(),
    items: ITEMS,
    eventKeyResolver: (item) => item.id,
    eventTimeFrameResolver: (item) => ({ start: item.start, end: item.end }),
    renderEvent: (item) => item.title,
    ...options,
  });
  return calendar;
}

const $ = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
const $$ = <T extends Element = HTMLElement>(selector: string) => [...container.querySelectorAll<T>(selector)];
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    // "Choose date" of "Choose date: May 2024"
    (el) => el.getAttribute("aria-label")?.split(":")[0] === name || el.textContent === name
  )!;

/** Toolbar heading; ICU puts thin/no-break spaces around range dashes. */
const heading = () => $(".ww-navigator__toggle").textContent.replace(/\s+/g, " ");

// ---------------------------------------------------------------- layout mocks
// jsdom has no layout: 1px = 1 minute vertically (an hour is 60px), day columns are 100px wide,
// the calendar wide enough for the regular layout.
function mockLayout() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const el = this as HTMLElement;
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;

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

/** Middle of the month-grid cell of the day `dayNumber` of May, in the mocked layout. */
function monthPoint(dayNumber: string): [number, number] {
  const cell = [...container.querySelectorAll<HTMLElement>(".ww-month__day")].find(
    (el) => el.textContent === dayNumber && !el.hasAttribute("data-outside")
  );
  if (!cell) throw new Error(`No month cell for day ${dayNumber}`);
  const idx = Number(cell.dataset.index);
  return [(idx % 7) * 100 + 50, Math.floor(idx / 7) * 100 + 50];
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

describe("rendering", () => {
  it("renders the week view with toolbar and events", () => {
    mount();
    expect($$(".ww-dayweek__day-header")).toHaveLength(7);
    expect(heading()).toContain("13 – 19 May 2024");
    expect($$(".ww-event").map((el) => el.textContent)).toEqual(["Standup", "Review"]);
    expect($$(".ww-dayweek__time")).toHaveLength(24);
    expect($(".ww-dayweek__day-header[data-today]").textContent).toContain("15");
  });

  it.each(["week", "month"] as const)("takes text or a whole card from renderEvent in the %s view", (view) => {
    const fragment = document.createDocumentFragment();
    fragment.append("Re", document.createElement("b"));
    const card = Object.assign(document.createElement("article"), { textContent: "own", title: "Mine" });
    const contents: Record<string, string | Node> = { a: card, b: "text", c: fragment, d: "all day" };
    mount({
      view,
      items: ["a", "b", "c", "d"].map((id, idx) => ({
        ...ITEMS[0],
        id,
        start: new Date(2024, 4, 13 + idx, 9),
        end: new Date(2024, 4, 13 + idx, 10),
      })),
      eventAllDayResolver: (item) => item.id === "d",
      renderEvent: (item) => contents[item.id] ?? "",
    });
    const event = (key: string) => $(`[data-ww-slot][data-key='${key}']`);
    // an element is the card, as it is: none of the calendar's around it
    expect(event("a").contains(card)).toBe(true);
    expect(event("a").querySelector(".ww-event-card")).toBeNull();
    const cards = ["b", "c", "d"].map((key) => event(key).querySelector(".ww-event-card")?.innerHTML);
    expect(cards).toEqual(["text", "Re<b></b>", "all day"]);
  });

  it("draws the others when renderEvent gives nothing for one", () => {
    const titles: Record<string, string | undefined> = { [ITEMS[1].id]: "Review" };
    // a page in plain JavaScript
    mount({ renderEvent: (item) => titles[item.id] as string });
    expect($$(".ww-event").map((el) => el.textContent)).toEqual(["", "Review"]);
  });

  it("does not interpret event text as HTML", () => {
    mount({ renderEvent: () => "<img src=x onerror=alert(1)>" });
    expect($(".ww-event img")).toBeNull();
  });

  it("re-renders on update and cleans up on destroy", () => {
    const instance = mount();
    instance.update({ items: [ITEMS[0]] });
    expect($$(".ww-event")).toHaveLength(1);
    instance.destroy();
    expect(container.children).toHaveLength(0);
  });

  it("renders the month grid", () => {
    mount({ view: "month" });
    expect($$(".ww-month__day")).toHaveLength(42);
    expect($$(".ww-month__day[data-outside]").length).toBeGreaterThan(0);
    expect($(".ww-month__day[data-today]").textContent).toBe("15");
    expect($$(".ww-month__event").map((el) => el.textContent)).toEqual(["Standup", "Review"]);
  });

  it("renders the user's content of a month day in place of its bars", () => {
    const renderMonthDay = vi.fn((_date: Date, items: Item[]) =>
      items.length > 0 ? items.map((item) => item.title).join(", ") : null
    );
    mount({ view: "month", views: { month: { renderDay: renderMonthDay } } });
    expect($$(".ww-month__event")).toHaveLength(0);
    expect($$(".ww-month__day-content").map((el) => el.textContent)).toEqual(["Standup, Review"]);
    expect($(".ww-month__day-content").closest(".ww-month__day")?.textContent).toBe("16Standup, Review");
    expect(renderMonthDay).toHaveBeenCalledTimes(42);
  });

  it("reports a clicked month day, by pointer and by keyboard", () => {
    const onDayClick = vi.fn();
    mount({ view: "month", views: { month: { onDayClick } } });
    const day = (n: string) => {
      const cell = $$(".ww-month__day").find((el) => el.querySelector(".ww-month__day-number")?.textContent === n);
      if (!cell) throw new Error(`No month cell for day ${n}`);
      return cell;
    };
    expect(day("20").getAttribute("role")).toBe("button");
    expect(day("20").getAttribute("aria-label")).toBe("20 May 2024");

    day("20").click();
    expect(onDayClick).toHaveBeenLastCalledWith(new Date(2024, 4, 20));
    day("21").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(onDayClick).toHaveBeenLastCalledWith(new Date(2024, 4, 21));

    // a click on an event is the event's
    $(".ww-month__event").click();
    expect(onDayClick).toHaveBeenCalledTimes(2);
  });

  it("leaves month days plain without onDayClick", () => {
    mount({ view: "month" });
    expect($$(".ww-month__day[role]")).toHaveLength(0);
  });

  it("collapses more than three events in a month day", () => {
    const many = Array.from({ length: 5 }, (_, i) => ({ ...ITEMS[0], id: `m${i}` }));
    mount({ view: "month", items: many });
    expect($$(".ww-month__event")).toHaveLength(3);
    expect($(".ww-month__more").textContent).toBe("+2 more");
  });

  it("draws a multi-day event as one bar across its days", () => {
    const conf = { id: "c", title: "Conference", start: new Date(2024, 4, 14, 18), end: new Date(2024, 4, 16, 12) };
    mount({ view: "month", items: [conf] });
    const bars = $$(".ww-month__event");
    expect(bars).toHaveLength(1);
    const style = (name: string) => bars[0].style.getPropertyValue(name);
    // Mon 13 May starts a week row: the bar covers Tue–Thu
    expect([style("--ww-column"), style("--ww-span"), style("--ww-row")]).toEqual(["2", "3", "2"]);
    expect(bars[0].classList.contains("ww-month__event--span")).toBe(true);
    expect(bars[0].querySelectorAll(".ww-month__resize")).toHaveLength(2);
  });

  it("splits a bar at the end of a week", () => {
    const trip = { id: "t", title: "Trip", start: new Date(2024, 4, 18, 10), end: new Date(2024, 4, 21, 12) };
    mount({ view: "month", items: [trip] });
    const bars = $$(".ww-month__event");
    expect(bars.map((bar) => bar.className)).toEqual([
      "ww-month__event ww-month__event--span ww-month__event--continued-after",
      "ww-month__event ww-month__event--span ww-month__event--continued-before",
    ]);
    expect(bars[0].querySelector(".ww-month__resize--end")).toBeNull();
    expect(bars[1].querySelector(".ww-month__resize--start")).toBeNull();
  });
});

describe("now line", () => {
  const offsetOf = (selector: string) => $(selector).style.getPropertyValue("--ww-now-offset");

  it("is placed at the current time in today's column", () => {
    mount();
    expect($(".ww-dayweek__drawer[data-today] .ww-now-marker")).not.toBeNull();
    expect(offsetOf(".ww-now-line")).toBe("600px");
    expect($(".ww-now-line").dataset.now).toBe("10:00");
  });

  it("scales with hourHeight and hidden hours", () => {
    mount({ timeFrame: { hourMin: 8, hourMax: 20 }, views: { week: { hourHeight: 120, hideMinMaxTime: true } } });
    // 2 hours after the hidden hourMin, 2px per minute
    expect(offsetOf(".ww-now-line")).toBe("240px");
    expect($(".ww-now-line").dataset.now).toBe("10:00");
  });

  it("is hidden when the current time is outside the rendered hours", () => {
    mount({ timeFrame: { hourMin: 12, hourMax: 20 }, views: { week: { hideMinMaxTime: true } } });
    expect($(".ww-now-line").hasAttribute("data-off-limits")).toBe(true);
    expect($(".ww-dayweek__drawer[data-today]").hasAttribute("data-off-limits")).toBe(true);
  });

  it("is absent when today is not visible", () => {
    mount({ viewValue: new Date(2024, 4, 22) });
    expect($(".ww-now-line")).toBeNull();
  });

  it("moves forward every minute and to the next day at midnight", () => {
    vi.useRealTimers();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 4, 15, 23, 58, 30));
    mount();
    expect(offsetOf(".ww-now-line")).toBe(`${23 * 60 + 58}px`);

    vi.advanceTimersByTime(60_000);
    expect(offsetOf(".ww-now-line")).toBe(`${23 * 60 + 59}px`);

    vi.advanceTimersByTime(60_000);
    return Promise.resolve().then(() => {
      expect($(".ww-dayweek__day-header[data-today]").textContent).toContain("16");
      expect(offsetOf(".ww-now-line")).toBe("0px");
    });
  });
});

describe("navigation", () => {
  it("moves by one period and back to today", () => {
    const onChangeViewValue = vi.fn();
    const instance = mount({ onChangeViewValue });

    button("Next").click();
    expect(instance.viewValue).toEqual(new Date(2024, 4, 20));
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2024, 4, 20), "week");
    expect(heading()).toContain("20 – 26 May 2024");

    button("Previous").click();
    button("Previous").click();
    expect(instance.viewValue).toEqual(new Date(2024, 4, 6));

    button("Today").click();
    expect(instance.viewValue).toEqual(new Date(2024, 4, 13));
  });

  it("switches views", () => {
    const onChangeView = vi.fn();
    const instance = mount({ onChangeView });

    button("Day").click();
    expect(onChangeView).toHaveBeenCalledWith("day");
    expect($$(".ww-dayweek__day-header")).toHaveLength(1);

    button("Month").click();
    expect(instance.view).toBe("month");
    expect(instance.viewValue).toEqual(new Date(2024, 4, 1));
    expect(button("Month").getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps today in view when switching week → month → week across months", () => {
    vi.setSystemTime(new Date(2026, 11, 3, 10)); // Thu 3 Dec 2026, week starts Mon 30 Nov
    const instance = mount({ items: [] });
    expect(instance.viewValue).toEqual(new Date(2026, 10, 30));

    button("Month").click();
    expect(instance.viewValue).toEqual(new Date(2026, 11, 1));
    expect(button("Choose date").textContent).toContain("December 2026");

    button("Week").click();
    expect(instance.viewValue).toEqual(new Date(2026, 10, 30));
  });

  it("does not fire callbacks for programmatic view updates", () => {
    const onChangeView = vi.fn();
    const instance = mount({ onChangeView });
    instance.update({ view: "month" });
    expect(instance.view).toBe("month");
    expect(onChangeView).not.toHaveBeenCalled();
  });

  it("picks a date in the navigator popover", () => {
    const instance = mount();
    button("Choose date").click();
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain("May 2024");

    button("Next month").click();
    expect(dialog.textContent).toContain("June 2024");

    const day = [...dialog.querySelectorAll("button")].find((el) => el.textContent === "12")!;
    day.click();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(instance.viewValue).toEqual(new Date(2024, 5, 10));
  });

  it("opens the picker at the view's level: months, years", () => {
    const instance = mount({ view: "month" });
    button("Choose date").click();
    const dialog = () => document.querySelector('[role="dialog"]')!;
    expect(dialog().querySelector(".ww-popover__title")!.textContent).toBe("2024");
    expect(button("May").getAttribute("aria-pressed")).toBe("true");
    button("Aug").click();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(instance.viewValue).toEqual(new Date(2024, 7, 1));

    instance.update({ view: "year" });
    button("Choose date").click();
    expect(dialog().querySelector(".ww-popover__title")!.getAttribute("aria-disabled")).toBe("true");
    button("Next years").click();
    expect(dialog().querySelector(".ww-popover__title")!.textContent).toBe("2028 – 2039");
    button("2030").click();
    expect(instance.viewValue).toEqual(new Date(2030, 0, 1));
  });

  it("marks the week row in week view and zooms out and in", () => {
    const instance = mount();
    button("Choose date").click();
    const dialog = () => document.querySelector('[role="dialog"]')!;
    const pressed = [...dialog().querySelectorAll('[aria-pressed="true"]')].map((el) => el.textContent);
    expect(pressed).toEqual(["13", "14", "15", "16", "17", "18", "19"]);
    expect(dialog().querySelector(".ww-popover__days--week")).not.toBeNull();

    button("May 2024, Choose month").click();
    button("2024, Choose year").click();
    button("2025").click();
    button("Feb").click();
    expect(dialog().querySelector(".ww-popover__title")!.textContent).toBe("February 2025");
    // nothing picked yet: zooming does not move the calendar
    expect(instance.viewValue).toEqual(new Date(2024, 4, 13));
  });

  it("moves the focus by keyboard, zooms back in and closes on Escape", () => {
    mount({ view: "day" });
    const toggle = button("Choose date");
    toggle.focus();
    toggle.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    const focused = () => document.activeElement as HTMLElement;
    expect(focused().textContent).toBe("15");

    const key = (k: string) => focused().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
    key("ArrowRight");
    expect(focused().textContent).toBe("16");
    key("PageDown");
    expect(focused().getAttribute("aria-label")).toBe("Sunday, 16 June 2024");

    // a click focuses the button in most browsers; it stays in the header as the picker zooms
    const title = button("June 2024, Choose month");
    title.focus();
    title.click();
    expect(document.activeElement).toBe(title);
    key("Escape");
    expect(document.querySelector(".ww-popover__title")!.textContent).toBe("June 2024");
    expect(focused().textContent).toBe("16");
    key("Escape");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(toggle);
  });

  it("closes the popover on outside click and on destroy", () => {
    const instance = mount();
    button("Choose date").click();
    pointer("pointerdown", document.body, 0, 0);
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    button("Choose date").click();
    instance.destroy();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("closes the popover on a press that the calendar keeps to itself", () => {
    mount({ view: "month" });
    button("Choose date").click();
    // a bar's resize handle stops the press from reaching the document
    pointer("pointerdown", $(".ww-month__event[data-key='a'] .ww-month__resize--end"), ...monthPoint("16"));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    pointer("pointerup", document, ...monthPoint("16"));
  });
});

describe("keyboard and double click", () => {
  it("edits and deletes events", () => {
    const onEventEdit = vi.fn();
    const onEventDelete = vi.fn();
    mount({ onEventEdit, onEventDelete });
    const event = $(".ww-event[data-key='b']");

    event.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(onEventEdit).toHaveBeenCalledWith(ITEMS[1]);

    event.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect(onEventEdit).toHaveBeenCalledTimes(2);

    event.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
    expect(onEventDelete).toHaveBeenCalledWith(ITEMS[1]);
  });

  it("creates a one-hour event by double-clicking a month day", () => {
    const onEventCreate = vi.fn();
    mount({ view: "month", onEventCreate });
    const day = $$(".ww-month__day").find((el) => el.textContent?.startsWith("20"))!;
    day.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect(onEventCreate).toHaveBeenCalledWith(new Date(2024, 4, 20, 10, 0), new Date(2024, 4, 20, 11, 0), TIMED);
  });

  it("starts an event created by double-clicking a month day at the next time step", () => {
    vi.setSystemTime(new Date(2024, 4, 16, 9, 54));
    const onEventCreate = vi.fn();
    mount({ view: "month", onEventCreate, views: { month: { timeStep: 30 } } });
    const day = $$(".ww-month__day").find((el) => el.textContent?.startsWith("20"));
    day?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect(onEventCreate).toHaveBeenCalledWith(new Date(2024, 4, 20, 10, 0), new Date(2024, 4, 20, 11, 0), TIMED);
  });

  it("ignores input when disabled", () => {
    const onEventEdit = vi.fn();
    const onEventCreate = vi.fn();
    mockLayout();
    mount({ disabled: true, onEventEdit, onEventCreate });
    $(".ww-event").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    drag($$(".ww-dayweek__drawer")[4], [450, 600], [450, 700]);
    expect(onEventEdit).not.toHaveBeenCalled();
    expect(onEventCreate).not.toHaveBeenCalled();
    expect($(".ww-event__resize")).toBeNull();
  });
});

describe("pointer interactions", () => {
  beforeEach(mockLayout);

  it("draws a new event on the timeline, snapped to the time step", () => {
    const onEventCreate = vi.fn();
    mount({ onEventCreate });
    // Friday (index 4), from 10:07 down to 11:20 → 10:00–11:30 with 15 min steps
    drag($$(".ww-dayweek__drawer")[4], [450, 607], [450, 680]);
    expect(onEventCreate).toHaveBeenCalledWith(new Date(2024, 4, 17, 10, 0), new Date(2024, 4, 17, 11, 30), TIMED);
  });

  it("snaps to the time step of the view", () => {
    const onEventCreate = vi.fn();
    mount({ onEventCreate, views: { week: { timeStep: 60 } } });
    drag($$(".ww-dayweek__drawer")[4], [450, 607], [450, 680]);
    expect(onEventCreate).toHaveBeenCalledWith(new Date(2024, 4, 17, 10, 0), new Date(2024, 4, 17, 12, 0), TIMED);
  });

  it("does not create on a past day inside a time frame", () => {
    const onEventCreate = vi.fn();
    mount({ onEventCreate, timeFrame: { hourMin: 8, hourMax: 20 } });
    drag($$(".ww-dayweek__drawer")[0], [50, 600], [50, 700]);
    expect(onEventCreate).not.toHaveBeenCalled();
  });

  it("does not create on a disabled day", () => {
    const onEventCreate = vi.fn();
    mount({ onEventCreate, getIsDayDisabled: (date) => date.getDate() === 17 });
    drag($$(".ww-dayweek__drawer")[4], [450, 600], [450, 700]);
    expect(onEventCreate).not.toHaveBeenCalled();
  });

  it("resizes an event from its bottom edge", () => {
    const onEventChange = vi.fn();
    mount({ onEventChange });
    const handle = $(".ww-event[data-key='b'] .ww-event__resize--bottom");
    drag(handle, [350, 900], [350, 960]);
    expect(onEventChange).toHaveBeenCalledWith(ITEMS[1], THU(14), THU(16), TIMED);
  });

  it("resizes an event from its top edge", () => {
    const onEventChange = vi.fn();
    mount({ onEventChange });
    const handle = $(".ww-event[data-key='b'] .ww-event__resize--top");
    drag(handle, [350, 840], [350, 810]);
    expect(onEventChange).toHaveBeenCalledWith(ITEMS[1], THU(13, 30), THU(15), TIMED);
  });

  it("moves an event to another day and time", () => {
    const onEventChange = vi.fn();
    mount({ onEventChange });
    // grab Review (Thu 14:00) and drop it on Saturday one hour later
    drag($(".ww-event[data-key='b'] .ww-event__content"), [350, 850], [550, 910]);
    expect(onEventChange).toHaveBeenCalledWith(
      ITEMS[1],
      new Date(2024, 4, 18, 15, 0),
      new Date(2024, 4, 18, 16, 0),
      TIMED
    );
  });

  it("cancels a move with Escape", () => {
    const onEventChange = vi.fn();
    mount({ onEventChange });
    const content = $(".ww-event[data-key='b'] .ww-event__content");
    pointer("pointerdown", content, 350, 850);
    pointer("pointermove", document, 450, 900);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    pointer("pointerup", document, 450, 900);
    expect(onEventChange).not.toHaveBeenCalled();
    expect($(".ww-event--ghost")).toBeNull();
  });

  it("treats a short press as a click, not a move", () => {
    const onEventChange = vi.fn();
    mount({ onEventChange });
    drag($(".ww-event[data-key='b'] .ww-event__content"), [350, 850], [351, 851]);
    expect(onEventChange).not.toHaveBeenCalled();
  });

  it("moves an event to another day in the month view, keeping its time", () => {
    const onEventChange = vi.fn();
    mount({ view: "month", onEventChange });
    drag($(".ww-month__event[data-key='a']"), monthPoint("16"), monthPoint("22"));
    expect(onEventChange).toHaveBeenCalledWith(
      ITEMS[0],
      new Date(2024, 4, 22, 9, 0),
      new Date(2024, 4, 22, 9, 30),
      TIMED
    );
  });

  it("moves a multi-day event by the days it is dragged, from any of its days", () => {
    const onEventChange = vi.fn();
    const conf = { id: "c", title: "Conference", start: new Date(2024, 4, 14, 18), end: new Date(2024, 4, 16, 12) };
    mount({ view: "month", items: [conf], onEventChange });
    drag($(".ww-month__event[data-key='c']"), monthPoint("16"), monthPoint("20"));
    expect(onEventChange).toHaveBeenCalledWith(conf, new Date(2024, 4, 18, 18), new Date(2024, 4, 20, 12), TIMED);
  });

  it("stretches an event into later days by the right edge of its bar", () => {
    const onEventChange = vi.fn();
    mount({ view: "month", onEventChange });
    drag($(".ww-month__event[data-key='a'] .ww-month__resize--end"), monthPoint("16"), monthPoint("18"));
    expect(onEventChange).toHaveBeenCalledWith(ITEMS[0], THU(9), new Date(2024, 4, 18, 9, 30), TIMED);
  });

  it("moves the first day of an event by the left edge of its bar, showing the change meanwhile", () => {
    const onEventChange = vi.fn();
    mount({ view: "month", onEventChange });
    const handle = $(".ww-month__event[data-key='a'] .ww-month__resize--start");
    pointer("pointerdown", handle, ...monthPoint("16"));
    pointer("pointermove", document, ...monthPoint("15"));
    pointer("pointermove", document, ...monthPoint("14"));
    const bar = $(".ww-month__event[data-key='a']");
    expect(bar.classList.contains("ww-month__event--resizing")).toBe(true);
    expect(bar.style.getPropertyValue("--ww-span")).toBe("3");
    pointer("pointerup", document, ...monthPoint("14"));
    expect(onEventChange).toHaveBeenCalledWith(ITEMS[0], new Date(2024, 4, 14, 9), THU(9, 30), TIMED);
  });
});

describe("where an event would be, shown in it while it changes", () => {
  const hhmm = (date: Date) => date.toTimeString().slice(0, 5);
  /** The title, and the day and times a gesture would give it. */
  const renderEvent: CalendarOptions<Item>["renderEvent"] = (item, _view, { preview }) =>
    preview
      ? `${item.title} ${preview.start.getDate()} ${hhmm(preview.start)}-${preview.end.getDate()} ${hhmm(preview.end)}`
      : item.title;

  beforeEach(() => {
    mockLayout();
    vi.setSystemTime(NOW);
  });

  it("gives the new time to the ghost of an event moved on the timeline, not to the event", () => {
    mount({ renderEvent });
    pointer("pointerdown", $(".ww-event[data-key='b'] .ww-event__content"), 350, 850);
    pointer("pointermove", document, 450, 880);
    pointer("pointermove", document, 550, 910);
    expect($(".ww-event--ghost").textContent).toBe("Review 18 15:00-18 16:00");
    expect($(".ww-event[data-key='b']").textContent).toBe("Review");
    pointer("pointerup", document, 550, 910);
  });

  it("keeps the ghost under the pointer over a day the event cannot go to, blocked", () => {
    const onEventChange = vi.fn();
    mount({ renderEvent, onEventChange, getIsDayDisabled: (date) => date.getDate() === 17 });
    pointer("pointerdown", $(".ww-event[data-key='b'] .ww-event__content"), 350, 850);
    pointer("pointermove", document, 350, 880);
    // over Friday, which is disabled
    pointer("pointermove", document, 450, 940);
    const ghost = $(".ww-event--ghost");
    expect(ghost.textContent).toBe("Review 17 15:30-17 16:30");
    expect(ghost.closest(".ww-dayweek__drawer")?.getAttribute("data-index")).toBe("4");
    expect(ghost.classList.contains("ww-event--blocked")).toBe(true);
    pointer("pointerup", document, 450, 940);
    expect(onEventChange).not.toHaveBeenCalled();
  });

  it("keeps the ghost under the pointer past the end of the time frame, blocked", () => {
    const onEventChange = vi.fn();
    mount({ renderEvent, onEventChange, timeFrame: { hourMin: 8, hourMax: 19 } });
    pointer("pointerdown", $(".ww-event[data-key='b'] .ww-event__content"), 350, 850);
    // 18:40 would end at 19:40, past the frame: drawn there, not moved up to 18:00
    pointer("pointermove", document, 350, 18 * 60 + 40);
    const ghost = $(".ww-event--ghost");
    expect(ghost.textContent).toBe("Review 16 18:30-16 19:30");
    expect(ghost.classList.contains("ww-event--blocked")).toBe(true);
    pointer("pointerup", document, 350, 18 * 60 + 40);
    expect(onEventChange).not.toHaveBeenCalled();
  });

  it("gives the new time to an event resized on the timeline", () => {
    mount({ renderEvent });
    pointer("pointerdown", $(".ww-event[data-key='b'] .ww-event__resize--bottom"), 350, 900);
    pointer("pointermove", document, 350, 930);
    pointer("pointermove", document, 350, 960);
    expect($(".ww-event--ghost").textContent).toBe("Review 16 14:00-16 16:00");
    pointer("pointerup", document, 350, 960);
  });

  it("draws an event moved in the month view on the day it is over, the event itself dimmed", () => {
    mount({ view: "month", renderEvent });
    pointer("pointerdown", $(".ww-month__event[data-key='a']"), ...monthPoint("16"));
    pointer("pointermove", document, ...monthPoint("21"));
    pointer("pointermove", document, ...monthPoint("22"));
    const bars = [...document.querySelectorAll(".ww-month__event[data-move]")];
    expect(bars.map((bar) => bar.textContent)).toEqual(["Standup 22 09:00-22 09:30"]);
    expect($(".ww-month__event[data-key='a']").classList.contains("ww-month__event--dragging")).toBe(true);
    pointer("pointerup", document, ...monthPoint("22"));
    expect(document.querySelector(".ww-month__event[data-move]")).toBeNull();
    expect(document.querySelector(".ww-month__event--dragging")).toBeNull();
  });

  it("draws an event across midnight moved in the month view whole, into the next week", () => {
    const night: Item = { id: "n", title: "Deploy", start: THU(22), end: new Date(2024, 4, 17, 2) };
    mount({ view: "month", renderEvent, items: [night] });
    pointer("pointerdown", $(".ww-month__event[data-key='n']"), ...monthPoint("16"));
    pointer("pointermove", document, ...monthPoint("18"));
    pointer("pointermove", document, ...monthPoint("19"));
    const bars = [...document.querySelectorAll(".ww-month__event[data-move]")];
    // a bar in each week it covers, at its full length
    expect(bars.map((bar) => bar.textContent)).toEqual(["Deploy 19 22:00-20 02:00", "Deploy 19 22:00-20 02:00"]);
    pointer("pointercancel", document, ...monthPoint("19"));
    expect(document.querySelector(".ww-month__event[data-move]")).toBeNull();
  });

  it("marks every bar of an event dragged in the month view, dimmed once it is drawn on another day", () => {
    // Sunday 19 to Monday 20: a bar in each week
    const night: Item = { id: "n", title: "Deploy", start: new Date(2024, 4, 19, 22), end: new Date(2024, 4, 20, 2) };
    mount({ view: "month", renderEvent, items: [night] });
    const [x, y] = monthPoint("19");
    pointer("pointerdown", $(".ww-month__event[data-key='n']"), x, y);
    pointer("pointermove", document, x + 10, y);
    const bars = () => [...document.querySelectorAll(".ww-month__event[data-key='n']")];
    expect(bars()).toHaveLength(2);
    expect(bars().every((bar) => bar.classList.contains("ww-month__event--dragging"))).toBe(true);
    expect($(".ww-month").classList.contains("ww-month--moving")).toBe(false);

    pointer("pointermove", document, ...monthPoint("22"));
    expect(bars().every((bar) => bar.classList.contains("ww-month__event--dragging"))).toBe(true);
    expect($(".ww-month").classList.contains("ww-month--moving")).toBe(true);
    pointer("pointercancel", document, ...monthPoint("22"));
    expect(document.querySelector(".ww-month__event--dragging")).toBeNull();
    expect($(".ww-month").classList.contains("ww-month--moving")).toBe(false);
  });

  it("draws an event moved in the month view on a day whose lanes are full, ahead of the events there", () => {
    const early = (id: string, minute: number): Item => ({
      id,
      title: `Early ${id}`,
      start: new Date(2024, 4, 22, 8, minute),
      end: new Date(2024, 4, 22, 8, minute + 5),
    });
    mount({ view: "month", renderEvent, items: [ITEMS[0], ...[0, 10, 20, 30].map((m, idx) => early(String(idx), m))] });
    pointer("pointerdown", $(".ww-month__event[data-key='a']"), ...monthPoint("16"));
    pointer("pointermove", document, ...monthPoint("21"));
    pointer("pointermove", document, ...monthPoint("22"));
    const bars = [...document.querySelectorAll(".ww-month__event[data-move]")];
    expect(bars.map((bar) => bar.textContent)).toEqual(["Standup 22 09:00-22 09:30"]);
    pointer("pointerup", document, ...monthPoint("22"));
  });

  it("draws an event moved in the month view blocked where a day it reaches is disabled, and keeps it", () => {
    const onEventChange = vi.fn();
    const night: Item = { id: "n", title: "Deploy", start: THU(22), end: new Date(2024, 4, 17, 2) };
    mount({
      view: "month",
      renderEvent,
      items: [night],
      onEventChange,
      getIsDayDisabled: (day) => day.getDate() === 23,
    });
    pointer("pointerdown", $(".ww-month__event[data-key='n']"), ...monthPoint("16"));
    pointer("pointermove", document, ...monthPoint("21"));
    pointer("pointermove", document, ...monthPoint("22"));
    const bars = [...document.querySelectorAll(".ww-month__event[data-move]")];
    expect(bars.length).toBeGreaterThan(0);
    expect(bars.every((bar) => bar.classList.contains("ww-month__event--blocked"))).toBe(true);
    pointer("pointerup", document, ...monthPoint("22"));
    expect(onEventChange).not.toHaveBeenCalled();
  });

  it("gives the new days to an event stretched in the month view", () => {
    mount({ view: "month", renderEvent });
    pointer("pointerdown", $(".ww-month__event[data-key='a'] .ww-month__resize--end"), ...monthPoint("16"));
    pointer("pointermove", document, ...monthPoint("17"));
    pointer("pointermove", document, ...monthPoint("18"));
    expect($(".ww-month__event[data-key='a']").textContent).toBe("Standup 16 09:00-18 09:30");
    pointer("pointerup", document, ...monthPoint("18"));
  });
});

describe("a time frame and events across midnight", () => {
  const FRI = (h: number, m = 0) => new Date(2024, 4, 17, h, m);
  // Thursday 18:00 to Friday 09:00, and Thursday 22:00 to Friday 02:00
  const shift: Item = { id: "s", title: "Shift", start: THU(18), end: FRI(9) };
  const deploy: Item = { id: "d", title: "Deploy", start: THU(22), end: FRI(2) };
  const frame = { hourMin: 8, hourMax: 19 };

  beforeEach(() => {
    mockLayout();
    vi.setSystemTime(NOW);
  });

  it("moves an event across midnight that starts and ends in the frame", () => {
    const onEventChange = vi.fn();
    mount({ items: [shift], onEventChange, timeFrame: frame });
    // grabbed 5 minutes after its start, dropped on Friday 17:05
    drag($(".ww-event[data-key='s'] .ww-event__content"), [350, 18 * 60 + 5], [450, 17 * 60 + 5]);
    expect(onEventChange).toHaveBeenCalledWith(shift, FRI(17), new Date(2024, 4, 18, 8), TIMED);
  });

  it("blocks an event across midnight that would start or end outside the frame", () => {
    const onEventChange = vi.fn();
    mount({ items: [shift], onEventChange, timeFrame: frame });
    pointer("pointerdown", $(".ww-event[data-key='s'] .ww-event__content"), 350, 18 * 60 + 5);
    pointer("pointermove", document, 400, 20 * 60);
    // Friday 22:00 to Saturday 13:00
    pointer("pointermove", document, 450, 22 * 60 + 5);
    const ghosts = $$(".ww-event--ghost");
    expect(ghosts.length).toBeGreaterThan(0);
    expect(ghosts.every((ghost) => ghost.classList.contains("ww-event--blocked"))).toBe(true);
    pointer("pointerup", document, 450, 22 * 60 + 5);
    expect(onEventChange).not.toHaveBeenCalled();
  });

  it("offers resizing an event only where some of it lies in the frame, across midnight too", () => {
    const evening: Item = { id: "e", title: "Evening", start: THU(20), end: THU(21) };
    // resized to the frame's end and start: 19:00 to Friday 08:00
    const night: Item = { id: "n", title: "Night", start: THU(19), end: FRI(8) };
    mount({ items: [shift, deploy, evening, night], timeFrame: frame });
    const edges = (key: string) => $$(`.ww-event[data-key='${key}'] .ww-event__resize`).length;
    // the shift's top edge on Thursday, its bottom edge on Friday
    expect(edges("s")).toBe(2);
    expect(edges("d")).toBe(0);
    expect(edges("e")).toBe(0);
    expect(edges("n")).toBe(2);
  });

  it("stretches an event into the next day, ending it in that day's frame", () => {
    const onEventChange = vi.fn();
    mount({ onEventChange, timeFrame: frame });
    // Review, Thursday 14:00-15:00: its bottom edge to Friday 03:00 stops at 08:00
    drag($(".ww-event[data-key='b'] .ww-event__resize--bottom"), [350, 900], [450, 180]);
    expect(onEventChange).toHaveBeenCalledWith(ITEMS[1], THU(14), FRI(8), TIMED);
  });

  it("keeps to the frame in the month view: edges in it, no past day", () => {
    const onEventChange = vi.fn();
    mount({ view: "month", items: [shift, deploy, ...ITEMS], onEventChange, timeFrame: frame });
    const move = (key: string, from: string, to: string) => {
      pointer("pointerdown", $(`.ww-month__event[data-key='${key}']`), ...monthPoint(from));
      pointer("pointermove", document, monthPoint(to)[0] - 10, monthPoint(to)[1]);
      pointer("pointermove", document, ...monthPoint(to));
      pointer("pointerup", document, ...monthPoint(to));
    };
    move("d", "16", "21");
    move("a", "16", "14");
    expect(onEventChange).not.toHaveBeenCalled();
    move("s", "16", "21");
    expect(onEventChange).toHaveBeenCalledWith(shift, new Date(2024, 4, 21, 18), new Date(2024, 4, 22, 9), TIMED);
  });

  it("stretches an event under way by its end edge in the month view, as on the timeline", () => {
    const onEventChange = vi.fn();
    // Wednesday 09:00-11:00, under way at 10:00: its start is before now, its end edge moves
    const meeting: Item = {
      id: "m",
      title: "Meeting",
      start: new Date(2024, 4, 15, 9),
      end: new Date(2024, 4, 15, 11),
    };
    mount({ view: "month", items: [meeting], onEventChange, timeFrame: frame });
    drag($(".ww-month__event[data-key='m'] .ww-month__resize--end"), monthPoint("15"), monthPoint("16"));
    expect(onEventChange).toHaveBeenCalledWith(meeting, new Date(2024, 4, 15, 9), THU(11), TIMED);
  });

  it("marks the month's past days as taking no event, only with a time frame", () => {
    const pastMark = () => {
      const cell = $$(".ww-month__day").find((el) => el.textContent?.startsWith("14") && !el.dataset.outside);
      return cell?.hasAttribute("data-past");
    };
    mount({ view: "month", timeFrame: frame });
    expect(pastMark()).toBe(true);
    calendar?.update({ timeFrame: undefined });
    expect(pastMark()).toBe(false);
  });

  it("creates an event in the month view in the frame, not on a past day", () => {
    const onEventCreate = vi.fn();
    vi.setSystemTime(new Date(2024, 4, 15, 21));
    mount({ view: "month", onEventCreate, timeFrame: frame });
    const day = (n: string) =>
      $$(".ww-month__day").find((el) => el.textContent?.startsWith(n) && el.dataset.outside === undefined)!;
    day("14").dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect(onEventCreate).not.toHaveBeenCalled();
    // 21:00 is past the frame: the hour before its end
    day("20").dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect(onEventCreate).toHaveBeenCalledWith(new Date(2024, 4, 20, 18), new Date(2024, 4, 20, 19), TIMED);
  });
});

describe("allowAcrossMidnight false", () => {
  const FRI = (h: number, m = 0) => new Date(2024, 4, 17, h, m);
  // Thursday 18:00 to Friday 09:00: across midnight already
  const shift: Item = { id: "s", title: "Shift", start: THU(18), end: FRI(9) };

  beforeEach(() => {
    mockLayout();
    vi.setSystemTime(NOW);
  });

  it("keeps a resized edge in the event's day", () => {
    const onEventChange = vi.fn();
    mount({ onEventChange, allowAcrossMidnight: false });
    // Review, Thursday 14:00-15:00: its bottom edge to Friday 03:00 stops at Thursday's midnight
    drag($(".ww-event[data-key='b'] .ww-event__resize--bottom"), [350, 900], [450, 180]);
    expect(onEventChange).toHaveBeenCalledWith(ITEMS[1], THU(14), FRI(0), TIMED);
  });

  it("still moves an event across midnight in items, keeping its days", () => {
    const onEventChange = vi.fn();
    mount({ items: [shift], onEventChange, allowAcrossMidnight: false });
    drag($(".ww-event[data-key='s'] .ww-event__content"), [350, 18 * 60 + 5], [450, 17 * 60 + 5]);
    expect(onEventChange).toHaveBeenCalledWith(shift, FRI(17), new Date(2024, 4, 18, 8), TIMED);
  });

  it("does not stretch an event at a time of day into other days in the month view", () => {
    const onEventChange = vi.fn();
    mount({ view: "month", onEventChange, allowAcrossMidnight: false });
    drag($(".ww-month__event[data-key='a'] .ww-month__resize--end"), monthPoint("16"), monthPoint("18"));
    expect(onEventChange).not.toHaveBeenCalled();
  });

  it("cuts an event created in the month view late in the day at midnight", () => {
    const onEventCreate = vi.fn();
    vi.setSystemTime(new Date(2024, 4, 15, 23, 30));
    mount({ view: "month", onEventCreate, allowAcrossMidnight: false });
    const day = $$(".ww-month__day").find((el) => el.textContent?.startsWith("20") && el.dataset.outside === undefined);
    day?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect(onEventCreate).toHaveBeenCalledWith(new Date(2024, 4, 20, 23, 30), new Date(2024, 4, 21), TIMED);
  });
});

describe("touch", () => {
  const HOLD = 500;

  beforeEach(() => {
    mockLayout();
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(NOW);
  });

  function touch(type: string, target: EventTarget, x: number, y: number) {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        pointerId: 1,
        isPrimary: true,
        button: 0,
        pointerType: "touch",
      })
    );
  }

  /** Whether a cancelable `touchmove` on `target` would scroll the page. */
  function touchMoveScrolls(target: EventTarget) {
    const event = new Event("touchmove", { bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return !event.defaultPrevented;
  }

  it("creates an event after a long press, showing the slot before the finger moves", () => {
    const onEventCreate = vi.fn();
    mount({ onEventCreate });
    const drawer = $$(".ww-dayweek__drawer")[4];

    touch("pointerdown", drawer, 450, 600);
    vi.advanceTimersByTime(HOLD - 1);
    expect($(".ww-dayweek__spotlight")).toBeNull();
    expect(touchMoveScrolls(drawer)).toBe(true);

    vi.advanceTimersByTime(1);
    expect($(".ww-dayweek__spotlight")).not.toBeNull();
    expect(touchMoveScrolls(drawer)).toBe(false);

    touch("pointermove", document, 450, 720);
    touch("pointerup", document, 450, 720);
    expect(onEventCreate).toHaveBeenCalledWith(new Date(2024, 4, 17, 10, 0), new Date(2024, 4, 17, 12, 0), TIMED);
    expect(touchMoveScrolls(drawer)).toBe(true);
  });

  it("leaves a swipe to scroll, and takes the next touch", () => {
    const onEventCreate = vi.fn();
    mount({ onEventCreate });
    const drawer = $$(".ww-dayweek__drawer")[4];

    touch("pointerdown", drawer, 450, 600);
    touch("pointermove", document, 450, 640);
    vi.advanceTimersByTime(HOLD);
    touch("pointerup", document, 450, 700);
    expect(onEventCreate).not.toHaveBeenCalled();
    expect($(".ww-dayweek__spotlight")).toBeNull();

    touch("pointerdown", drawer, 450, 600);
    vi.advanceTimersByTime(HOLD);
    touch("pointermove", document, 450, 660);
    touch("pointerup", document, 450, 660);
    expect(onEventCreate).toHaveBeenCalledTimes(1);
  });

  it("moves an event after a long press", () => {
    const onEventChange = vi.fn();
    mount({ onEventChange });
    const content = $(".ww-event[data-key='b'] .ww-event__content");

    touch("pointerdown", content, 350, 850);
    vi.advanceTimersByTime(HOLD);
    expect($(".ww-event--ghost")).not.toBeNull();

    touch("pointermove", document, 550, 910);
    touch("pointerup", document, 550, 910);
    expect(onEventChange).toHaveBeenCalledWith(
      ITEMS[1],
      new Date(2024, 4, 18, 15, 0),
      new Date(2024, 4, 18, 16, 0),
      TIMED
    );
  });

  it("keeps the bar a month drag started on in the page until it ends", () => {
    const onEventChange = vi.fn();
    mount({ view: "month", onEventChange });
    const bar = $(".ww-month__event[data-key='a']");

    touch("pointerdown", bar, ...monthPoint("16"));
    vi.advanceTimersByTime(HOLD);
    touch("pointermove", document, ...monthPoint("17"));
    touch("pointermove", document, ...monthPoint("22"));
    // the touch still sends its moves to it, and they must not scroll the page
    expect(bar.isConnected).toBe(true);
    expect(touchMoveScrolls(bar)).toBe(false);
    expect($$(".ww-month__event[data-key='a']")).toHaveLength(1);

    touch("pointerup", document, ...monthPoint("22"));
    expect(onEventChange).toHaveBeenCalledTimes(1);
  });

  it("puts the month's bar back after a drag that ends where it started", () => {
    mount({ view: "month" });
    const bar = $(".ww-month__event[data-key='a']");
    touch("pointerdown", bar, ...monthPoint("16"));
    vi.advanceTimersByTime(HOLD);
    touch("pointermove", document, ...monthPoint("22"));
    touch("pointercancel", document, ...monthPoint("22"));
    expect(bar.isConnected).toBe(false);
    expect($$(".ww-month__event[data-key='a']")).toHaveLength(1);

    // never drawn on another day, it is the event's bar still
    const same = $(".ww-month__event[data-key='a']");
    touch("pointerdown", same, ...monthPoint("16"));
    vi.advanceTimersByTime(HOLD);
    touch("pointercancel", document, ...monthPoint("16"));
    expect($$(".ww-month__event[data-key='a']")).toHaveLength(1);
  });

  it("resizes an event from its edge at once", () => {
    const onEventChange = vi.fn();
    mount({ onEventChange });
    const handle = $(".ww-event[data-key='b'] .ww-event__resize--bottom");

    touch("pointerdown", handle, 350, 900);
    touch("pointermove", document, 350, 930);
    touch("pointermove", document, 350, 960);
    touch("pointerup", document, 350, 960);
    expect(onEventChange).toHaveBeenCalledWith(ITEMS[1], THU(14), THU(16), TIMED);
  });
});

describe("compact layout", () => {
  /** Lays the calendar out `width` pixels wide. */
  const mockWidth = (width: number) =>
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width,
      height: 600,
      right: width,
      bottom: 600,
      x: 0,
      y: 0,
    } as DOMRect);

  const viewportHeight = () => $(".ww-dayweek__viewport").style.height;

  it("is regular in a wide container", () => {
    mockWidth(1200);
    const { element } = mount();
    expect(element.classList.contains("ww-calendar--compact")).toBe(false);
    expect(viewportHeight()).toBe(`${24 * 60}px`);
  });

  it("has shorter hours in a compact container", () => {
    mockWidth(760);
    const { element } = mount();
    expect(element.classList.contains("ww-calendar--compact")).toBe(true);
    expect(element.classList.contains("ww-calendar--narrow")).toBe(false);
    expect(viewportHeight()).toBe(`${24 * 44}px`);
  });

  it("keeps an explicit hourHeight", () => {
    mockWidth(760);
    mount({ views: { week: { hourHeight: 50 } } });
    expect(viewportHeight()).toBe(`${24 * 50}px`);
  });

  it("picks the view from a list in a narrow container", () => {
    mockWidth(390);
    const onChangeView = vi.fn();
    const { element } = mount({ onChangeView });
    expect(element.classList.contains("ww-calendar--narrow")).toBe(true);
    expect(viewportHeight()).toBe(`${24 * 40}px`);

    const toggle = $(".ww-view-select");
    expect(toggle.getAttribute("aria-label")).toBe("View: Week");
    toggle.click();
    const list = document.querySelector<HTMLElement>(".ww-view-list");
    expect(list?.getAttribute("role")).toBe("listbox");
    const options = [...document.querySelectorAll<HTMLElement>(".ww-view-list__option")];
    expect(options.map((o) => o.textContent)).toEqual(["Day", "Week", "Month", "Year", "Agenda"]);
    expect(options[1]?.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(options[1]);

    list?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    expect(document.activeElement).toBe(options[2]);
    list?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(onChangeView).toHaveBeenCalledWith("month");
    expect(document.querySelector(".ww-view-list")).toBeNull();
    expect($(".ww-view-select").getAttribute("aria-label")).toBe("View: Month");
  });

  it("closes the view list with Escape", () => {
    mockWidth(390);
    mount();
    $(".ww-view-select").click();
    document
      .querySelector(".ww-view-list")
      ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(document.querySelector(".ww-view-list")).toBeNull();
    expect(document.activeElement).toBe($(".ww-view-select"));
  });
});

describe("views", () => {
  const tabs = () => $$(".ww-toolbar__view").map((el) => el.textContent);

  it("offers every view, with or without options", () => {
    const instance = mount({ views: { week: { timeStep: 30 } } });
    expect(tabs()).toEqual(["Day", "Week", "Month", "Year", "Agenda"]);
    instance.update({ views: undefined });
    expect(tabs()).toEqual(["Day", "Week", "Month", "Year", "Agenda"]);
  });
});

describe("createCalendarBase", () => {
  const tabs = () => $$(".ww-toolbar__view").map((el) => el.textContent);
  const base = (views: Parameters<typeof createCalendarBase<Item>>[1]["views"]) =>
    createCalendarBase<Item>(container, {
      adapter: new DateFnsAdapter(),
      items: ITEMS,
      eventKeyResolver: (item) => item.id,
      eventTimeFrameResolver: (item) => ({ start: item.start, end: item.end }),
      renderEvent: (item) => item.title,
      views,
    });

  it("offers only the views given", () => {
    const instance = base({ week: weekView(), month: monthView() });
    expect(tabs()).toEqual(["Week", "Month"]);
    instance.setView("day");
    expect(instance.view).toBe("week");
    instance.destroy();
  });

  it("shows the first view in place of one not offered", () => {
    const instance = base({ day: dayView(), month: monthView() });
    expect(instance.view).toBe("day");
    instance.destroy();
  });

  it("renders the month view with its options", () => {
    const onDayClick = vi.fn();
    const instance = base({
      month: monthView<Item>({ renderDay: (_date, items) => (items.length ? String(items.length) : null), onDayClick }),
    });
    expect($$(".ww-toolbar__views")).toHaveLength(0);
    expect($$(".ww-month__day-content").map((el) => el.textContent)).toEqual(["2"]);
    $(".ww-month__day[role=button]").click();
    expect(onDayClick).toHaveBeenCalledTimes(1);
    instance.destroy();
  });

  it("takes the time step of a view", () => {
    mockLayout();
    const onEventCreate = vi.fn();
    const instance = createCalendarBase<Item>(container, {
      adapter: new DateFnsAdapter(),
      views: { week: weekView({ timeStep: 60 }) },
      onEventCreate,
    });
    drag($$(".ww-dayweek__drawer")[4], [450, 607], [450, 680]);
    expect(onEventCreate).toHaveBeenCalledWith(new Date(2024, 4, 17, 10, 0), new Date(2024, 4, 17, 12, 0), TIMED);
    instance.destroy();
  });

  it("changes its views on update", () => {
    const instance = base({ day: dayView(), week: weekView() });
    instance.update({ views: { month: monthView() } });
    expect(instance.view).toBe("month");
    expect($$(".ww-toolbar__views")).toHaveLength(0);
    instance.destroy();
  });

  it("gives the month view the event type of the calendar", () => {
    const instance = createCalendarBase<Item>(container, {
      adapter: new DateFnsAdapter(),
      items: ITEMS,
      eventKeyResolver: (item) => item.id,
      eventTimeFrameResolver: (item) => ({ start: item.start, end: item.end }),
      views: {
        month: monthView({
          renderDay: (_date, items) => {
            expectTypeOf(items).toEqualTypeOf<Item[]>();
            return items.map((item) => item.title).join() || null;
          },
        }),
      },
    });
    expect($(".ww-month__day-content").textContent).toContain("Standup");
    instance.destroy();
  });

  it("needs at least one view", () => {
    expect(() => base({})).toThrow("at least one view");
  });
});

describe("hidden events", () => {
  it("points to the events above and below the scrolled timeline", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 1200,
      height: 600,
      right: 1200,
      bottom: 600,
      x: 0,
      y: 0,
    } as DOMRect);
    // 1px a minute: 10:00–13:00 in view
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(180);
    vi.spyOn(Element.prototype, "scrollTop", "get").mockReturnValue(600);
    mount({ scrollable: true });

    const scroller = $(".ww-dayweek__body");
    const scrollTo = vi.fn();
    scroller.scrollTo = scrollTo;
    scroller.dispatchEvent(new Event("scroll"));

    const thursday = $$(".ww-dayweek__hidden-column")[3];
    const [above, below] = [...(thursday?.querySelectorAll<HTMLElement>(".ww-hidden-events") ?? [])];
    expect(above?.dataset.direction).toBe("above");
    expect(above?.getAttribute("aria-label")).toBe("Earlier events: 1, 09:00");
    expect(above?.textContent).toContain("9:00");
    expect(below?.getAttribute("aria-label")).toMatch(/^Later events: 1, /);
    expect($$(".ww-hidden-events")).toHaveLength(2);

    above?.click();
    expect(scrollTo).toHaveBeenCalledWith({ top: 9 * 60 - 8, behavior: "smooth" });
  });

  it("is absent from a timeline that is not scrollable", () => {
    mount();
    expect(container.querySelector(".ww-dayweek__hidden")).toBeNull();
  });
});

describe("localization", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  it("renders the interface and dates in the adapter's language", () => {
    mount({ adapter: new DateFnsAdapter({ locale: ru }) });

    expect(button("Сегодня")).toBeTruthy();
    expect(button("Месяц")).toBeTruthy();
    expect(button("Вперёд")).toBeTruthy();
    expect(heading()).toContain("13–19 мая 2024 г.");
    expect($$(".ww-dayweek__time")[9].textContent).toBe("9:00");
  });

  it("switches language, dates and first day of the week with update()", () => {
    const instance = mount({ adapter: new DateFnsAdapter({ locale: enUS }), view: "week" });
    // en-US: weeks start on Sunday, 12-hour clock
    expect(heading()).toContain("May 12 – 18, 2024");
    expect($$(".ww-dayweek__time")[13].textContent).toBe("1:00 PM");

    instance.update({ adapter: new DateFnsAdapter({ locale: ru }) });
    expect(button("Сегодня")).toBeTruthy();
    expect(button("Today")).toBeUndefined();
    // still the week that contains today, now from Monday
    expect(heading()).toContain("13–19 мая 2024 г.");
    expect($$(".ww-dayweek__time")[13].textContent).toBe("13:00");
  });

  it("overrides single strings and keeps an explicit startWeek", () => {
    mount({ adapter: new DateFnsAdapter({ locale: enUS }), startWeek: 1, messages: { today: "Now" } });

    expect(button("Now")).toBeTruthy();
    expect(button("Week")).toBeTruthy();
    expect(heading()).toContain("May 13 – 19, 2024");
  });

  it("translates the hidden-events label of the month view", () => {
    const at = (h: number) => ({ id: `e${h}`, title: `E${h}`, start: THU(h), end: THU(h, 30) });
    mount({ adapter: new DateFnsAdapter({ locale: ru }), view: "month", items: [8, 9, 10, 11, 12].map(at) });

    expect($(".ww-month__more").textContent).toBe("ещё 2");
  });
});

describe("year view", () => {
  const yearCalendar = (views: Parameters<typeof createCalendarBase<Item>>[1]["views"], options = {}) =>
    createCalendarBase<Item>(container, {
      adapter: new DateFnsAdapter(),
      items: ITEMS,
      eventKeyResolver: (item) => item.id,
      eventTimeFrameResolver: (item) => ({ start: item.start, end: item.end }),
      renderEvent: (item) => item.title,
      view: "year",
      views,
      ...options,
    });
  const day = (date: Date) => $(`[data-ww-day="${date.getTime()}"]`);

  it("shows the twelve months of the year, a dot on each day with events", () => {
    const instance = yearCalendar({ week: weekView(), year: yearView() });
    expect($$(".ww-toolbar__view").map((el) => el.textContent)).toEqual(["Week", "Year"]);
    expect(heading()).toBe("2024");
    expect($$(".ww-year__month")).toHaveLength(12);
    expect($$(".ww-year__month")[0].getAttribute("aria-label")).toBe("January");
    expect($$(".ww-year__day")).toHaveLength(366);
    // the two events are on Thursday 16 May
    expect($$(".ww-year__dot")).toHaveLength(1);
    expect(day(new Date(2024, 4, 16)).querySelector(".ww-year__dot")).not.toBeNull();
    // today, the only day in the tab order
    expect($$('.ww-year__day[tabindex="0"]')).toEqual([day(new Date(2024, 4, 15))]);
    expect(day(new Date(2024, 4, 15)).getAttribute("aria-current")).toBe("date");
    instance.destroy();
  });

  it("goes by years, its days disabled when nothing opens them", () => {
    const instance = yearCalendar({ year: yearView() });
    expect(day(new Date(2024, 4, 15)).hasAttribute("disabled")).toBe(true);
    instance.next();
    expect(heading()).toBe("2025");
    expect(instance.viewValue).toEqual(new Date(2025, 0, 1));
    // not today's year: 1 January in the tab order
    expect($$('.ww-year__day[tabindex="0"]')).toEqual([day(new Date(2025, 0, 1))]);
    instance.destroy();
  });

  it("opens a clicked day in the day view, else the week view", () => {
    const onChangeView = vi.fn();
    const instance = yearCalendar({ week: weekView(), month: monthView(), year: yearView() }, { onChangeView });
    day(new Date(2024, 1, 14)).click();
    expect(instance.view).toBe("week");
    expect(onChangeView).toHaveBeenCalledWith("week");
    expect(instance.viewValue).toEqual(new Date(2024, 1, 12));
    instance.destroy();
  });

  it("opens a month's name in the month view", () => {
    const instance = yearCalendar({ day: dayView(), month: monthView(), year: yearView() });
    button("March").click();
    expect(instance.view).toBe("month");
    expect(instance.viewValue).toEqual(new Date(2024, 2, 1));
    instance.destroy();
  });

  it("draws the user's mark and reports a click with onDayClick", () => {
    const onDayClick = vi.fn();
    const instance = yearCalendar({
      week: weekView(),
      year: yearView<Item>({ renderDay: (_date, items) => (items.length ? String(items.length) : null), onDayClick }),
    });
    expect(day(new Date(2024, 4, 16)).querySelector(".ww-year__day-mark")?.textContent).toBe("2");
    expect($$(".ww-year__dot")).toHaveLength(0);
    day(new Date(2024, 4, 16)).click();
    expect(onDayClick).toHaveBeenCalledWith(new Date(2024, 4, 16));
    expect(instance.view).toBe("year");
    instance.destroy();
  });

  it("moves between days with the arrow keys", () => {
    const instance = yearCalendar({ week: weekView(), year: yearView() });
    const today = day(new Date(2024, 4, 15));
    today.focus();
    today.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    expect(document.activeElement).toBe(day(new Date(2024, 4, 22)));
    expect($$('.ww-year__day[tabindex="0"]')).toEqual([day(new Date(2024, 4, 22))]);
    day(new Date(2024, 4, 22)).dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    expect(document.activeElement).toBe(day(new Date(2024, 4, 21)));
    instance.destroy();
  });

  it("is among the views of createCalendar, with its options", () => {
    const onDayClick = vi.fn();
    mount({ view: "year", views: { year: { onDayClick } } });
    expect($$(".ww-toolbar__view").map((el) => el.textContent)).toEqual(["Day", "Week", "Month", "Year", "Agenda"]);
    day(new Date(2024, 4, 15)).click();
    expect(onDayClick).toHaveBeenCalledWith(new Date(2024, 4, 15));
  });
});

describe("the selected day", () => {
  const allViews = () =>
    createCalendarBase<Item>(container, {
      adapter: new DateFnsAdapter(),
      items: ITEMS,
      eventKeyResolver: (item) => item.id,
      eventTimeFrameResolver: (item) => ({ start: item.start, end: item.end }),
      renderEvent: (item) => item.title,
      view: "year",
      startWeek: 1,
      views: { day: dayView(), week: weekView(), month: monthView(), year: yearView() },
    });
  const dateLong = (date: Date) => new DateFnsAdapter().format(date, "dateLong");

  it("stays when switching views: a day picked in the year opens again from the month", () => {
    const instance = allViews();
    $(`[data-ww-day="${new Date(2024, 2, 18).getTime()}"]`).click();
    expect(instance.view).toBe("day");
    expect(instance.viewValue).toEqual(new Date(2024, 2, 18));

    instance.setView("month");
    expect(instance.viewValue).toEqual(new Date(2024, 2, 1));
    instance.setView("day");
    expect(instance.viewValue).toEqual(new Date(2024, 2, 18));
    instance.setView("week");
    expect(instance.viewValue).toEqual(new Date(2024, 2, 18));
    instance.setView("year");
    instance.setView("day");
    expect(instance.viewValue).toEqual(new Date(2024, 2, 18));
    instance.destroy();
  });

  it("moves with the arrows: the next month keeps its day", () => {
    const instance = allViews();
    $(`[data-ww-day="${new Date(2024, 2, 18).getTime()}"]`).click();
    instance.setView("month");
    button("Next").click();
    expect(instance.viewValue).toEqual(new Date(2024, 3, 1));
    instance.setView("day");
    expect(instance.viewValue).toEqual(new Date(2024, 3, 18));
    instance.destroy();
  });

  it("opens in the day view from a day's number in the month view and its header in the week view", () => {
    const instance = allViews();
    instance.setView("month");
    button(dateLong(new Date(2024, 4, 22))).click();
    expect(instance.view).toBe("day");
    expect(instance.viewValue).toEqual(new Date(2024, 4, 22));

    instance.setView("week");
    button(`24 Fri, ${dateLong(new Date(2024, 4, 24))}`).click();
    expect(instance.view).toBe("day");
    expect(instance.viewValue).toEqual(new Date(2024, 4, 24));
    instance.destroy();
  });
});
