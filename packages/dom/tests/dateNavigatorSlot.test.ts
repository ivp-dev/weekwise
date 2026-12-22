import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { createCalendar, type CalendarInstance, type CalendarOptions, type DateNavigatorRenderProps } from "../src";

// Wednesday 15 May 2024; the week (Monday start) is 13…19 May
const VALUE = new Date(2024, 4, 15);

let container: HTMLElement;
let calendar: CalendarInstance<unknown> | null = null;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
});

afterEach(() => {
  calendar?.destroy();
  calendar = null;
  container.remove();
});

/** The heading alone in the toolbar, and the date picker in a column of the page's. */
function sidebarNavigator(column: HTMLElement, onPick?: () => void) {
  return ({ dateNavigator, datePicker }: DateNavigatorRenderProps) => {
    const header = document.createElement("button");
    header.textContent = "New event";
    column.append(header, datePicker({ compact: true, onPick }), "Calendars");
    return dateNavigator({ picker: false });
  };
}

function mount(extra: Partial<CalendarOptions<unknown>> = {}) {
  const onChangeViewValue = vi.fn();
  calendar = createCalendar(container, {
    adapter: new DateFnsAdapter(),
    viewValue: VALUE,
    onChangeViewValue,
    ...extra,
  });
  const picker = () => container.querySelector<HTMLElement>(".ww-date-picker-panel");
  const pickerButtons = () => [...(picker()?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
  const pressed = () =>
    pickerButtons()
      .filter((button) => button.getAttribute("aria-pressed") === "true")
      .map((button) => button.textContent);
  const day = (text: string) => {
    const found = pickerButtons().find((button) => button.textContent === text);
    if (!found) throw new Error(`No day ${text}`);
    return found;
  };
  const heading = () => container.querySelector(".ww-toolbar .ww-navigator__label")?.textContent?.replace(/\s+/g, " ");
  const toggle = () => container.querySelector(".ww-navigator__toggle");
  const lastValue = () => (onChangeViewValue.mock.lastCall?.[0] as Date | undefined)?.toDateString();
  return { picker, pressed, day, heading, toggle, lastValue };
}

describe("renderDateNavigator", () => {
  it("is the heading with the date picker in a popover by default", () => {
    const { toggle, picker } = mount();
    expect(toggle()?.tagName).toBe("BUTTON");
    expect(picker()).toBeNull();
  });

  it("puts the page's content in place of it: the heading alone, and the date picker in a column", () => {
    const column = document.createElement("aside");
    const onPick = vi.fn();
    const render = vi.fn(sidebarNavigator(column, onPick));
    const { pressed, day, heading, toggle, lastValue } = mount({ renderDateNavigator: render });
    // the page puts its column in the calendar's element, for its theme and font
    calendar?.element.prepend(column);
    // the heading, without the popover's button
    expect(toggle()?.tagName).toBe("SPAN");
    expect(heading()).toBe("13 – 19 May 2024");
    expect(pressed()).toEqual(["13", "14", "15", "16", "17", "18", "19"]);

    day("28").click();
    // the week of the day: the calendar reports its first day
    expect(lastValue()).toBe(new Date(2024, 4, 27).toDateString());
    expect(onPick).toHaveBeenCalledTimes(1);
    // the date picker and the heading follow the calendar
    expect(pressed()).toEqual(["27", "28", "29", "30", "31", "1", "2"]);
    expect(heading()).toBe("27 May – 2 Jun 2024");

    calendar?.next();
    expect(pressed()).toEqual(["3", "4", "5", "6", "7", "8", "9"]);
    // made once: the page's content stays across the calendar's renders
    expect(render).toHaveBeenCalledTimes(1);
    expect(column.parentElement).toBe(calendar?.element);

    calendar?.update({ renderDateNavigator: undefined });
    expect(toggle()?.tagName).toBe("BUTTON");
  });

  it("keeps the date picker's popover in a navigator of the page's", () => {
    const { toggle } = mount({
      renderDateNavigator: ({ dateNavigator }) => {
        const content = document.createDocumentFragment();
        const menu = document.createElement("button");
        menu.className = "my-menu";
        content.append(menu, dateNavigator());
        return content;
      },
    });
    expect(container.querySelector(".ww-toolbar > .my-menu")).not.toBeNull();
    expect(toggle()?.getAttribute("aria-haspopup")).toBe("dialog");
  });

  it("picks at the calendar's view: a day, a month, a year", () => {
    const column = () => document.createElement("div");
    expect(
      mount({ view: "day", renderDateNavigator: sidebarNavigator(container.appendChild(column())) }).pressed()
    ).toEqual(["15"]);
    calendar?.destroy();
    container.replaceChildren();

    const month = mount({ view: "month", renderDateNavigator: sidebarNavigator(container.appendChild(column())) });
    expect(month.pressed()).toEqual(["May"]);
    month.day("Aug").click();
    expect(month.lastValue()).toBe(new Date(2024, 7, 1).toDateString());
    expect(month.pressed()).toEqual(["Aug"]);
    calendar?.destroy();
    container.replaceChildren();

    const year = mount({ view: "year", renderDateNavigator: sidebarNavigator(container.appendChild(column())) });
    expect(year.pressed()).toEqual(["2024"]);
    year.day("2026").click();
    expect(year.lastValue()).toBe(new Date(2026, 0, 1).toDateString());
  });

  it("follows a change of view", () => {
    const { pressed } = mount({
      renderDateNavigator: sidebarNavigator(container.appendChild(document.createElement("div"))),
    });
    calendar?.setView("month");
    expect(pressed()).toEqual(["May"]);
  });

  it("leaves the page's content in its place, focused, as the calendar renders", () => {
    const menu = document.createElement("button");
    mount({
      renderDateNavigator: ({ dateNavigator, datePicker }) => {
        const content = document.createDocumentFragment();
        content.append(menu, dateNavigator({ picker: false }), datePicker());
        return content;
      },
    });
    menu.focus();
    calendar?.update({ items: [] });
    calendar?.setView("month");
    expect(document.activeElement).toBe(menu);
    // the rest of the toolbar is made anew after it, once
    expect(container.querySelectorAll(".ww-toolbar__nav")).toHaveLength(1);
    expect(container.querySelector(".ww-toolbar")?.firstElementChild).toBe(menu);
    expect(container.querySelector(".ww-toolbar__view--active")?.textContent).toBe("Month");

    // no longer given: the default navigator takes its place
    calendar?.update({ renderDateNavigator: undefined });
    expect(menu.isConnected).toBe(false);
    expect(container.querySelectorAll(".ww-toolbar > *").length).toBeGreaterThan(2);
  });

  it("leaves Escape to the page, but to zoom back in", () => {
    const { picker } = mount({
      renderDateNavigator: sidebarNavigator(container.appendChild(document.createElement("div"))),
    });
    const onEscape = vi.fn();
    container.addEventListener("keydown", onEscape);
    const title = () => picker()?.querySelector<HTMLElement>(".ww-popover__title");
    const escape = () => {
      const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
      title()?.dispatchEvent(event);
      return event;
    };
    const days = title()?.textContent;
    title()?.click();
    expect(title()?.textContent).not.toBe(days);
    // back to the days
    expect(escape().defaultPrevented).toBe(true);
    expect(title()?.textContent).toBe(days);
    expect(onEscape).not.toHaveBeenCalled();
    // nothing of the picker's to close: e.g. the page's drawer closes
    expect(escape().defaultPrevented).toBe(false);
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it("marks the new day past midnight, on the month it was paged to", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date(2024, 4, 31, 23, 59));
      const { picker } = mount({
        renderDateNavigator: sidebarNavigator(container.appendChild(document.createElement("div"))),
      });
      picker()?.querySelectorAll<HTMLElement>(".ww-popover__nav")[1]?.click();
      vi.setSystemTime(new Date(2024, 5, 1, 0, 1));
      calendar?.update({});
      expect(picker()?.querySelector(".ww-popover__title")?.textContent).toContain("June");
      expect(picker()?.querySelector('[aria-current="date"]')?.textContent).toBe("1");
    } finally {
      vi.useRealTimers();
    }
  });
});
