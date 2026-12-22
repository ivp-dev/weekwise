import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import { DateNavigator, DatePicker } from "../src";
import type { CalendarView } from "../src/Calendar.types";

import { LocalizationWrapper, renderWithLocalization } from "./test-utils";

// Wednesday 15 May 2024; the week (Monday start) is 13…19 May
const VALUE = new Date(2024, 4, 15);

/** The calendar's element, from its `ref`, for the page's column. */
const CalendarElement = createContext<HTMLElement | null>(null);

/** The heading alone, and the date picker in a column of the page's in the calendar's element. */
function SidebarNavigator({ onPick }: { onPick?: () => void }) {
  const calendar = useContext(CalendarElement);
  const [count, setCount] = useState(0);
  return (
    <>
      <DateNavigator picker={false} />
      {calendar &&
        createPortal(
          <aside className="my-sidebar">
            <button type="button" onClick={() => setCount(count + 1)}>
              New event
            </button>
            <DatePicker compact onPick={onPick} />
            <p>Calendars {count}</p>
          </aside>,
          calendar
        )}
    </>
  );
}

function setup(renderDateNavigator?: () => ReactNode, view: CalendarView = "week") {
  const onChangeViewValue = vi.fn();
  function Page() {
    const [calendar, setCalendar] = useState<HTMLDivElement | null>(null);
    return (
      <CalendarElement.Provider value={calendar}>
        <Calendar
          ref={setCalendar}
          defaultView={view}
          defaultViewValue={VALUE}
          onChangeViewValue={onChangeViewValue}
          renderEvent={() => null}
          renderDateNavigator={renderDateNavigator}
        />
      </CalendarElement.Provider>
    );
  }
  const result = renderWithLocalization(<Page />);
  const root = () => result.container.firstElementChild;
  const panel = () => {
    const found = result.container.querySelector<HTMLElement>("aside.my-sidebar");
    if (!found) throw new Error("No column of the page");
    return found;
  };
  const pressed = () =>
    within(panel())
      .getAllByRole("button", { pressed: true })
      .map((button) => button.textContent);
  const lastValue = () => (onChangeViewValue.mock.lastCall?.[0] as Date | undefined)?.toDateString();
  return { root, panel, pressed, lastValue };
}

describe("renderDateNavigator", () => {
  it("is the heading with the date picker in a popover by default", () => {
    setup();
    expect(screen.getByRole("button", { name: /^Choose date/ }).textContent).toMatch(/^13\s–\s19 May 2024$/);
  });

  it("puts the page's content in place of it: the heading alone, and the date picker in a column", () => {
    const onPick = vi.fn();
    const { root, panel, pressed, lastValue } = setup(() => <SidebarNavigator onPick={onPick} />);
    // the heading, without the popover's button
    expect(screen.queryByRole("button", { name: /^Choose date/ })).toBeNull();
    expect(screen.getByText("13 – 19 May 2024")).toBeTruthy();
    // the column in the calendar's element, which carries its theme
    expect(panel().parentElement).toBe(root());
    expect(pressed()).toEqual(["13", "14", "15", "16", "17", "18", "19"]);
    fireEvent.click(within(panel()).getByRole("button", { name: "New event" }));

    fireEvent.click(within(panel()).getByText("28", { selector: "button" }));
    // the week of the day: the calendar reports its first day
    expect(lastValue()).toBe(new Date(2024, 4, 27).toDateString());
    expect(onPick).toHaveBeenCalledTimes(1);
    // the date picker and the heading follow the calendar
    expect(pressed()).toEqual(["27", "28", "29", "30", "31", "1", "2"]);
    expect(screen.getByText("27 May – 2 Jun 2024")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(pressed()).toEqual(["3", "4", "5", "6", "7", "8", "9"]);
    // the page's state stays across the calendar's renders
    expect(within(panel()).getByText("Calendars 1")).toBeTruthy();
  });

  it("picks at the calendar's view: a day, a month, a year", () => {
    const render = () => <SidebarNavigator />;
    expect(setup(render, "day").pressed()).toEqual(["15"]);
    cleanup();

    const month = setup(render, "month");
    expect(month.pressed()).toEqual(["May"]);
    fireEvent.click(within(month.panel()).getByText("Aug", { selector: "button" }));
    expect(month.lastValue()).toBe(new Date(2024, 7, 1).toDateString());
    expect(month.pressed()).toEqual(["Aug"]);
    cleanup();

    const year = setup(render, "year");
    expect(year.pressed()).toEqual(["2024"]);
    fireEvent.click(within(year.panel()).getByText("2026", { selector: "button" }));
    expect(year.lastValue()).toBe(new Date(2026, 0, 1).toDateString());
  });

  it("follows a change of view", () => {
    const { pressed } = setup(() => <SidebarNavigator />);
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    expect(pressed()).toEqual(["May"]);
  });

  it("stays on the month it was paged to when the page gives the same date anew", () => {
    const calendar = (items: unknown[]) => (
      <LocalizationWrapper>
        <Calendar
          view="week"
          viewValue={new Date(VALUE)}
          items={items}
          renderEvent={() => null}
          renderDateNavigator={() => <DatePicker />}
        />
      </LocalizationWrapper>
    );
    const { rerender } = render(calendar([]));
    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByText("June 2024")).toBeTruthy();
    rerender(calendar([]));
    expect(screen.getByText("June 2024")).toBeTruthy();
  });

  it("leaves Escape to the page, but to zoom back in", () => {
    const onEscape = vi.fn();
    setup(
      () => (
        <div onKeyDown={onEscape}>
          <DatePicker />
        </div>
      ),
      "day"
    );
    // fireEvent returns false once the default is prevented
    const escape = () =>
      fireEvent.keyDown(screen.getByRole("button", { name: /^Next (month|year)$/ }), { key: "Escape" });
    fireEvent.click(screen.getByText("May 2024"));
    expect(screen.queryByText("May 2024")).toBeNull();
    // back to the days
    expect(escape()).toBe(false);
    expect(screen.getByText("May 2024")).toBeTruthy();
    expect(onEscape).not.toHaveBeenCalled();
    // nothing of the picker's to close: e.g. the page's drawer closes
    expect(escape()).toBe(true);
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it("marks the new day past midnight", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2024, 4, 15, 23, 59));
      setup(() => <DatePicker />, "day");
      const marked = () => document.querySelector('button[aria-current="date"]')?.textContent;
      expect(marked()).toBe("15");
      act(() => void vi.advanceTimersByTime(2 * 60_000));
      expect(marked()).toBe("16");
    } finally {
      vi.useRealTimers();
    }
  });
});
