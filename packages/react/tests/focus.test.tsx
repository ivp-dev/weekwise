import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";
import type { CalendarView } from "../src/Calendar.types";

import { LocalizationWrapper } from "./test-utils";

type Item = { id: string; start: Date; end: Date; allDay?: boolean };

const at = (day: number, hour = 0) => new Date(2024, 4, day, hour);
const ITEMS: Item[] = [
  { id: "late", start: at(14, 15), end: at(14, 16) },
  { id: "early", start: at(14, 9), end: at(14, 10) },
  { id: "next", start: at(16, 9), end: at(16, 10) },
  { id: "offsite", start: at(14), end: at(15), allDay: true },
];

function renderCalendar({ view = "week", disabled }: { view?: CalendarView; disabled?: boolean } = {}) {
  const onEventCreate = vi.fn();
  const calendar = (items: Item[]) => (
    <Calendar
      view={view}
      defaultViewValue={at(15)}
      items={items}
      onEventCreate={onEventCreate}
      renderEvent={(item) => <button type="button">{item.id}</button>}
      disabled={disabled}
      eventTimeFrameResolver={(item) => item}
      eventKeyResolver={(item) => item.id}
      eventAllDayResolver={(item) => item.allDay ?? false}
    />
  );
  const { container, rerender } = render(calendar(ITEMS), { wrapper: LocalizationWrapper });
  const keyOf = (element: Element | null) => element?.closest<HTMLElement>("[data-key]")?.dataset.key;
  const cards = () =>
    [...container.querySelectorAll<HTMLElement>("[data-key]")].map((root) =>
      root.matches("[role=button]") ? root : root.querySelector<HTMLElement>("[role=button]")
    );
  return {
    onEventCreate,
    focus: (key: string) =>
      cards()
        .find((card) => keyOf(card) === key)
        ?.focus(),
    stops: () => cards().flatMap((card) => (card?.tabIndex === 0 ? [keyOf(card)] : [])),
    focusedKey: () => keyOf(document.activeElement),
    show: (items: Item[]) => rerender(calendar(items)),
  };
}

/** Whether the browser is left to act on the key. */
const press = (key: string, init = {}) => fireEvent.keyDown(document.activeElement ?? document.body, { key, ...init });

describe("moving the focus between events", () => {
  it.each([false, true])("has one stop of Tab and moves by the arrows (disabled: %s)", (disabled) => {
    const { stops, focus, focusedKey } = renderCalendar({ disabled });
    expect(stops()).toEqual(["offsite"]);
    focus("offsite");
    const visited = ["ArrowDown", "ArrowDown", "ArrowRight", "ArrowLeft"].map((key) => {
      expect(press(key)).toBe(false);
      expect(stops()).toEqual([focusedKey()]);
      return focusedKey();
    });
    expect(visited).toEqual(["early", "late", "next", "early"]);
  });

  it("scrolls as ever where there is no event to go to", () => {
    const { focus, focusedKey, onEventCreate } = renderCalendar();
    focus("next");
    expect(press("ArrowDown")).toBe(true);
    expect(focusedKey()).toBe("next");
    expect(onEventCreate).not.toHaveBeenCalled();
  });

  it("keeps the stop when the items change, and moves the focus on when the event is deleted", async () => {
    const { focus, stops, focusedKey, show } = renderCalendar();
    focus("late");
    show([...ITEMS, { id: "new", start: at(13, 9), end: at(13, 10) }]);
    await vi.waitFor(() => expect(stops()).toEqual(["late"]));
    // deleted: the closest event takes its place and the focus
    show(ITEMS.filter((item) => item.id !== "late"));
    await vi.waitFor(() => expect(stops()).toEqual(["early"]));
    expect(focusedKey()).toBe("early");
    // without the focus, none is taken
    act(() => (document.activeElement as HTMLElement).blur());
    await Promise.resolve();
    show(ITEMS.filter((item) => item.id !== "late" && item.id !== "early"));
    await vi.waitFor(() => expect(stops()).toEqual(["offsite"]));
    expect(document.activeElement).toBe(document.body);
  });

  it("passes over the controls inside the other events", () => {
    const { focus } = renderCalendar();
    const reachable = () =>
      ITEMS.map(({ id }) => id).filter((id) => screen.getByText(id, { selector: "button" }).tabIndex === 0);
    expect(reachable()).toEqual(["offsite"]);
    focus("early");
    expect(reachable()).toEqual(["early"]);
  });

  it("moves in the month too", () => {
    const { focus, stops, focusedKey } = renderCalendar({ view: "month" });
    expect(stops()).toEqual(["offsite"]);
    focus("offsite");
    press("ArrowRight");
    expect(focusedKey()).toBe("next");
  });
});

describe("Tab and the date picker's popover", () => {
  function openPicker() {
    renderCalendar();
    const toggle = screen.getByRole("button", { name: /^Choose date/ });
    toggle.focus();
    fireEvent.click(toggle);
    return toggle;
  }

  it("goes from the button into the popover, and back", () => {
    const toggle = openPicker();
    expect(press("Tab")).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole("dialog").querySelector("button"));
    expect(press("Tab", { shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(toggle);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("leaves the popover from its last stop, on from the button", () => {
    const toggle = openPicker();
    [...screen.getByRole("dialog").querySelectorAll<HTMLElement>("button")]
      .findLast((el) => el.tabIndex === 0)
      ?.focus();
    // the browser moves the focus on from the button
    expect(press("Tab")).toBe(true);
    expect(document.activeElement).toBe(toggle);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes when the focus goes back from the button, and stays while it moves inside", () => {
    const toggle = openPicker();
    press("Tab");
    press("Tab");
    expect(screen.queryByRole("dialog")).not.toBeNull();
    toggle.focus();
    expect(press("Tab", { shiftKey: true })).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
