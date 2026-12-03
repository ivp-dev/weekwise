import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DateLocalizationProvider } from "../src/date-localization";

import { renderWithLocalization } from "./test-utils";

const FIXED_DATE = new Date(2024, 4, 15); // Wednesday, May 15 2024

function eventsFixture() {
  return [
    { id: "evt-1", title: "Standup", start: new Date(2024, 4, 15, 9, 0), end: new Date(2024, 4, 15, 9, 30) },
    { id: "evt-2", title: "Lunch", start: new Date(2024, 4, 15, 12, 0), end: new Date(2024, 4, 15, 13, 0) },
  ];
}

describe("Calendar", () => {
  it("renders the toolbar with navigation and view controls", () => {
    renderWithLocalization(<Calendar defaultViewValue={FIXED_DATE}>{() => null}</Calendar>);

    expect(screen.getByRole("button", { name: "Previous" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Today" })).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Day" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Week" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Month" })).toBeInTheDocument();
  });

  it("renders the week view by default", () => {
    const { container } = renderWithLocalization(
      <Calendar defaultViewValue={FIXED_DATE}>{() => null}</Calendar>
    );

    const weekdayHeaders = screen.getAllByText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/);
    expect(weekdayHeaders.length).toBe(7);
    expect(container.querySelectorAll("time").length).toBeGreaterThan(0);
  });

  it("renders the day view when view is day", () => {
    const { container } = renderWithLocalization(
      <Calendar view="day" defaultViewValue={FIXED_DATE}>
        {() => null}
      </Calendar>
    );

    // day view renders a single header cell
    expect(screen.getAllByText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/).length).toBe(1);
    expect(container.querySelectorAll("time").length).toBeGreaterThan(0);
  });

  it("renders the month view when view is month", () => {
    const { container } = renderWithLocalization(
      <Calendar view="month" defaultViewValue={FIXED_DATE}>
        {() => null}
      </Calendar>
    );

    // month view renders a 7-column weekday header
    expect(screen.getAllByText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/).length).toBe(7);
    expect(container.querySelector('[class*="root"]')).not.toBeNull();
  });

  it("renders events in the month view grid", () => {
    const items = eventsFixture();
    renderWithLocalization(
      <Calendar
        view="month"
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
      >
        {(item) => <span>{item.title}</span>}
      </Calendar>
    );

    expect(screen.getByText("Standup")).toBeInTheDocument();
    expect(screen.getByText("Lunch")).toBeInTheDocument();
  });

  it("renders events through the children renderer", () => {
    const items = eventsFixture();
    renderWithLocalization(
      <Calendar
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
      >
        {(item) => <span>{item.title}</span>}
      </Calendar>
    );

    expect(screen.getByText("Standup")).toBeInTheDocument();
    expect(screen.getByText("Lunch")).toBeInTheDocument();
  });

  it("switches view when a view tab is clicked", () => {
    const onChangeView = vi.fn();
    renderWithLocalization(
      <Calendar defaultViewValue={FIXED_DATE} onChangeView={onChangeView}>
        {() => null}
      </Calendar>
    );

    fireEvent.click(screen.getByRole("button", { name: "Month" }));

    expect(onChangeView).toHaveBeenCalledWith("month");
  });

  it("supports a fully controlled view", () => {
    const onChangeView = vi.fn();
    const { container, rerender } = renderWithLocalization(
      <Calendar view="week" viewValue={FIXED_DATE} onChangeView={onChangeView}>
        {() => null}
      </Calendar>
    );

    // the controlled value is respected
    expect(container.querySelectorAll("time").length).toBeGreaterThan(0);

    // clicking a tab only notifies the parent
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    expect(onChangeView).toHaveBeenCalledWith("month");

    // the view does not change until the parent updates the prop
    expect(container.querySelectorAll("time").length).toBeGreaterThan(0);

    rerender(
      <DateLocalizationProvider adapter={DateFnsAdapter}>
        <Calendar view="month" viewValue={FIXED_DATE} onChangeView={onChangeView}>
          {() => null}
        </Calendar>
      </DateLocalizationProvider>
    );

    // the month view has no time rows
    expect(container.querySelectorAll("time").length).toBe(0);
  });

  it("supports a fully controlled view value", () => {
    const onChangeViewValue = vi.fn();
    const { rerender } = renderWithLocalization(
      <Calendar view="month" viewValue={new Date(2024, 4, 15)} onChangeViewValue={onChangeViewValue}>
        {() => null}
      </Calendar>
    );

    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    // navigation notifies the parent with the target value
    const calls = onChangeViewValue.mock.calls;
    const lastCall = calls[calls.length - 1];
    expect(lastCall[0].getMonth()).toBe(5); // June
    expect(lastCall[1]).toBe("month");

    // the displayed month follows the controlled value
    rerender(
      <DateLocalizationProvider adapter={DateFnsAdapter}>
        <Calendar
          view="month"
          viewValue={new Date(2024, 5, 15)}
          onChangeViewValue={onChangeViewValue}
        >
          {() => null}
        </Calendar>
      </DateLocalizationProvider>
    );

    const heading = screen.getByRole("button", { name: "Choose date" });
    expect(heading.textContent).toContain("June 2024");
  });

  it("moves forward one week when the next button is clicked", () => {
    const onChangeViewValue = vi.fn();
    const { rerender } = renderWithLocalization(
      <Calendar viewValue={FIXED_DATE} onChangeViewValue={onChangeViewValue}>
        {() => null}
      </Calendar>
    );

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onChangeViewValue).toHaveBeenCalled();

    rerender(
      <DateLocalizationProvider adapter={DateFnsAdapter}>
        <Calendar viewValue={new Date(2024, 4, 22)} onChangeViewValue={onChangeViewValue}>
          {() => null}
        </Calendar>
      </DateLocalizationProvider>
    );

    const heading = screen.getByRole("button", { name: "Choose date" });
    expect(heading.textContent).toContain("20");
    expect(heading.textContent).toContain("26");
  });

  it("returns to the current week when Today is clicked", () => {
    const onChangeViewValue = vi.fn();
    renderWithLocalization(
      <Calendar defaultViewValue={FIXED_DATE} onChangeViewValue={onChangeViewValue}>
        {() => null}
      </Calendar>
    );

    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(onChangeViewValue).toHaveBeenCalled();
  });

  it("opens the date navigator popover and selects a day", () => {
    const onChangeViewValue = vi.fn();
    renderWithLocalization(
      <Calendar defaultViewValue={FIXED_DATE} onChangeViewValue={onChangeViewValue}>
        {() => null}
      </Calendar>
    );

    const toggle = screen.getByRole("button", { name: /Choose date/i });
    fireEvent.click(toggle);

    const dialog = screen.getByRole("dialog", { name: "Choose date" });
    expect(dialog).toBeInTheDocument();

    const dayButton = within(dialog).getByRole("button", { name: "20" });
    fireEvent.click(dayButton);

    expect(onChangeViewValue).toHaveBeenCalled();
  });

  it("renders with a custom className on the root", () => {
    const { container } = renderWithLocalization(
      <Calendar defaultViewValue={FIXED_DATE} className="my-calendar">
        {() => null}
      </Calendar>
    );

    const root = container.querySelector('[class*="root"]');
    expect(root).not.toBeNull();
    expect(root?.className).toContain("my-calendar");
  });

  it("applies the scrollable modifier class", () => {
    const { container } = renderWithLocalization(
      <Calendar scrollable defaultViewValue={FIXED_DATE}>
        {() => null}
      </Calendar>
    );

    expect(container.querySelector('[class*="root_scrollable"]')).not.toBeNull();
  });

  it("hides time rows outside the provided time frame", () => {
    const { container } = renderWithLocalization(
      <Calendar hideMinMaxTime timeFrame={{ hourMin: 9, hourMax: 17 }} defaultViewValue={FIXED_DATE}>
        {() => null}
      </Calendar>
    );

    // 8 one-hour rows between 09:00 and 17:00
    expect(container.querySelectorAll("time").length).toBe(8);
  });

  it("uses the custom event time frame resolver and key resolver", () => {
    const items = [{ id: "custom", title: "Custom", start: new Date(2024, 4, 15, 9), end: new Date(2024, 4, 15, 10) }];
    renderWithLocalization(
      <Calendar
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
      >
        {(item) => <span>{item.title}</span>}
      </Calendar>
    );

    expect(screen.getByText("Custom")).toBeInTheDocument();
  });

  it("renders items with the default resolvers", () => {
    const items = [{ id: "default-resolved", title: "Default", start: new Date(), end: new Date() }];
    renderWithLocalization(<Calendar items={items}>{(item) => <span>{item.title}</span>}</Calendar>);

    expect(screen.getByText("Default")).toBeInTheDocument();
  });

  it("moves an event when dropped on a week day column", async () => {
    const onEventChange = vi.fn();
    const items = eventsFixture();
    const { container } = renderWithLocalization(
      <Calendar
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        onEventChange={onEventChange}
      >
        {(item) => <span>{item.title}</span>}
      </Calendar>
    );

    const chip = [...container.querySelectorAll('[draggable="true"]')].find((el) =>
      el.textContent?.includes("Standup")
    );
    expect(chip).toBeDefined();
    const drawer = chip!.parentElement!;

    const dataTransfer = {
      types: ["event"],
      items: [{ kind: "string", type: "event" }],
      getData: (_type: string) =>
        JSON.stringify({
          key: "evt-1",
          date: items[0].start,
          start: 540,
          duration: 30,
          value: items[0],
        }),
    };

    const event = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
    await act(async () => {
      drawer.dispatchEvent(event);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onEventChange).toHaveBeenCalledTimes(1);
    const [item, start, end] = onEventChange.mock.calls[0];
    expect(item.id).toBe("evt-1");
    expect(start.getDate()).toBe(15);
    expect(start.getMonth()).toBe(4);
    expect(end.getTime() - start.getTime()).toBe(0);
  });

  it("navigates between months in month view", () => {
    const onChangeViewValue = vi.fn();
    renderWithLocalization(
      <Calendar view="month" viewValue={new Date(2024, 4, 15)} onChangeViewValue={onChangeViewValue}>
        {() => null}
      </Calendar>
    );

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const calls = onChangeViewValue.mock.calls;
    const lastCall = calls[calls.length - 1];
    expect(lastCall[0].getFullYear()).toBe(2024);
    expect(lastCall[0].getMonth()).toBe(5);
  });

  it("navigates to the previous month in month view", () => {
    const onChangeViewValue = vi.fn();
    renderWithLocalization(
      <Calendar view="month" viewValue={new Date(2024, 4, 15)} onChangeViewValue={onChangeViewValue}>
        {() => null}
      </Calendar>
    );

    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    const calls = onChangeViewValue.mock.calls;
    const lastCall = calls[calls.length - 1];
    expect(lastCall[0].getFullYear()).toBe(2024);
    expect(lastCall[0].getMonth()).toBe(3);
  });
});