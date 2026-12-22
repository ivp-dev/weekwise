import { describe, expect, it } from "vitest";

import Calendar from "../src/Calendar";
import type { CalendarProps } from "../src/Calendar.types";

import { renderWithLocalization } from "./test-utils";

type Item = { id: string; start: Date; end: Date; kind: string; allDay?: boolean };

const at = (day: number, hour = 0) => new Date(2024, 4, day, hour);
const ITEMS: Item[] = [
  { id: "standup", start: at(15, 9), end: at(15, 10), kind: "meeting" },
  { id: "offsite", start: at(16), end: at(17), kind: "trip", allDay: true },
];

function renderCalendar(props: Partial<CalendarProps<Item>> = {}) {
  const { container } = renderWithLocalization(
    <Calendar<Item>
      defaultViewValue={at(15)}
      items={ITEMS}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      eventKeyResolver={(item) => item.id}
      eventAllDayResolver={(item) => item.allDay ?? false}
      {...props}
    />
  );
  return (key: string) => container.querySelector<HTMLElement>(`[data-key="${key}"]`);
}

describe.each(["week", "month"] as const)("events in the %s view", (view) => {
  it("have the classes of eventClassName", () => {
    const event = renderCalendar({ view, eventClassName: (item) => `event event--${item.kind}` });
    expect(event("standup")?.classList.contains("event--meeting")).toBe(true);
    expect(event("standup")?.classList.contains("event")).toBe(true);
    expect(event("offsite")?.classList.contains("event--trip")).toBe(true);
  });

  it("show their key without renderEvent", () => {
    const event = renderCalendar({ view });
    expect(event("standup")?.textContent).toBe("standup");
    expect(event("offsite")?.textContent).toBe("offsite");
  });
});

it("shows the position of an item without renderEvent and eventKeyResolver", () => {
  const event = renderCalendar({ eventKeyResolver: undefined });
  expect(event("1")?.textContent).toBe("1");
});

it("shows the key of an occurrence without renderEvent", () => {
  const event = renderCalendar({ eventRecurrenceResolver: () => "FREQ=DAILY" });
  expect(event("standup:1")?.textContent).toBe("standup:1");
});

it("takes the height of an hour from rowHeight", () => {
  const heights = (rowHeight?: number) => {
    const event = renderCalendar({ rowHeight });
    const heightOf = (element: Element | null | undefined): string =>
      element instanceof HTMLElement ? element.style.height || heightOf(element.parentElement) : "";
    return heightOf(event("standup")?.parentElement);
  };
  expect(heights()).toBe("1440px");
  expect(heights(30)).toBe("720px");
});
