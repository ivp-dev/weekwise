import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";

import { LocalizationWrapper, renderWithLocalization } from "./test-utils";

type Item = { id: string; start: Date; end: Date };

// 17 May 2024 is a Friday
const at = (day: number, hour = 0) => new Date(2024, 4, day, hour);
const REVIEW: Item = { id: "review", start: at(17, 10), end: at(17, 11) };

function CalendarOf(props: Partial<Parameters<typeof Calendar<Item>>[0]>) {
  return (
    <Calendar<Item>
      defaultViewValue={at(17)}
      startWeek={1}
      items={[REVIEW]}
      eventKeyResolver={(item) => item.id}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      {...props}
    />
  );
}

const dates = () =>
  screen
    .getAllByRole("button", { name: /(^|, )\S+ \S+ 2024$/ })
    .map((day) => Number(/\d+/.exec(day.textContent ?? "")?.[0]));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(15, 9));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the days shown", () => {
  it("leaves hidden days out of the week and the month", () => {
    const { unmount } = renderWithLocalization(<CalendarOf hiddenDays={[0, 6]} />);
    expect(dates()).toEqual([13, 14, 15, 16, 17]);
    unmount();

    renderWithLocalization(<CalendarOf hiddenDays={[0, 6]} view="month" />);
    expect(dates()).toHaveLength(30);
  });

  it("shows some days in a row, and tells the page of the first when it goes on", () => {
    const onChangeViewValue = vi.fn();
    renderWithLocalization(<CalendarOf views={{ week: { days: 3 } }} onChangeViewValue={onChangeViewValue} />);
    expect(dates()).toEqual([17, 18, 19]);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(dates()).toEqual([20, 21, 22]);
    expect(onChangeViewValue).toHaveBeenLastCalledWith(at(20), "week");
  });

  it("keeps to the selected day when the number of days changes", () => {
    const { rerender } = render(<CalendarOf />, { wrapper: LocalizationWrapper });
    expect(dates()).toEqual([13, 14, 15, 16, 17, 18, 19]);
    rerender(<CalendarOf views={{ week: { days: 2 } }} />);
    expect(dates()).toEqual([17, 18]);
  });

  it("moves an event over the hidden days by the keyboard", () => {
    const onEventChange = vi.fn();
    const { container } = renderWithLocalization(<CalendarOf hiddenDays={[0, 6]} onEventChange={onEventChange} />);
    const card = container.querySelector<HTMLElement>('[data-key="review"] [role="button"]');
    if (!card) throw new Error("No card");
    fireEvent.keyDown(card, { key: "ArrowRight", altKey: true });
    expect(onEventChange).toHaveBeenCalledWith(REVIEW, at(20, 10), at(20, 11), { allDay: false });
  });
});
