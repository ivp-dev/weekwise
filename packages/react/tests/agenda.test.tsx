import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import CalendarBase from "../src/CalendarBase";
import { agendaView } from "../src/views";

import { renderWithLocalization } from "./test-utils";

type Item = { id: string; start: Date; end: Date; allDay?: boolean };

// 15 May 2024 is a Wednesday
const at = (day: number, hour = 0) => new Date(2024, 4, day, hour);
const ITEMS: Item[] = [
  { id: "past", start: at(3, 10), end: at(3, 11) },
  { id: "now", start: at(15, 12), end: at(15, 13) },
  { id: "next", start: at(15, 15), end: at(15, 16) },
  { id: "trip", start: at(16), end: at(18), allDay: true },
  { id: "review", start: at(17, 10), end: at(17, 11) },
];

function CalendarOf(props: Partial<Parameters<typeof Calendar<Item>>[0]>) {
  return (
    <Calendar<Item>
      defaultView="agenda"
      startWeek={1}
      items={ITEMS}
      eventKeyResolver={(item) => item.id}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      eventAllDayResolver={(item) => item.allDay ?? false}
      {...props}
    />
  );
}

/** The days listed, as text. */
const days = () => [...document.querySelectorAll("section")].map((section) => section.textContent);
const eventAt = (index: number) => {
  const event = document.querySelectorAll<HTMLElement>("[data-key]")[index];
  if (!event) throw new Error(`No event ${index}`);
  return event;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2024, 4, 15, 12, 40));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the agenda view", () => {
  it("lists the events of the month by day, with the line of the current time", () => {
    renderWithLocalization(<CalendarOf />);
    expect(screen.getByRole("button", { name: /^Choose date/ })).toHaveTextContent("May 2024");
    expect(days()).toEqual([
      "3 Fri10:00 – 11:00past",
      "15 Today12:4012:00 – 13:00now15:00 – 16:00next",
      "16 ThuAll daytripday 1 of 2",
      "17 FriAll daytripday 2 of 210:00 – 11:00review",
    ]);
    act(() => {
      vi.advanceTimersByTime(140 * 60_000);
    });
    expect(days()[1]).toBe("15 Today12:00 – 13:00now15:0015:00 – 16:00next");
  });

  it("lists a week at a time, and the empty days, by its options", () => {
    const onChangeViewValue = vi.fn();
    renderWithLocalization(
      <CalendarOf
        views={{ agenda: { period: "week", emptyDays: true } }}
        hiddenDays={[0]}
        onChangeViewValue={onChangeViewValue}
      />
    );
    expect(days().map((text) => Number.parseInt(text ?? "", 10))).toEqual([13, 14, 15, 16, 17, 18]);
    expect(screen.getAllByText("No events")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onChangeViewValue).toHaveBeenLastCalledWith(at(20), "agenda");
  });

  it("says that a period has no events", () => {
    renderWithLocalization(<CalendarOf />);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(days()).toEqual([]);
    expect(screen.getByText("No events")).toBeInTheDocument();
  });

  it("opens a day in the day view, where there is one", () => {
    const onChangeView = vi.fn();
    const { unmount } = renderWithLocalization(<CalendarOf onChangeView={onChangeView} />);
    fireEvent.click(screen.getByRole("button", { name: /3 May 2024/ }));
    expect(onChangeView).toHaveBeenCalledWith("day");
    unmount();

    renderWithLocalization(<CalendarBase views={{ agenda: agendaView() }} />);
    expect(screen.queryByRole("button", { name: /15 May 2024/ })).not.toBeInTheDocument();
  });

  it("tells `renderEvent` the view and the part", () => {
    const renderEvent = vi.fn((item: Item) => item.id);
    renderWithLocalization(<CalendarOf renderEvent={renderEvent} />);
    expect(renderEvent).toHaveBeenCalledWith(ITEMS[3], "agenda", { isStart: true, isEnd: false, allDay: true });
    expect(renderEvent).toHaveBeenCalledWith(ITEMS[3], "agenda", { isStart: false, isEnd: true, allDay: true });
  });

  it("goes through the events by the arrows, opens and deletes them", () => {
    const onEventEdit = vi.fn();
    const onEventDelete = vi.fn();
    renderWithLocalization(<CalendarOf onEventEdit={onEventEdit} onEventDelete={onEventDelete} />);
    act(() => eventAt(3).focus());
    fireEvent.keyDown(eventAt(3), { key: "ArrowDown" });
    // the second day of the trip
    expect(eventAt(4)).toHaveFocus();
    fireEvent.keyDown(eventAt(4), { key: "ArrowDown" });
    fireEvent.keyDown(eventAt(5), { key: "Enter" });
    expect(onEventEdit).toHaveBeenCalledWith(ITEMS[4]);
    fireEvent.keyDown(eventAt(5), { key: "Delete" });
    expect(onEventDelete).toHaveBeenCalledWith(ITEMS[4]);
    fireEvent.doubleClick(eventAt(0));
    expect(onEventEdit).toHaveBeenLastCalledWith(ITEMS[0]);
  });
});
