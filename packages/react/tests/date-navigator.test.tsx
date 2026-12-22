import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import type { CalendarView } from "../src/Calendar.types";

import { renderWithLocalization } from "./test-utils";

// Wednesday 15 May 2024; the week (Monday start) is 13…19 May
const VALUE = new Date(2024, 4, 15);

function setup(view: CalendarView = "week") {
  const onChangeViewValue = vi.fn();
  renderWithLocalization(
    <Calendar view={view} viewValue={VALUE} onChangeViewValue={onChangeViewValue} renderEvent={() => null} />
  );
  const toggle = screen.getByRole("button", { name: /^Choose date/ });
  const dialog = () => screen.getByRole("dialog", { name: "Choose date" });
  const cell = (text: string) => within(dialog()).getByText(text, { selector: "button" });
  const lastValue = () => (onChangeViewValue.mock.lastCall?.[0] as Date | undefined)?.toDateString();
  return { toggle, dialog, cell, lastValue, onChangeViewValue };
}

describe("DateNavigator", () => {
  it("picks one day in day view", () => {
    const { toggle, cell, lastValue } = setup("day");
    fireEvent.click(toggle);

    const pressed = within(screen.getByRole("dialog")).getAllByRole("button", { pressed: true });
    expect(pressed.map((button) => button.textContent)).toEqual(["15"]);

    fireEvent.click(cell("28"));
    expect(lastValue()).toBe(new Date(2024, 4, 28).toDateString());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("marks the whole week in week view and picks the day clicked", () => {
    const { toggle, dialog, cell, lastValue } = setup("week");
    fireEvent.click(toggle);

    const pressed = within(dialog()).getAllByRole("button", { pressed: true });
    expect(pressed.map((button) => button.textContent)).toEqual(["13", "14", "15", "16", "17", "18", "19"]);

    fireEvent.click(cell("27"));
    expect(lastValue()).toBe(new Date(2024, 4, 27).toDateString());
  });

  it("opens on the months in month view and picks a month", () => {
    const { toggle, dialog, cell, lastValue } = setup("month");
    fireEvent.click(toggle);

    expect(within(dialog()).getByText("2024")).toBeInTheDocument();
    expect(cell("May")).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(cell("Aug"));
    expect(lastValue()).toBe(new Date(2024, 7, 1).toDateString());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens on the years in year view and picks a year", () => {
    const { toggle, dialog, cell, lastValue } = setup("year");
    fireEvent.click(toggle);

    expect(within(dialog()).getByText("2016 – 2027")).toBeInTheDocument();
    // the top level: the title does not zoom out further
    expect(within(dialog()).getByText("2016 – 2027").closest("button")).toHaveAttribute("aria-disabled", "true");

    fireEvent.click(within(dialog()).getByRole("button", { name: "Next years" }));
    expect(within(dialog()).getByText("2028 – 2039")).toBeInTheDocument();

    fireEvent.click(cell("2030"));
    expect(lastValue()).toBe(new Date(2030, 0, 1).toDateString());
  });

  it("closes on a press on the timeline, which keeps the press to itself", () => {
    renderWithLocalization(
      <Calendar
        view="week"
        viewValue={VALUE}
        items={[{ id: "a", title: "Standup", start: new Date(2024, 4, 15, 9), end: new Date(2024, 4, 15, 10) }]}
        eventKeyResolver={(item) => item.id}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /^Choose date/ }));
    expect(screen.getByRole("dialog", { name: "Choose date" })).toBeInTheDocument();

    // an event's gesture stops the press from reaching the document
    fireEvent.pointerDown(screen.getByText("Standup"), { button: 0, pointerId: 1, isPrimary: true });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.pointerUp(document, { button: 0, pointerId: 1 });
  });

  it("zooms out from the title and back in on a pick", () => {
    const { toggle, dialog, cell, onChangeViewValue } = setup("week");
    fireEvent.click(toggle);

    fireEvent.click(within(dialog()).getByRole("button", { name: "May 2024, Choose month" }));
    expect(within(dialog()).getByText("2024")).toBeInTheDocument();

    fireEvent.click(within(dialog()).getByRole("button", { name: "2024, Choose year" }));
    expect(within(dialog()).getByText("2016 – 2027")).toBeInTheDocument();

    // above the view's level a pick zooms in, the calendar stays
    fireEvent.click(cell("2025"));
    expect(within(dialog()).getByText("2025")).toBeInTheDocument();
    fireEvent.click(cell("Feb"));
    expect(within(dialog()).getByText("February 2025")).toBeInTheDocument();
    expect(onChangeViewValue).not.toHaveBeenCalled();
  });

  it("navigates months inside the popover", () => {
    const { toggle, dialog } = setup();
    fireEvent.click(toggle);

    expect(within(dialog()).getByText("May 2024")).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole("button", { name: "Next month" }));
    expect(within(dialog()).getByText("June 2024")).toBeInTheDocument();
  });

  it("opens again on the period shown, not the one browsed to", () => {
    const { toggle, dialog } = setup();

    fireEvent.click(toggle);
    fireEvent.click(within(dialog()).getByRole("button", { name: "May 2024, Choose month" }));
    fireEvent.click(toggle);
    fireEvent.click(toggle);

    expect(within(dialog()).getByText("May 2024")).toBeInTheDocument();
  });

  it("moves the focus by keyboard and zooms back in on Escape", () => {
    const { toggle, dialog, cell } = setup("day");

    act(() => toggle.focus());
    fireEvent.keyDown(toggle, { key: "ArrowDown" });
    expect(cell("15")).toHaveFocus();

    fireEvent.keyDown(cell("15"), { key: "ArrowDown" });
    expect(cell("22")).toHaveFocus();
    fireEvent.keyDown(cell("22"), { key: "PageDown" });
    expect(within(dialog()).getByText("June 2024")).toBeInTheDocument();
    expect(cell("22")).toHaveFocus();

    fireEvent.click(within(dialog()).getByRole("button", { name: "June 2024, Choose month" }));
    fireEvent.keyDown(within(dialog()).getByText("2024"), { key: "Escape" });
    expect(within(dialog()).getByText("June 2024")).toBeInTheDocument();
    expect(cell("22")).toHaveFocus();

    fireEvent.keyDown(cell("22"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(toggle).toHaveFocus();
  });
});
