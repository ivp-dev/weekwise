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
  it.each(["standup", "offsite"])("take text or a whole card from renderEvent: %s", (key) => {
    const cardOf = (renderEvent: CalendarProps<Item>["renderEvent"]) =>
      renderCalendar({ view, renderEvent })(key)?.querySelector(".ww-event-card")?.innerHTML;
    expect(cardOf((item) => item.kind)).toBe(key === "standup" ? "meeting" : "trip");
    expect(
      cardOf(() => (
        <>
          a<b>b</b>
        </>
      ))
    ).toBe("a<b>b</b>");
    expect(cardOf(() => null)).toBe("");
    // an element is the card, as it is: none of the calendar's around it
    expect(cardOf(() => <article title="Mine">own</article>)).toBeUndefined();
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

it("takes the height of an hour from the view", () => {
  const heights = (hourHeight?: number) => {
    const event = renderCalendar({ views: { week: { hourHeight } } });
    const heightOf = (element: Element | null | undefined): string =>
      element instanceof HTMLElement ? element.style.height || heightOf(element.parentElement) : "";
    return heightOf(event("standup")?.parentElement);
  };
  expect(heights()).toBe("1440px");
  expect(heights(30)).toBe("720px");
});
