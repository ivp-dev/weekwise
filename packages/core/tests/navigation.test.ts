import { describe, expect, it } from "vitest";

import { getAllDaySlot, getEventNavigation, getMonthSlot, getTimelineSlot, parseEventSlot } from "../src";

/** `slots` with the event after a colon, for an event of several cards: "0 0 540 0:night". */
const press = (slots: string[], index: number, key: string, day?: number, modifiers = {}) => {
  const parsed = slots.map((value) => {
    const [slot = "", event] = value.split(":");
    return { ...parseEventSlot(slot), key: event };
  });
  const e = { key, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...modifiers };
  return getEventNavigation(parsed, index, day ?? parsed[index]?.first ?? 0, e);
};

const eventOf = (slots: string[], index: number) => slots[index]?.split(":")[1] ?? index;

/** Events reached from the first one by the arrow keys. */
function reach(slots: string[]) {
  const seen = new Set<string>();
  const queue = [{ index: 0, day: parseEventSlot(slots[0] ?? "").first }];
  for (let at = queue.shift(); at; at = queue.shift()) {
    const state = `${at.index}:${at.day}`;
    if (seen.has(state)) continue;
    seen.add(state);
    for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) {
      const next = press(slots, at.index, key, at.day);
      if (next) queue.push(next);
    }
  }
  // an event of several cards is reached by any of them
  return new Set([...seen].map((state) => eventOf(slots, Number(state.split(":")[0])))).size;
}

/** The events a key pressed over and over goes through; stops well past the last one. */
function walk(slots: string[], from: number, key: string) {
  const path = [eventOf(slots, from)];
  let at: { index: number; day: number } | null = { index: from, day: parseEventSlot(slots[from] ?? "").first };
  while (path.length <= slots.length && (at = press(slots, at.index, key, at.day))) path.push(eventOf(slots, at.index));
  return path;
}

describe("getEventNavigation", () => {
  // an all-day event on days 0 to 2 above the timeline, two events on day 0, two on day 2
  const week = [
    getAllDaySlot({ column: 0, span: 3, lane: 0 }),
    getTimelineSlot(0, 14 * 60),
    getTimelineSlot(0, 9 * 60),
    getTimelineSlot(2, 8 * 60),
    getTimelineSlot(2, 15 * 60),
  ];

  it("goes down and up the day by the time, all-day events first", () => {
    expect(press(week, 0, "ArrowDown")).toEqual({ index: 2, day: 0 });
    expect(press(week, 2, "ArrowDown")).toEqual({ index: 1, day: 0 });
    expect(press(week, 1, "ArrowDown")).toBeNull();
    expect(press(week, 2, "ArrowUp")).toEqual({ index: 0, day: 0 });
  });

  it("goes to the closest event in time of the nearest other day with one", () => {
    expect(press(week, 1, "ArrowRight")).toEqual({ index: 4, day: 2 });
    expect(press(week, 2, "ArrowRight")).toEqual({ index: 3, day: 2 });
    expect(press(week, 4, "ArrowLeft")).toEqual({ index: 1, day: 0 });
    expect(press(week, 4, "ArrowRight")).toBeNull();
  });

  it("goes on from the day an event across several days was reached on", () => {
    expect(press(week, 3, "ArrowUp")).toEqual({ index: 0, day: 2 });
    expect(press(week, 0, "ArrowDown", 2)).toEqual({ index: 3, day: 2 });
  });

  it("goes on to the same day of other weeks in the month", () => {
    const month = [
      getMonthSlot(0, { column: 2, span: 1, lane: 0 }),
      getMonthSlot(14, { column: 1, span: 3, lane: 0 }),
      getMonthSlot(14, { column: 2, span: 1, lane: 1 }),
    ];
    expect(press(month, 0, "ArrowDown")).toEqual({ index: 1, day: 16 });
    expect(press(month, 1, "ArrowUp", 16)).toEqual({ index: 0, day: 2 });
    expect(press(month, 0, "ArrowRight")).toEqual({ index: 1, day: 15 });
  });

  it("takes the parts of an event across midnight for one event", () => {
    // from the evening of day 0 to that of day 2, over two events of day 2
    const parts = [
      [0, 1080],
      [1, 0],
      [2, 0],
    ].map(([day = 0, start = 0]) => `${getTimelineSlot(day, start)}:trip`);
    const slots = [...parts, getTimelineSlot(2, 600), getTimelineSlot(2, 900), getTimelineSlot(0, 540)];
    expect(press(slots, 0, "ArrowRight")).toEqual({ index: 4, day: 2 });
    expect(press(slots, 0, "ArrowDown")).toEqual({ index: 3, day: 2 });
    expect(press(slots, 3, "ArrowUp")).toEqual({ index: 2, day: 2 });
    expect(press(slots, 2, "ArrowUp")).toEqual({ index: 5, day: 0 });
    // it starts on day 0 too: down, not aside
    expect(press(slots, 5, "ArrowRight")).toEqual({ index: 3, day: 2 });
    expect(press(slots, 5, "ArrowDown")).toEqual({ index: 0, day: 0 });
  });

  it("goes back the way it came, over an event that lies under another", () => {
    // as in the stories: a night shift, a standup, a conference of three days, a retro on its last
    const slots = [
      `${getTimelineSlot(0, 1200)}:night`,
      `${getTimelineSlot(1, 0)}:night`,
      getTimelineSlot(1, 540),
      `${getTimelineSlot(2, 540)}:conference`,
      `${getTimelineSlot(3, 0)}:conference`,
      `${getTimelineSlot(4, 0)}:conference`,
      getTimelineSlot(4, 600),
    ];
    expect(walk(slots, 0, "ArrowRight")).toEqual(["night", 2, "conference", 6]);
    expect(walk(slots, 6, "ArrowLeft")).toEqual([6, "conference", 2, "night"]);
  });

  it("goes to each of the events that lie over the same days once", () => {
    const row = [
      getAllDaySlot({ column: 0, span: 4, lane: 0 }),
      getAllDaySlot({ column: 1, span: 5, lane: 1 }),
      getAllDaySlot({ column: 2, span: 2, lane: 2 }),
      getAllDaySlot({ column: 5, span: 2, lane: 0 }),
    ];
    expect(walk(row, 0, "ArrowRight")).toEqual([0, 1, 2, 3]);
    expect(walk(row, 3, "ArrowLeft")).toEqual([3, 2, 1, 0]);
  });

  it("stays in the row of all-day events or on the timeline to the sides, and goes between them up and down", () => {
    const slots = [
      getAllDaySlot({ column: 0, span: 2, lane: 0 }),
      getAllDaySlot({ column: 5, span: 1, lane: 0 }),
      getTimelineSlot(1, 540),
      getTimelineSlot(3, 600),
    ];
    expect(walk(slots, 0, "ArrowRight")).toEqual([0, 1]);
    expect(walk(slots, 1, "ArrowLeft")).toEqual([1, 0]);
    expect(walk(slots, 2, "ArrowRight")).toEqual([2, 3]);
    expect(walk(slots, 3, "ArrowLeft")).toEqual([3, 2]);
    expect(press(slots, 0, "ArrowDown")).toEqual({ index: 2, day: 1 });
    // none on the same day: to the nearest
    expect(press(slots, 1, "ArrowDown")).toEqual({ index: 3, day: 3 });
    expect(press(slots, 3, "ArrowUp")).toEqual({ index: 0, day: 1 });
    expect(press(slots, 3, "ArrowDown")).toBeNull();
  });

  it("goes left from a later day of an event to those that start with it", () => {
    const parts = [2, 3, 4].map((day) => `${getTimelineSlot(day, day === 2 ? 1080 : 0)}:trip`);
    const slots = [...parts, getTimelineSlot(2, 255)];
    expect(press(slots, 2, "ArrowLeft")).toEqual({ index: 3, day: 2 });
    expect(press(slots, 0, "ArrowLeft")).toBeNull();
  });

  it("leaves other keys, and arrows with modifiers", () => {
    expect(press(week, 0, "Enter")).toBeNull();
    for (const modifier of ["shiftKey", "altKey", "ctrlKey", "metaKey"]) {
      expect(press(week, 0, "ArrowDown", 0, { [modifier]: true })).toBeNull();
    }
  });

  it("reaches every event from any layout", () => {
    // a fixed sequence of numbers: the same layouts on every run
    let seed = 7;
    const random = (max: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % max;
    };
    for (let round = 0; round < 1000; round++) {
      const slots = Array.from({ length: 1 + random(12) }, (_, lane) => {
        const column = random(7);
        const span = 1 + random(7 - column);
        if (round % 2) return getMonthSlot(random(6) * 7, { column, span, lane });
        return random(3) ? getTimelineSlot(column, random(96) * 15) : getAllDaySlot({ column, span, lane });
      });
      // events across midnight, a card on each day; in the month across two weeks
      const [first, days] = [random(4), 2 + random(3)];
      if (round % 2) {
        slots.push(`${getMonthSlot(7, { column: 5, span: 2, lane: 20 })}:trip`);
        slots.push(`${getMonthSlot(14, { column: 0, span: 3, lane: 20 })}:trip`);
      } else {
        for (let day = 0; day < days; day++) slots.push(`${getTimelineSlot(first + day, day ? 0 : 1080)}:trip`);
      }
      const events = new Set(slots.map((_, idx) => eventOf(slots, idx))).size;
      expect({ slots, reached: reach(slots) }).toEqual({ slots, reached: events });
      // and no key goes to an event twice
      for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) {
        const path = walk(slots, random(slots.length), key);
        expect({ slots, key, path }).toEqual({ slots, key, path: [...new Set(path)] });
      }
    }
  });
});
