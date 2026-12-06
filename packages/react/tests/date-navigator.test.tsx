import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";

import { renderWithLocalization } from "./test-utils";

describe("DateNavigator", () => {
  it("selects the start of the week when a day is picked in week view", () => {
    const onChangeViewValue = vi.fn();
    renderWithLocalization(
      <Calendar viewValue={new Date(2024, 4, 15)} onChangeViewValue={onChangeViewValue} renderEvent={() => null} />
    );

    fireEvent.click(screen.getByRole("button", { name: "Choose date" }));

    const dialog = screen.getByRole("dialog", { name: "Choose date" });
    // May 2024, Monday 27th is a later week
    const dayButton = within(dialog).getByRole("button", { name: "27" });
    fireEvent.click(dayButton);

    expect(onChangeViewValue).toHaveBeenCalled();
    const lastCall = onChangeViewValue.mock.calls[onChangeViewValue.mock.calls.length - 1];
    const newValue = lastCall[0];
    expect(newValue.toDateString()).toBe(new Date(2024, 4, 27).toDateString());
  });

  it("selects the exact day when picked in day view", () => {
    const onChangeViewValue = vi.fn();
    renderWithLocalization(
      <Calendar
        view="day"
        viewValue={new Date(2024, 4, 15)}
        onChangeViewValue={onChangeViewValue}
        renderEvent={() => null}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Choose date" }));
    const dialog = screen.getByRole("dialog", { name: "Choose date" });
    fireEvent.click(within(dialog).getByRole("button", { name: "28" }));

    expect(onChangeViewValue).toHaveBeenCalled();
    const lastCall = onChangeViewValue.mock.calls[onChangeViewValue.mock.calls.length - 1];
    const newValue = lastCall[0];
    expect(newValue.toDateString()).toBe(new Date(2024, 4, 28).toDateString());
  });

  it("navigates months inside the popover", () => {
    renderWithLocalization(<Calendar viewValue={new Date(2024, 4, 15)} renderEvent={() => null} />);

    fireEvent.click(screen.getByRole("button", { name: "Choose date" }));
    const dialog = screen.getByRole("dialog", { name: "Choose date" });

    expect(within(dialog).getByText("May 2024")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Next month" }));
    expect(within(dialog).getByText("June 2024")).toBeInTheDocument();
  });

  it("opens again on the month shown, not the one browsed to", () => {
    renderWithLocalization(<Calendar viewValue={new Date(2024, 4, 15)} renderEvent={() => null} />);
    const toggle = screen.getByRole("button", { name: "Choose date" });

    fireEvent.click(toggle);
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Choose date" })).getByRole("button", { name: "Next month" })
    );
    fireEvent.click(toggle);
    fireEvent.click(toggle);

    expect(within(screen.getByRole("dialog", { name: "Choose date" })).getByText("May 2024")).toBeInTheDocument();
  });
});
