import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import type { CalendarProps, CalendarView, EventPart } from "../src/Calendar.types";

import { renderWithLocalization } from "./test-utils";

type Item = { id: string; title: string; start: Date; end: Date; allDay?: boolean };

// Mon 13 – Sun 19 May 2024
const WED = new Date(2024, 4, 15);
const day = (date: number, hours = 0) => new Date(2024, 4, date, hours);

const offsite: Item = { id: "offsite", title: "Offsite", start: day(15), end: day(18), allDay: true };
const meeting: Item = { id: "meeting", title: "Meeting", start: day(15, 9), end: day(15, 10) };

function renderCalendar(
  items: Item[],
  options: { view?: CalendarView; allDay?: boolean; onEventCreate?: CalendarProps<Item>["onEventCreate"] } = {}
) {
  const renderEvent = vi.fn((item: Item, _view: CalendarView, _part: EventPart) => item.title);
  const result = renderWithLocalization(
    <Calendar
      view={options.view ?? "week"}
      defaultViewValue={WED}
      items={items}
      eventKeyResolver={(item) => item.id}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      eventAllDayResolver={options.allDay === false ? undefined : (item) => item.allDay ?? false}
      renderEvent={renderEvent}
      onEventCreate={options.onEventCreate}
    />
  );
  const row = () => result.container.querySelector<HTMLElement>("[data-all-day-row]");
  return { ...result, renderEvent, row };
}

const partsOf = (renderEvent: ReturnType<typeof renderCalendar>["renderEvent"], title: string) =>
  renderEvent.mock.calls.filter(([item]) => item.title === title).map(([, , part]) => part);

describe("all-day events", () => {
  it("shows no row without eventAllDayResolver", () => {
    const { row, renderEvent } = renderCalendar([offsite, meeting], { allDay: false });
    expect(row()).toBeNull();
    // a midnight-to-midnight event without the resolver is an event on the timeline
    expect(partsOf(renderEvent, "Offsite").every((part) => !part.allDay)).toBe(true);
  });

  it("draws all-day events in the row above the timeline, as bars across their days", () => {
    const { row, renderEvent } = renderCalendar([offsite, meeting]);
    const allDay = row();
    if (!allDay) throw new Error("no all-day row");

    expect(within(allDay).getByText("All day")).toBeTruthy();
    const bar = allDay.querySelector<HTMLElement>('[data-key="offsite"]');
    expect(bar?.textContent).toBe("Offsite");
    // Wednesday to Friday: the third column of days and two more
    expect(bar?.style.gridColumn).toBe("4 / span 3");
    expect(within(allDay).queryByText("Meeting")).toBeNull();

    expect(partsOf(renderEvent, "Offsite")).toContainEqual({ isStart: true, isEnd: true, allDay: true });
    expect(partsOf(renderEvent, "Meeting").every((part) => !part.allDay)).toBe(true);
  });

  it("marks a bar that continues from or into another week", () => {
    const trip: Item = { id: "trip", title: "Trip", start: day(10), end: day(22), allDay: true };
    const { row } = renderCalendar([trip]);
    const bar = row()?.querySelector<HTMLElement>('[data-key="trip"]');
    expect(bar?.hasAttribute("data-continues-before")).toBe(true);
    expect(bar?.hasAttribute("data-continues-after")).toBe(true);
    expect(bar?.style.gridColumn).toBe("2 / span 7");
  });

  it("collapses past two lanes, with the hidden count under each day, and expands by its label", () => {
    const items: Item[] = ["a", "b", "c"].map((id) => ({ id, title: id, start: day(14), end: day(16), allDay: true }));
    const { row } = renderCalendar(items);
    const allDay = row();
    if (!allDay) throw new Error("no all-day row");

    const toggle = within(allDay).getByRole("button", { name: "All day" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(allDay.querySelector('[data-key="c"]')).toBeNull();
    expect(within(allDay).getAllByRole("button", { name: "+1 more" })).toHaveLength(2);

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(allDay.querySelector('[data-key="c"]')).not.toBeNull();
    expect(within(allDay).queryByRole("button", { name: "+1 more" })).toBeNull();
  });

  it("shows the row in the day view, for the events of that day", () => {
    const { row } = renderCalendar([offsite, { ...offsite, id: "later", start: day(20), end: day(21) }], {
      view: "day",
    });
    const allDay = row();
    expect(allDay?.querySelector('[data-key="offsite"]')).not.toBeNull();
    expect(allDay?.querySelector('[data-key="later"]')).toBeNull();
  });

  it("draws all-day events as solid bars in the month view and tells the renderer", () => {
    const { container, renderEvent } = renderCalendar([meeting, offsite], { view: "month" });
    expect(container.querySelector('[data-key="offsite"]')?.hasAttribute("data-all-day")).toBe(true);
    expect(container.querySelector('[data-key="meeting"]')?.hasAttribute("data-all-day")).toBe(false);
    expect(partsOf(renderEvent, "Offsite").every((part) => part.allDay)).toBe(true);
    expect(screen.queryByText("All day")).toBeNull();
  });

  it("creates an all-day event by a double click on a day of the row", () => {
    const onEventCreate = vi.fn();
    const { row } = renderCalendar([offsite], { onEventCreate });
    const allDay = row();
    if (!allDay) throw new Error("no all-day row");

    // Tuesday: the second column of days, after the label
    const tuesday = [...allDay.querySelectorAll<HTMLElement>("div:not([data-key])")].find(
      (cell) => cell.style.gridColumn === "3"
    );
    if (!tuesday) throw new Error("no cell for Tuesday");
    fireEvent.doubleClick(tuesday);

    expect(onEventCreate).toHaveBeenCalledTimes(1);
    expect(onEventCreate).toHaveBeenCalledWith(day(14), day(15), { allDay: true });
  });
});
