import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import type { CalendarView, EventPart, Recurrence } from "../src/Calendar.types";

import { renderWithLocalization } from "./test-utils";

type Item = { id: string; title: string; start: Date; end: Date; rule?: Recurrence | string };

// Mon 13 – Sun 19 May 2024
const WED = new Date(2024, 4, 15);
const day = (date: number, hours = 0) => new Date(2024, 4, date, hours);

const standup: Item = {
  id: "standup",
  title: "Standup",
  start: day(6, 9),
  end: day(6, 10),
  rule: "FREQ=WEEKLY;BYDAY=MO,WE,FR",
};

function renderCalendar(items: Item[], view: CalendarView = "week") {
  const renderEvent = vi.fn((item: Item, _view: CalendarView, _part: EventPart) => item.title);
  const result = renderWithLocalization(
    <Calendar
      defaultView={view}
      defaultViewValue={WED}
      items={items}
      eventKeyResolver={(item) => item.id}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      eventRecurrenceResolver={(item) => item.rule}
      renderEvent={renderEvent}
    />
  );
  const occurrences = () =>
    renderEvent.mock.calls.map(([, , part]) => part.occurrence).filter((occurrence) => occurrence !== undefined);
  return { ...result, renderEvent, occurrences };
}

describe("recurring events", () => {
  it("renders each occurrence of the week, with its place in the series and its start", () => {
    const { occurrences } = renderCalendar([standup]);
    const shown = new Map(occurrences().map((occurrence) => [occurrence.index, occurrence.start.getTime()]));
    // Monday 6 May is the first; that week has three, so 13 May is the fourth
    expect([...shown.entries()]).toEqual([
      [3, day(13, 9).getTime()],
      [4, day(15, 9).getTime()],
      [5, day(17, 9).getTime()],
    ]);
    expect(occurrences()[0]).toMatchObject({ seriesKey: "standup", recurrence: { frequency: "weekly" } });
  });

  it("renders the occurrences of the dates shown after navigating", () => {
    const { occurrences, renderEvent } = renderCalendar([standup]);
    renderEvent.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(new Set(occurrences().map((occurrence) => occurrence.index))).toEqual(new Set([6, 7, 8]));
  });

  it("gives an event that does not recur no occurrence", () => {
    const { renderEvent } = renderCalendar([{ id: "once", title: "Once", start: day(15, 9), end: day(15, 10) }]);
    expect(renderEvent.mock.calls.every(([, , part]) => part.occurrence === undefined)).toBe(true);
  });
});
