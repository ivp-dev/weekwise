import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { createCalendar, sidebar, type CalendarInstance, type CalendarOptions, type SidebarOptions } from "../src";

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

function mount(options: SidebarOptions | undefined, extra: Partial<CalendarOptions<unknown>> = {}) {
  const onChangeViewValue = vi.fn();
  calendar = createCalendar(container, {
    adapter: new DateFnsAdapter(),
    viewValue: VALUE,
    onChangeViewValue,
    sidebar: options && sidebar(options),
    ...extra,
  });
  const aside = () => container.querySelector<HTMLElement>("aside");
  const sidebarButtons = () => [...(aside()?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
  const pressed = () =>
    sidebarButtons()
      .filter((button) => button.getAttribute("aria-pressed") === "true")
      .map((button) => button.textContent);
  const day = (text: string) => {
    const found = sidebarButtons().find((button) => button.textContent === text);
    if (!found) throw new Error(`No day ${text}`);
    return found;
  };
  const toggle = () => container.querySelector<HTMLButtonElement>(".ww-toolbar__sidebar");
  const lastValue = () => (onChangeViewValue.mock.lastCall?.[0] as Date | undefined)?.toDateString();
  return { aside, pressed, day, toggle, lastValue };
}

describe("sidebar", () => {
  it("is not there without the option", () => {
    const { aside, toggle } = mount(undefined);
    expect(aside()).toBeNull();
    expect(toggle()).toBeNull();
  });

  it("shows the month of the period beside the calendar, and moves the calendar to a day picked", () => {
    const header = document.createElement("button");
    header.textContent = "New event";
    const { aside, pressed, day, toggle, lastValue } = mount({
      renderHeader: () => header,
      renderContent: () => "Calendars",
    });
    expect(container.querySelector(".ww-calendar--sidebar")).not.toBeNull();
    expect(aside()?.getAttribute("aria-label")).toBe("Sidebar");
    expect(toggle()).toBeNull();
    expect(aside()?.contains(header)).toBe(true);
    expect(aside()?.textContent).toContain("Calendars");
    expect(pressed()).toEqual(["13", "14", "15", "16", "17", "18", "19"]);

    day("28").click();
    // the week of the day: the calendar reports its first day
    expect(lastValue()).toBe(new Date(2024, 4, 27).toDateString());
    expect(pressed()).toEqual(["27", "28", "29", "30", "31", "1", "2"]);

    calendar?.next();
    expect(pressed()).toEqual(["3", "4", "5", "6", "7", "8", "9"]);
    // the user's content is made once and stays
    expect(aside()?.contains(header)).toBe(true);
  });

  it("stays at the days in the month view, marking the month", () => {
    const { pressed } = mount({}, { view: "month" });
    expect(pressed()).toEqual(Array.from({ length: 31 }, (_, idx) => String(idx + 1)));
  });

  it("slides in from the toolbar's button and closes on Escape, the shade and a day picked", () => {
    const onOpenChange = vi.fn();
    const { aside, day, toggle, lastValue } = mount({ mode: "offcanvas", onOpenChange });
    const shade = () => container.querySelector<HTMLElement>(".ww-sidebar-backdrop");
    const button = () => {
      const found = toggle();
      if (!found) throw new Error("No toggle");
      return found;
    };
    expect(button().getAttribute("aria-expanded")).toBe("false");
    expect(button().getAttribute("aria-controls")).toBe(aside()?.id);
    expect(aside()?.hasAttribute("inert")).toBe(true);

    button().click();
    expect(button().getAttribute("aria-expanded")).toBe("true");
    expect(aside()?.hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(aside());
    expect(onOpenChange).toHaveBeenLastCalledWith(true);

    aside()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(button().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button());
    expect(onOpenChange).toHaveBeenLastCalledWith(false);

    button().click();
    shade()?.click();
    expect(button().getAttribute("aria-expanded")).toBe("false");

    button().click();
    day("22").click();
    expect(lastValue()).toBe(new Date(2024, 4, 20).toDateString());
    // the toolbar is made again: its button still tells the sidebar is closed
    expect(button().getAttribute("aria-expanded")).toBe("false");

    calendar?.setSidebarOpen(true);
    expect(button().getAttribute("aria-expanded")).toBe("true");
    expect(onOpenChange).toHaveBeenCalledTimes(7);
  });

  it("lets its content close it, and is taken away by update", () => {
    const { aside, toggle } = mount({
      mode: "offcanvas",
      open: true,
      renderContent: ({ close }) => {
        const done = document.createElement("button");
        done.textContent = "Done";
        done.addEventListener("click", close);
        return done;
      },
    });
    expect(toggle()?.getAttribute("aria-expanded")).toBe("true");
    [...(aside()?.querySelectorAll("button") ?? [])].find((button) => button.textContent === "Done")?.click();
    expect(toggle()?.getAttribute("aria-expanded")).toBe("false");

    calendar?.update({ sidebar: undefined });
    expect(aside()).toBeNull();
    expect(toggle()).toBeNull();
  });
});
