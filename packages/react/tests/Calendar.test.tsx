import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DateLocalizationProvider } from "../src/date-localization";

import { firePointer, getDragSource, renderWithLocalization } from "./test-utils";

const FIXED_DATE = new Date(2024, 4, 15); // Wednesday, May 15 2024

function eventsFixture() {
  return [
    { id: "evt-1", title: "Standup", start: new Date(2024, 4, 15, 9, 0), end: new Date(2024, 4, 15, 9, 30) },
    { id: "evt-2", title: "Lunch", start: new Date(2024, 4, 15, 12, 0), end: new Date(2024, 4, 15, 13, 0) },
  ];
}

describe("Calendar", () => {
  it("renders the toolbar with navigation and view controls", () => {
    renderWithLocalization(<Calendar defaultViewValue={FIXED_DATE} renderEvent={() => null} />);

    expect(screen.getByRole("button", { name: "Previous" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Today" })).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Day" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Week" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Month" })).toBeInTheDocument();
  });

  it("renders the week view by default", () => {
    const { container } = renderWithLocalization(<Calendar defaultViewValue={FIXED_DATE} renderEvent={() => null} />);

    const weekdayHeaders = screen.getAllByText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/);
    expect(weekdayHeaders.length).toBe(7);
    expect(container.querySelectorAll("time").length).toBeGreaterThan(0);
  });

  it("renders the day view when view is day", () => {
    const { container } = renderWithLocalization(
      <Calendar view="day" defaultViewValue={FIXED_DATE} renderEvent={() => null} />
    );

    // day view renders a single header cell
    expect(screen.getAllByText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/).length).toBe(1);
    expect(container.querySelectorAll("time").length).toBeGreaterThan(0);
  });

  it("renders the month view when view is month", () => {
    const { container } = renderWithLocalization(
      <Calendar view="month" defaultViewValue={FIXED_DATE} renderEvent={() => null} />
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
        renderEvent={(item) => <span>{item.title}</span>}
      />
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
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );

    expect(screen.getByText("Standup")).toBeInTheDocument();
    expect(screen.getByText("Lunch")).toBeInTheDocument();
  });

  it("switches view when a view tab is clicked", () => {
    const onChangeView = vi.fn();
    renderWithLocalization(
      <Calendar defaultViewValue={FIXED_DATE} onChangeView={onChangeView} renderEvent={() => null} />
    );

    fireEvent.click(screen.getByRole("button", { name: "Month" }));

    expect(onChangeView).toHaveBeenCalledWith("month");
  });

  it("does not report the view value on mount", () => {
    const onChangeViewValue = vi.fn();
    renderWithLocalization(
      <Calendar defaultViewValue={FIXED_DATE} onChangeViewValue={onChangeViewValue} renderEvent={() => null} />
    );

    expect(onChangeViewValue).not.toHaveBeenCalled();
  });

  it("starts from the first day of the default value's week", () => {
    const onChangeViewValue = vi.fn();
    renderWithLocalization(
      <Calendar
        defaultViewValue={FIXED_DATE}
        startWeek={1}
        onChangeViewValue={onChangeViewValue}
        renderEvent={() => null}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    // the week of Wednesday, May 15 starts on Monday, May 13: the next one on May 20
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2024, 4, 20), "week");
  });

  it("keeps the selected day when the view is switched", () => {
    const onChangeViewValue = vi.fn();
    renderWithLocalization(
      <Calendar
        defaultViewValue={FIXED_DATE}
        startWeek={1}
        onChangeViewValue={onChangeViewValue}
        renderEvent={() => null}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2024, 4, 1), "month");

    fireEvent.click(screen.getByRole("button", { name: "Week" }));
    // the week of May 15 again, which starts on Monday, May 13, not the week of May 1
    expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2024, 4, 13), "week");
    expect(onChangeViewValue).toHaveBeenCalledTimes(2);
  });

  it("supports a fully controlled view", () => {
    const onChangeView = vi.fn();
    const { container, rerender } = renderWithLocalization(
      <Calendar view="week" viewValue={FIXED_DATE} onChangeView={onChangeView} renderEvent={() => null} />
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
        <Calendar view="month" viewValue={FIXED_DATE} onChangeView={onChangeView} renderEvent={() => null} />
      </DateLocalizationProvider>
    );

    // the month view has no time rows
    expect(container.querySelectorAll("time").length).toBe(0);
  });

  it("supports a fully controlled view value", () => {
    const onChangeViewValue = vi.fn();
    const { rerender } = renderWithLocalization(
      <Calendar
        view="month"
        viewValue={new Date(2024, 4, 15)}
        onChangeViewValue={onChangeViewValue}
        renderEvent={() => null}
      />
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
          renderEvent={() => null}
        />
      </DateLocalizationProvider>
    );

    const heading = screen.getByRole("button", { name: /^Choose date/ });
    expect(heading.textContent).toContain("June 2024");
  });

  it("moves forward one week when the next button is clicked", () => {
    const onChangeViewValue = vi.fn();
    const { rerender } = renderWithLocalization(
      <Calendar viewValue={FIXED_DATE} onChangeViewValue={onChangeViewValue} renderEvent={() => null} />
    );

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onChangeViewValue).toHaveBeenCalled();

    rerender(
      <DateLocalizationProvider adapter={DateFnsAdapter}>
        <Calendar viewValue={new Date(2024, 4, 22)} onChangeViewValue={onChangeViewValue} renderEvent={() => null} />
      </DateLocalizationProvider>
    );

    const heading = screen.getByRole("button", { name: /^Choose date/ });
    expect(heading.textContent).toContain("20");
    expect(heading.textContent).toContain("26");
  });

  it("returns to the current week when Today is clicked", () => {
    const onChangeViewValue = vi.fn();
    renderWithLocalization(
      <Calendar defaultViewValue={FIXED_DATE} onChangeViewValue={onChangeViewValue} renderEvent={() => null} />
    );

    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(onChangeViewValue).toHaveBeenCalled();
  });

  it("opens the date navigator popover and selects a day", () => {
    const onChangeViewValue = vi.fn();
    renderWithLocalization(
      <Calendar defaultViewValue={FIXED_DATE} onChangeViewValue={onChangeViewValue} renderEvent={() => null} />
    );

    const toggle = screen.getByRole("button", { name: /Choose date/i });
    fireEvent.click(toggle);

    const dialog = screen.getByRole("dialog", { name: "Choose date" });
    expect(dialog).toBeInTheDocument();

    const dayButton = within(dialog).getByText("20", { selector: "button" });
    fireEvent.click(dayButton);

    expect(onChangeViewValue).toHaveBeenCalled();
  });

  it("renders with a custom className on the root", () => {
    const { container } = renderWithLocalization(
      <Calendar defaultViewValue={FIXED_DATE} className="my-calendar" renderEvent={() => null} />
    );

    const root = container.querySelector('[class*="root"]');
    expect(root).not.toBeNull();
    expect(root?.className).toContain("my-calendar");
  });

  it("applies the scrollable modifier class", () => {
    const { container } = renderWithLocalization(
      <Calendar scrollable defaultViewValue={FIXED_DATE} renderEvent={() => null} />
    );

    expect(container.querySelector('[class*="root_scrollable"]')).not.toBeNull();
  });

  it("hides time rows outside the provided time frame", () => {
    const { container } = renderWithLocalization(
      <Calendar
        views={{ week: { hideMinMaxTime: true } }}
        timeFrame={{ hourMin: 9, hourMax: 17 }}
        defaultViewValue={FIXED_DATE}
        renderEvent={() => null}
      />
    );

    // 8 one-hour rows between 09:00 and 17:00
    expect(container.querySelectorAll("time").length).toBe(8);
  });

  it("offers resizing a past event only without a time frame", () => {
    // May 2024 is in the past
    const props = {
      defaultViewValue: FIXED_DATE,
      items: eventsFixture(),
      eventTimeFrameResolver: (item: ReturnType<typeof eventsFixture>[number]) => ({
        start: item.start,
        end: item.end,
      }),
      eventKeyResolver: (item: ReturnType<typeof eventsFixture>[number]) => item.id,
      renderEvent: (item: ReturnType<typeof eventsFixture>[number]) => <span>{item.title}</span>,
    };
    const resizeEdges = () => container.querySelectorAll('[class*="root__resizeBottom"]');
    const { container, rerender } = renderWithLocalization(
      <Calendar {...props} timeFrame={{ hourMin: 0, hourMax: 24 }} />
    );
    expect(resizeEdges()).toHaveLength(0);

    rerender(
      <DateLocalizationProvider adapter={DateFnsAdapter}>
        <Calendar {...props} />
      </DateLocalizationProvider>
    );
    expect(resizeEdges()).toHaveLength(2);
  });

  it("offers resizing today's events only from the current time on", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2024, 4, 15, 12, 0));
    const items = [
      { id: "over", title: "Over", start: new Date(2024, 4, 15, 8), end: new Date(2024, 4, 15, 9) },
      { id: "ahead", title: "Ahead", start: new Date(2024, 4, 15, 13), end: new Date(2024, 4, 15, 14) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        defaultViewValue={FIXED_DATE}
        timeFrame={{ hourMin: 0, hourMax: 24 }}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );
    const resizeEdges = (title: string) =>
      [...container.querySelectorAll("[data-drag-source]")]
        .find((element) => element.textContent?.includes(title))
        ?.querySelectorAll('[class*="root__resizeBottom"]').length;

    expect(resizeEdges("Over")).toBe(0);
    expect(resizeEdges("Ahead")).toBe(1);
    vi.useRealTimers();
  });

  it("marks a disabled day's column as taking no event", () => {
    const { container } = renderWithLocalization(
      <Calendar
        defaultViewValue={FIXED_DATE}
        getIsDayDisabled={(day) => day.getDate() === 16}
        renderEvent={() => null}
      />
    );
    // the columns by their weekday: Thursday 16 is 4
    const drawer = (weekDay: number) => container.querySelector(`[id="${weekDay}"]`)?.className ?? "";
    expect(drawer(4)).toContain("root_isDisabled");
    expect(drawer(3)).not.toContain("root_isDisabled");
  });

  it("creates no event by a drag on a disabled day's column, as the month view does", () => {
    const onEventCreate = vi.fn();
    const { container } = renderWithLocalization(
      <Calendar
        defaultViewValue={FIXED_DATE}
        getIsDayDisabled={(day) => day.getDate() === 16}
        onEventCreate={onEventCreate}
        renderEvent={() => null}
      />
    );
    const dragOn = (weekDay: number) => {
      const drawer = container.querySelector(`[id="${weekDay}"]`);
      if (!drawer) throw new Error(`No column ${weekDay}`);
      act(() => firePointer(drawer, "pointerdown", 10, 100));
      act(() => firePointer(drawer, "pointermove", 10, 130));
      act(() => firePointer(drawer, "pointermove", 10, 160));
      act(() => firePointer(drawer, "pointerup", 10, 160));
    };

    // Thursday 16 is disabled; Wednesday 15 takes the same drag
    dragOn(4);
    expect(onEventCreate).not.toHaveBeenCalled();
    dragOn(3);
    expect(onEventCreate).toHaveBeenCalledTimes(1);
  });

  it("offers resizing an event only where some of it lies in the time frame, across midnight too", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2024, 4, 15, 12, 0));
    // Thursday 16: 18:00 to Friday 09:00, 22:00 to Friday 02:00, and 20:00 to 21:00
    const items = [
      { id: "shift", title: "Shift", start: new Date(2024, 4, 16, 18), end: new Date(2024, 4, 17, 9) },
      { id: "deploy", title: "Deploy", start: new Date(2024, 4, 16, 22), end: new Date(2024, 4, 17, 2) },
      { id: "evening", title: "Evening", start: new Date(2024, 4, 16, 20), end: new Date(2024, 4, 16, 21) },
      // resized to the frame's end and start: 19:00 to Friday 08:00
      { id: "night", title: "Night", start: new Date(2024, 4, 16, 19), end: new Date(2024, 4, 17, 8) },
    ];
    const { container } = renderWithLocalization(
      <Calendar
        defaultViewValue={FIXED_DATE}
        timeFrame={{ hourMin: 8, hourMax: 19 }}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );
    const resizeEdges = (title: string) =>
      [...container.querySelectorAll("[data-drag-source]")]
        .filter((element) => element.textContent?.includes(title))
        .flatMap((element) => [...element.querySelectorAll('[class*="root__resize"]')]).length;

    // the shift's top edge on Thursday, its bottom edge on Friday
    expect(resizeEdges("Shift")).toBe(2);
    expect(resizeEdges("Deploy")).toBe(0);
    expect(resizeEdges("Evening")).toBe(0);
    expect(resizeEdges("Night")).toBe(2);
    // marked for the page's styles, as in @weekwise/dom
    const shiftEdges = [...container.querySelectorAll("[data-drag-source]")]
      .filter((element) => element.textContent?.includes("Shift"))
      .flatMap((element) => [...element.querySelectorAll('[class*="root__resize"]')])
      .map((edge) => edge.getAttribute("data-edge"));
    expect(shiftEdges).toEqual(["top", "bottom"]);
    vi.useRealTimers();
  });

  it("uses the custom event time frame resolver and key resolver", () => {
    const items = [{ id: "custom", title: "Custom", start: new Date(2024, 4, 15, 9), end: new Date(2024, 4, 15, 10) }];
    renderWithLocalization(
      <Calendar
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );

    expect(screen.getByText("Custom")).toBeInTheDocument();
  });

  it("renders items with the default resolvers", () => {
    const items = [{ id: "default-resolved", title: "Default", start: new Date(), end: new Date() }];
    renderWithLocalization(<Calendar items={items} renderEvent={(item) => <span>{item.title}</span>} />);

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
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );

    const chip = getDragSource(container, "Standup");
    const drawer = chip.parentElement;
    if (!drawer) throw new Error("The event has no day column");

    await act(async () => {
      firePointer(chip, "pointerdown", 0, 0);
      firePointer(drawer, "pointermove", 10, 10);
      firePointer(drawer, "pointerup", 10, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onEventChange).toHaveBeenCalledTimes(1);
    const [item, start] = onEventChange.mock.calls[0];
    expect(item.id).toBe("evt-1");
    expect(start.getDate()).toBe(15);
    expect(start.getMonth()).toBe(4);
  });

  it("navigates between months in month view", () => {
    const onChangeViewValue = vi.fn();
    renderWithLocalization(
      <Calendar
        view="month"
        viewValue={new Date(2024, 4, 15)}
        onChangeViewValue={onChangeViewValue}
        renderEvent={() => null}
      />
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
      <Calendar
        view="month"
        viewValue={new Date(2024, 4, 15)}
        onChangeViewValue={onChangeViewValue}
        renderEvent={() => null}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    const calls = onChangeViewValue.mock.calls;
    const lastCall = calls[calls.length - 1];
    expect(lastCall[0].getFullYear()).toBe(2024);
    expect(lastCall[0].getMonth()).toBe(3);
  });
});
