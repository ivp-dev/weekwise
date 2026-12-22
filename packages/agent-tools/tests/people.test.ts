import { AgentToolError, detectConflicts, findFreeSlots, INPUT_LIMITS } from "@weekwise/agent-tools";

import { describeEachAdapter } from "./adapters";

// Monday 7 December 2026
const monday = { start: "2026-12-07T00:00", end: "2026-12-08T00:00" };
const morning = { start: "09:00", end: "12:00" };
const at = (from: string, to: string, ...who: string[]) => ({
  start: `2026-12-07T${from}`,
  end: `2026-12-07T${to}`,
  ...(who.length > 0 && { who }),
});

describeEachAdapter((create) => {
  const berlin = create({ timeZone: "Europe/Berlin", locale: "en-GB" });

  describe("events of several people", () => {
    it("conflict only when they share a person or a room", () => {
      const { conflicts } = detectConflicts(berlin, {
        events: [
          { id: "review", ...at("10:00", "11:00", "Anna", "Room 2") },
          { id: "call", ...at("10:30", "11:30", "Ben") },
          { id: "interview", ...at("10:45", "11:45", "Clara", "Room 2") },
        ],
      });
      expect(conflicts.map(({ ids, who }) => ({ ids, who }))).toEqual([
        { ids: ["review", "interview"], who: ["Room 2"] },
      ]);
    });

    it("conflict with an event that does not say whose it is", () => {
      const { conflicts } = detectConflicts(berlin, {
        events: [
          { id: "review", ...at("10:00", "11:00", "Anna") },
          { id: "all hands", ...at("10:30", "11:30") },
        ],
      });
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0]).not.toHaveProperty("who");
    });
  });

  describe("findFreeSlots without a time for everyone", () => {
    it("offers the times with the fewest people busy, and tells who", () => {
      const { slots, alternatives } = findFreeSlots(berlin, {
        range: monday,
        duration: 60,
        step: 60,
        workingHours: morning,
        busy: [at("09:00", "11:00", "Anna"), at("09:00", "10:00", "Ben"), at("11:00", "12:00", "Ben", "Clara")],
      });
      expect(slots).toEqual([]);
      expect(alternatives.map(({ start, conflicts }) => [start, conflicts.map(({ who }) => who)])).toEqual([
        ["2026-12-07T10:00:00+01:00", [["Anna"]]],
        ["2026-12-07T09:00:00+01:00", [["Anna", "Ben"]]],
        ["2026-12-07T11:00:00+01:00", [["Ben", "Clara"]]],
      ]);
      expect(alternatives[0]?.label).toBe("07/12/2026, 10:00 - 11:00");
    });

    it("offers none when the busy time is everyone's, or a time does suit", () => {
      const search = { range: monday, duration: 60, workingHours: morning };
      expect(findFreeSlots(berlin, { ...search, busy: [at("08:00", "13:00")] }).alternatives).toEqual([]);
      const found = findFreeSlots(berlin, { ...search, busy: [at("09:00", "11:00", "Anna")] });
      expect(found.slots).toHaveLength(1);
      expect(found.alternatives).toEqual([]);
    });

    it("keeps the time around busy time free there too", () => {
      const { alternatives } = findFreeSlots(berlin, {
        range: monday,
        duration: 60,
        step: 60,
        buffer: 15,
        workingHours: morning,
        busy: [at("09:00", "10:00", "Anna"), at("10:00", "12:00", "Ben")],
      });
      expect(alternatives.map(({ conflicts }) => conflicts.flatMap(({ who }) => who))).toEqual([
        ["Ben"],
        ["Anna", "Ben"],
        ["Anna", "Ben"],
      ]);
    });
  });

  describe("findFreeSlots of a recurring meeting", () => {
    const weekly = { range: monday, duration: 60, step: 60, workingHours: morning, repeat: { count: 3 } };

    it("finds the times free at every meeting", () => {
      const result = findFreeSlots(berlin, {
        ...weekly,
        busy: [
          { start: "2026-12-14T09:00", end: "2026-12-14T10:00" },
          { start: "2026-12-21T10:30", end: "2026-12-21T11:00" },
          // after the last meeting
          { start: "2026-12-28T11:00", end: "2026-12-28T12:00" },
        ],
      });
      expect(result.slots.map(({ start }) => start)).toEqual(["2026-12-07T11:00:00+01:00"]);
      expect(result.rrule).toBe("FREQ=WEEKLY;COUNT=3");
      expect(result.windows).toEqual([]);
    });

    it("skips the weeks between, and counts recurring busy time", () => {
      const result = findFreeSlots(berlin, {
        ...weekly,
        repeat: { count: 3, everyWeeks: 2 },
        busy: [
          { start: "2026-12-14T09:00", end: "2026-12-14T12:00" },
          { start: "2027-01-04T09:00", end: "2027-01-04T10:00", rrule: "FREQ=WEEKLY" },
        ],
      });
      expect(result.slots.map(({ start }) => start.slice(11, 16))).toEqual(["10:00", "11:00"]);
      expect(result.rrule).toBe("FREQ=WEEKLY;INTERVAL=2;COUNT=3");
    });

    it("offers the times most of the meetings are free at, and tells the others", () => {
      const { slots, alternatives } = findFreeSlots(berlin, {
        ...weekly,
        workingHours: { start: "09:00", end: "11:00" },
        busy: [
          { start: "2026-12-07T09:00", end: "2026-12-07T10:00", who: ["Anna"] },
          { start: "2026-12-14T09:00", end: "2026-12-14T10:00", who: ["Anna"] },
          { start: "2026-12-21", end: "2026-12-22", allDay: true },
        ],
      });
      expect(slots).toEqual([]);
      expect(alternatives.map(({ start, conflicts }) => [start, conflicts.map((c) => [c.start, c.who])])).toEqual([
        ["2026-12-07T10:00:00+01:00", [["2026-12-21T10:00:00+01:00", []]]],
        [
          "2026-12-07T09:00:00+01:00",
          [
            ["2026-12-07T09:00:00+01:00", ["Anna"]],
            ["2026-12-14T09:00:00+01:00", ["Anna"]],
            ["2026-12-21T09:00:00+01:00", []],
          ],
        ],
      ]);
    });

    it("offers a meeting one person misses before one nobody can come to", () => {
      const { alternatives } = findFreeSlots(berlin, {
        ...weekly,
        repeat: { count: 2 },
        workingHours: { start: "09:00", end: "11:00" },
        busy: [
          { start: "2026-12-14T09:00", end: "2026-12-14T10:00" },
          { start: "2026-12-14T10:00", end: "2026-12-14T11:00", who: ["Anna"] },
        ],
      });
      expect(alternatives.map(({ start }) => start.slice(11, 16))).toEqual(["10:00", "09:00"]);
    });

    it("keeps the time on the clock as the clocks change", () => {
      // Berlin's clocks go forward on Sunday 28 March 2027: 09:00 is an hour earlier in UTC after it
      const { slots, alternatives } = findFreeSlots(berlin, {
        range: { start: "2027-03-22T00:00", end: "2027-03-23T00:00" },
        duration: 60,
        step: 60,
        workingHours: { start: "09:00", end: "11:00" },
        repeat: { count: 2 },
        busy: [{ start: "2027-03-29T09:00", end: "2027-03-29T10:00" }],
      });
      expect(slots.map(({ start }) => start)).toEqual(["2027-03-22T10:00:00+01:00"]);
      expect(alternatives).toEqual([]);

      // and on the days they change, in the night
      const night = findFreeSlots(berlin, {
        range: { start: "2027-03-21T00:00", end: "2027-03-21T06:00" },
        duration: 60,
        step: 60,
        repeat: { count: 2 },
        busy: [{ start: "2027-03-28T04:00", end: "2027-03-28T05:00" }],
      });
      expect(night.slots.map(({ start }) => start.slice(11, 13))).toEqual(["00", "01", "02", "03", "05"]);
    });

    it("looks for the first meeting in a month at most", () => {
      const call = () => findFreeSlots(berlin, { ...weekly, range: { start: "2026-12-01", end: "2027-03-01" } });
      expect(call).toThrow(AgentToolError);
      expect(call).toThrow(/repeat/);
    });

    it("checks a month of times against half a year of meetings", () => {
      const { alternatives } = findFreeSlots(berlin, {
        range: { start: "2026-12-01T00:00", end: "2027-01-05T00:00" },
        duration: 5,
        step: 5,
        repeat: { count: INPUT_LIMITS.repeats },
        busy: ["Anna", "Ben", "Clara"].map((name) => ({
          start: "2026-12-01T00:00",
          end: "2026-12-02T00:00",
          rrule: "FREQ=DAILY",
          who: [name],
        })),
      });
      expect(alternatives.map(({ conflicts }) => conflicts.length)).toEqual(Array(5).fill(INPUT_LIMITS.repeats));
    });
  });
});
