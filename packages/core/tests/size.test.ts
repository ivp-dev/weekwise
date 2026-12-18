import { describe, expect, it } from "vitest";

import { getCalendarSize, getHiddenEvents, getRevealScrollTop, type MeasuredEventData } from "../src";

const event = (key: string, start: number, duration: number): MeasuredEventData<null> => ({
  key,
  date: new Date(0),
  start,
  duration,
  allDay: false,
  value: null,
  rect: { x: 0, y: 0, width: 100, height: 100 },
  isStart: true,
  isEnd: true,
});

describe("getCalendarSize", () => {
  it("picks the layout from the container's width", () => {
    expect(getCalendarSize(1200)).toBe("regular");
    expect(getCalendarSize(901)).toBe("regular");
    expect(getCalendarSize(900)).toBe("compact");
    expect(getCalendarSize(521)).toBe("compact");
    expect(getCalendarSize(520)).toBe("narrow");
    expect(getCalendarSize(320)).toBe("narrow");
  });

  it("keeps the regular layout before the container is laid out", () => {
    expect(getCalendarSize(0)).toBe("regular");
  });
});

describe("getHiddenEvents", () => {
  // 1px a minute; the view shows minutes 600–900
  const hidden = (events: MeasuredEventData<null>[]) => getHiddenEvents(events, 1, 600, 300);

  it("splits the events out of view into those above and below, the nearest first", () => {
    const early = event("early", 60, 30);
    const morning = event("morning", 480, 60);
    const noon = event("noon", 700, 60);
    const evening = event("evening", 1080, 60);
    const late = event("late", 950, 30);

    const { above, below } = hidden([early, morning, noon, evening, late]);
    expect(above.map((e) => e.key)).toEqual(["morning", "early"]);
    expect(below.map((e) => e.key)).toEqual(["late", "evening"]);
  });

  it("counts an event with only a sliver in view as hidden", () => {
    const { above, below } = hidden([event("top", 500, 105), event("bottom", 892, 60)]);
    expect(above.map((e) => e.key)).toEqual(["top"]);
    expect(below.map((e) => e.key)).toEqual(["bottom"]);
  });

  it("keeps an event across the whole view visible", () => {
    expect(hidden([event("long", 500, 600)])).toEqual({ above: [], below: [] });
  });
});

describe("getRevealScrollTop", () => {
  it("scrolls an event from above to the top of the view", () => {
    expect(getRevealScrollTop(event("a", 480, 60), 1, 600, 300)).toBe(472);
    expect(getRevealScrollTop(event("a", 0, 60), 1, 600, 300)).toBe(0);
  });

  it("scrolls an event from below to the bottom of the view, never past its top", () => {
    expect(getRevealScrollTop(event("a", 1000, 60), 1, 600, 300)).toBe(768);
    expect(getRevealScrollTop(event("a", 1000, 600), 1, 600, 300)).toBe(992);
  });
});
