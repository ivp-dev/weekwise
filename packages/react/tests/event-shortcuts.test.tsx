import { fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import type { CalendarView } from "../src/Calendar.types";

import { getDragSource, renderWithLocalization } from "./test-utils";

const FIXED_DATE = new Date(2024, 4, 15); // Wednesday, May 15 2024

type Item = { id: string; title: string; start: Date; end: Date; allDay?: boolean };

const ITEMS: Item[] = [
  { id: "standup", title: "Standup", start: new Date(2024, 4, 15, 9), end: new Date(2024, 4, 15, 9, 30) },
  { id: "offsite", title: "Offsite", start: new Date(2024, 4, 16), end: new Date(2024, 4, 17), allDay: true },
];

function renderCalendar(view: CalendarView, disabled = false) {
  const onEventEdit = vi.fn();
  const onEventDelete = vi.fn();
  const onEventCreate = vi.fn();
  const { container } = renderWithLocalization(
    <Calendar
      view={view}
      defaultViewValue={FIXED_DATE}
      items={ITEMS}
      disabled={disabled}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end, allDay: item.allDay })}
      eventKeyResolver={(item) => item.id}
      renderEvent={(item) => <span>{item.title}</span>}
      onEventEdit={onEventEdit}
      onEventDelete={onEventDelete}
      onEventCreate={onEventCreate}
    />
  );
  return { container, onEventEdit, onEventDelete, onEventCreate };
}

/** The element of an event's card that takes the focus and its keys. */
const focusable = (source: HTMLElement) =>
  source.matches('[role="button"]') ? source : source.querySelector<HTMLElement>('[role="button"]');

describe.each([
  ["week", "Standup"],
  ["week", "Offsite"],
  ["month", "Standup"],
] as const)("an event's card in the %s view (%s)", (view, title) => {
  it("opens the event on a double click and on Enter, and deletes it on Delete", () => {
    const { container, onEventEdit, onEventDelete, onEventCreate } = renderCalendar(view);
    const source = getDragSource(container, title);
    const card = focusable(source);
    if (!card) throw new Error(`No focusable card for ${title}`);

    fireEvent.doubleClick(source);
    expect(onEventEdit).toHaveBeenCalledTimes(1);
    expect(onEventEdit.mock.calls[0]?.[0]).toMatchObject({ id: ITEMS.find((item) => item.title === title)?.id });
    // the double click is the event's, not the day's
    expect(onEventCreate).not.toHaveBeenCalled();

    fireEvent.keyDown(card, { key: "Enter" });
    expect(onEventEdit).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(card, { key: "Delete" });
    fireEvent.keyDown(card, { key: "Backspace" });
    expect(onEventDelete).toHaveBeenCalledTimes(2);
  });

  it("neither opens nor deletes the event in a disabled calendar", () => {
    const { container, onEventEdit, onEventDelete } = renderCalendar(view, true);
    const source = getDragSource(container, title);
    const card = focusable(source);
    if (!card) throw new Error(`No focusable card for ${title}`);

    fireEvent.doubleClick(source);
    fireEvent.keyDown(card, { key: "Enter" });
    fireEvent.keyDown(card, { key: "Delete" });
    expect(onEventEdit).not.toHaveBeenCalled();
    expect(onEventDelete).not.toHaveBeenCalled();
  });
});
