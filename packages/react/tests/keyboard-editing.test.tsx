import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import type { CalendarView } from "../src/Calendar.types";

import { LocalizationWrapper, renderWithLocalization } from "./test-utils";

type Item = { id: string; title: string; start: Date; end: Date; allDay?: boolean };

const at = (day: number, hour = 0, minute = 0) => new Date(2024, 4, day, hour, minute);
const STANDUP: Item = { id: "standup", title: "Standup", start: at(15, 9), end: at(15, 9, 30) };
const OFFSITE: Item = { id: "offsite", title: "Offsite", start: at(16), end: at(17), allDay: true };

interface Options {
  view?: CalendarView;
  items?: Item[];
  disabled?: boolean;
  /** Whether the page applies the changes. */
  applies?: boolean;
}

function renderCalendar({ view = "week", items = [STANDUP, OFFSITE], disabled, applies = true }: Options = {}) {
  const onEventChange = vi.fn();
  const onChangeViewValue = vi.fn();
  function Page() {
    const [shown, setShown] = useState(items);
    return (
      <Calendar
        view={view}
        defaultViewValue={at(15)}
        items={shown}
        disabled={disabled}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        eventAllDayResolver={(item) => item.allDay ?? false}
        renderEvent={(item) => <span>{item.title}</span>}
        onChangeViewValue={onChangeViewValue}
        onEventChange={(item, start, end) => {
          onEventChange(item.id, start, end);
          if (applies) setShown((prev) => prev.map((it) => (it.id === item.id ? { ...it, start, end } : it)));
        }}
      />
    );
  }
  const { container } = renderWithLocalization(<Page />);
  const card = (key: string) => {
    const root = container.querySelector<HTMLElement>(`[data-key="${key}"]`);
    const element = root?.matches('[role="button"]') ? root : root?.querySelector<HTMLElement>('[role="button"]');
    if (!element) throw new Error(`No card of ${key}`);
    return element;
  };
  const press = (key: string, shiftKey = false) =>
    fireEvent.keyDown(document.activeElement ?? document.body, { key, altKey: true, shiftKey });
  const announced = () => container.querySelector('[class*="announcer"]')?.textContent;
  return { container, card, press, announced, onEventChange, onChangeViewValue };
}

describe("editing events by the keyboard", () => {
  it("moves and stretches an event of the timeline, keeps the focus on it and announces its time", () => {
    const { card, press, announced, onEventChange } = renderCalendar();
    card("standup").focus();
    expect(announced()).toBe("");

    press("ArrowDown");
    expect(onEventChange).toHaveBeenLastCalledWith("standup", at(15, 9, 15), at(15, 9, 45));
    expect(announced()).toBe("15/05/2024, 09:15 - 09:45");

    // to another day's column: the card is made anew
    press("ArrowRight");
    expect(onEventChange).toHaveBeenLastCalledWith("standup", at(16, 9, 15), at(16, 9, 45));
    expect(document.activeElement).toBe(card("standup"));

    press("ArrowDown", true);
    expect(onEventChange).toHaveBeenLastCalledWith("standup", at(16, 9, 15), at(16, 10));
  });

  it("moves an all-day event and announces its days", () => {
    const { card, press, announced, onEventChange } = renderCalendar();
    card("offsite").focus();
    press("ArrowRight", true);
    expect(onEventChange).toHaveBeenLastCalledWith("offsite", at(16), at(18));
    expect(announced()).toMatch(/16.*17/);
    expect(document.activeElement).toBe(card("offsite"));
  });

  it("follows an event to the next week", () => {
    const { card, press, onChangeViewValue } = renderCalendar({
      items: [{ ...STANDUP, start: at(19, 9), end: at(19, 10) }],
    });
    card("standup").focus();
    press("ArrowRight");
    expect(onChangeViewValue).toHaveBeenCalledTimes(1);
    expect(onChangeViewValue.mock.calls[0]?.[0]).toEqual(at(20));
    expect(document.activeElement).toBe(card("standup"));
  });

  it("moves an event by weeks in the month view, on a full day too", () => {
    const busy = Array.from({ length: 8 }, (_, idx) => ({
      id: `busy-${idx}`,
      title: `Busy ${idx}`,
      start: at(22, 1),
      end: at(22, 8),
    }));
    const { card, press, onEventChange } = renderCalendar({ view: "month", items: [...busy, STANDUP] });
    card("standup").focus();
    press("ArrowDown");
    expect(onEventChange).toHaveBeenLastCalledWith("standup", at(22, 9), at(22, 9, 30));
    expect(document.activeElement).toBe(card("standup"));
  });

  it.each(["week", "month"] as const)("shows the focus ring on every part of an event in the %s view", (view) => {
    // across midnight, from one week of the month into the next
    const shift = {
      ...STANDUP,
      start: view === "week" ? at(15, 22) : at(19, 22),
      end: view === "week" ? at(16, 6) : at(20, 6),
    };
    const { container, card, press } = renderCalendar({ view, items: [shift, OFFSITE] });
    const parts = () => [...container.querySelectorAll<HTMLElement>('[data-key="standup"]')];
    expect(parts()).toHaveLength(2);
    act(() => card("standup").focus());
    expect(parts().map((part) => part.hasAttribute("data-focused"))).toEqual([true, true]);
    press("ArrowLeft");
    expect(parts().every((part) => part.hasAttribute("data-focused"))).toBe(true);
    act(() => card("offsite").focus());
    expect(parts().some((part) => part.hasAttribute("data-focused"))).toBe(false);
  });

  it("announces nothing when the page keeps the event where it was", () => {
    const { card, press, announced, onEventChange } = renderCalendar({ applies: false });
    card("standup").focus();
    press("ArrowDown");
    expect(onEventChange).toHaveBeenCalledTimes(1);
    expect(announced()).toBe("");
  });

  it("does not take a later change for the one the page refused", () => {
    const onChangeViewValue = vi.fn();
    const calendar = (items: Item[]) => (
      <LocalizationWrapper>
        <Calendar
          defaultViewValue={at(15)}
          items={items}
          eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
          eventKeyResolver={(item) => item.id}
          eventAllDayResolver={(item) => item.allDay ?? false}
          onChangeViewValue={onChangeViewValue}
        />
      </LocalizationWrapper>
    );
    const { container, rerender } = render(calendar([STANDUP, OFFSITE]));
    const focusCard = (key: string) => {
      const root = container.querySelector<HTMLElement>(`[data-key="${key}"]`);
      const card = root?.matches('[role="button"]') ? root : root?.querySelector<HTMLElement>('[role="button"]');
      card?.focus();
    };
    const press = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "ArrowRight", altKey: true });
    const announced = () => container.querySelector('[class*="announcer"]')?.textContent;
    const later = { ...STANDUP, start: at(16, 9), end: at(16, 9, 30) };

    focusCard("standup");
    press();
    // the focus went on to another event
    focusCard("offsite");
    const offsite = document.activeElement;
    rerender(calendar([later, OFFSITE]));
    expect(document.activeElement).toBe(offsite);
    expect(announced()).toBe("");

    focusCard("standup");
    press();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    onChangeViewValue.mockClear();
    rerender(calendar([STANDUP, OFFSITE]));
    expect(onChangeViewValue).not.toHaveBeenCalled();
    expect(announced()).toBe("");
  });

  it("follows an occurrence out of the dates shown", () => {
    const call: Item = { id: "call", title: "Call", start: at(15, 12), end: at(15, 13) };
    function Page() {
      const [items, setItems] = useState([{ ...STANDUP, start: at(8, 9), end: at(8, 9, 30) }, call]);
      return (
        <Calendar
          view="day"
          defaultViewValue={at(15)}
          items={items}
          eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
          eventKeyResolver={(item) => item.id}
          eventRecurrenceResolver={(item) => (item.id === "standup" ? "FREQ=WEEKLY" : null)}
          onEventChange={(item, start, _end, { occurrence }) => {
            // the whole series
            const by = start.getTime() - (occurrence?.start ?? item.start).getTime();
            const move = (date: Date) => new Date(date.getTime() + by);
            setItems((prev) =>
              prev.map((it) => (it.id === item.id ? { ...it, start: move(it.start), end: move(it.end) } : it))
            );
          }}
        />
      );
    }
    const { container } = renderWithLocalization(<Page />);
    const focusedKey = () => document.activeElement?.closest<HTMLElement>("[data-key]")?.dataset.key;
    const root = container.querySelector<HTMLElement>('[data-key="standup:1"]');
    (root?.matches('[role="button"]') ? root : root?.querySelector<HTMLElement>('[role="button"]'))?.focus();
    expect(focusedKey()).toBe("standup:1");
    for (const time of ["16/05/2024, 09:00 - 09:30", "17/05/2024, 09:00 - 09:30"]) {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: "ArrowRight", altKey: true });
      expect(focusedKey()).toBe("standup:1");
      expect(container.querySelector('[class*="announcer"]')?.textContent).toBe(time);
    }
  });

  it("changes nothing in a disabled calendar", () => {
    const { card, press, onEventChange } = renderCalendar({ disabled: true });
    card("standup").focus();
    press("ArrowDown");
    expect(onEventChange).not.toHaveBeenCalled();
  });

  it("keeps the browser from going back where the event cannot go", () => {
    const { card, press } = renderCalendar({ items: [{ ...STANDUP, start: at(15), end: at(15, 1) }] });
    card("standup").focus();
    // fireEvent gives false for a prevented event
    expect(press("ArrowUp")).toBe(false);
  });
});
