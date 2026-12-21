import { act, fireEvent, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import { sidebar } from "../src/sidebar";
import type { SidebarOptions } from "../src/sidebar";
import type { CalendarView } from "../src/Calendar.types";

import { renderWithLocalization } from "./test-utils";

// Wednesday 15 May 2024; the week (Monday start) is 13…19 May
const VALUE = new Date(2024, 4, 15);

function setup(options: SidebarOptions = {}, view: CalendarView = "week") {
  const onChangeViewValue = vi.fn();
  const result = renderWithLocalization(
    <Calendar
      defaultView={view}
      defaultViewValue={VALUE}
      onChangeViewValue={onChangeViewValue}
      renderEvent={() => null}
      sidebar={sidebar(options)}
    />
  );
  // hidden while it is closed: found by its element, not its role
  const aside = () => result.container.querySelector("aside") as HTMLElement;
  const pressed = () =>
    within(aside())
      .getAllByRole("button", { pressed: true })
      .map((button) => button.textContent);
  const lastValue = () => (onChangeViewValue.mock.lastCall?.[0] as Date | undefined)?.toDateString();
  return { aside, pressed, lastValue };
}

describe("Sidebar", () => {
  it("is not there without the prop", () => {
    const { container } = renderWithLocalization(<Calendar defaultViewValue={VALUE} renderEvent={() => null} />);
    expect(container.querySelector("aside")).toBeNull();
    expect(screen.queryByRole("button", { name: "Sidebar" })).toBeNull();
  });

  it("shows the month of the period beside the calendar, and moves the calendar to a day picked", () => {
    const { aside, pressed, lastValue } = setup({
      renderHeader: () => <button type="button">New event</button>,
      renderContent: () => <p>Calendars</p>,
    });
    expect(aside().getAttribute("aria-label")).toBe("Sidebar");
    // static: no button to open it
    expect(screen.queryByRole("button", { name: "Sidebar" })).toBeNull();
    expect(within(aside()).getByText("New event")).toBeTruthy();
    expect(within(aside()).getByText("Calendars")).toBeTruthy();
    expect(pressed()).toEqual(["13", "14", "15", "16", "17", "18", "19"]);

    fireEvent.click(within(aside()).getByText("28", { selector: "button" }));
    // the week of the day: the calendar reports its first day
    expect(lastValue()).toBe(new Date(2024, 4, 27).toDateString());
    // the month follows the calendar
    expect(pressed()).toEqual(["27", "28", "29", "30", "31", "1", "2"]);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(pressed()).toEqual(["3", "4", "5", "6", "7", "8", "9"]);
    expect(within(aside()).getByText("June 2024")).toBeTruthy();
  });

  it("stays at the days in the month view, marking the month", () => {
    const { pressed } = setup({}, "month");
    expect(pressed()).toEqual(Array.from({ length: 31 }, (_, idx) => String(idx + 1)));
  });

  it("leaves the month out with datePicker false", () => {
    const { aside } = setup({ datePicker: false, renderContent: () => "Only mine" });
    expect(within(aside()).queryAllByRole("button")).toEqual([]);
    expect(aside().textContent).toBe("Only mine");
  });

  it("slides in from the toolbar's button and closes on Escape, the shade and a day picked", () => {
    const onOpenChange = vi.fn();
    const { aside, lastValue } = setup({ mode: "offcanvas", onOpenChange });
    const toggle = screen.getByRole("button", { name: "Sidebar" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe(aside().id);
    expect(aside().hasAttribute("inert")).toBe(true);

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(aside().hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(aside());
    expect(onOpenChange).toHaveBeenLastCalledWith(true);

    fireEvent.keyDown(aside(), { key: "Escape" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);

    fireEvent.click(toggle);
    fireEvent.click(aside().nextElementSibling as HTMLElement);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(toggle);
    fireEvent.click(within(aside()).getByText("22", { selector: "button" }));
    expect(lastValue()).toBe(new Date(2024, 4, 20).toDateString());
    expect(toggle.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(toggle);
    fireEvent.click(within(aside()).getByRole("button", { name: "Close sidebar" }));
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(onOpenChange).toHaveBeenCalledTimes(8);
  });

  it("lets its content close it, and the page open it (controlled)", () => {
    function Page() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          <Calendar
            defaultViewValue={VALUE}
            renderEvent={() => null}
            sidebar={sidebar({
              mode: "offcanvas",
              open,
              onOpenChange: setOpen,
              renderContent: ({ close }) => (
                <button type="button" onClick={close}>
                  Done
                </button>
              ),
            })}
          />
        </>
      );
    }
    renderWithLocalization(<Page />);
    const toggle = screen.getByRole("button", { name: "Sidebar" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(toggle.getAttribute("aria-expanded")).toBe("false");

    act(() => screen.getByRole("button", { name: "Open" }).click());
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });
});
