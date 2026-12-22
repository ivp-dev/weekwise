// @vitest-environment node
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import Calendar from "../src/Calendar";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DateLocalizationProvider } from "../src/date-localization";

const FIXED_DATE = new Date(2024, 4, 15); // Wednesday, May 15 2024

function renderCalendar(ui: React.ReactElement) {
  return renderToString(<DateLocalizationProvider adapter={DateFnsAdapter}>{ui}</DateLocalizationProvider>);
}

describe("server-side rendering", () => {
  it("renders the week view without throwing", () => {
    const html = renderCalendar(<Calendar defaultViewValue={FIXED_DATE} renderEvent={() => null} />);
    expect(html.length).toBeGreaterThan(0);
  });

  it("renders the day view without throwing", () => {
    const html = renderCalendar(<Calendar view="day" defaultViewValue={FIXED_DATE} renderEvent={() => null} />);
    expect(html.length).toBeGreaterThan(0);
  });

  it("renders the month view without throwing", () => {
    const html = renderCalendar(<Calendar view="month" defaultViewValue={FIXED_DATE} renderEvent={() => null} />);
    expect(html.length).toBeGreaterThan(0);
  });

  it("renders the agenda without the line of the current time, which is the client's", () => {
    const now = new Date();
    const html = renderCalendar(
      <Calendar
        view="agenda"
        items={[now]}
        eventTimeFrameResolver={(start) => ({ start, end: start })}
        renderEvent={() => "Standup"}
      />
    );
    expect(html).toContain("Standup");
    expect(html).not.toContain("root__now");
  });

  it("renders with events without throwing", () => {
    const items = [
      { id: "evt-1", title: "Standup", start: new Date(2024, 4, 15, 9, 0), end: new Date(2024, 4, 15, 9, 30) },
    ];
    const html = renderCalendar(
      <Calendar
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item) => <span>{item.title}</span>}
      />
    );
    expect(html).toContain("Standup");
  });

  it("renders the today timeline without throwing", () => {
    const html = renderCalendar(<Calendar defaultViewValue={new Date()} renderEvent={() => null} />);
    expect(html.length).toBeGreaterThan(0);
  });
});
