import { AgentToolError, detectConflicts, findFreeSlots } from "@weekwise/agent-tools";

import { describeEachAdapter } from "./adapters";

// Monday 7 December 2026; the standup started on Monday 19 October, before Berlin's clocks went back
const monday = { start: "2026-12-07T00:00", end: "2026-12-08T00:00" };
const workday = { start: "09:00", end: "18:00" };
const standup = {
  id: "standup",
  start: "2026-10-19T09:00",
  end: "2026-10-19T09:30",
  rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
};

describeEachAdapter((create) => {
  const berlin = create({ timeZone: "Europe/Berlin" });

  describe("recurring busy time", () => {
    it("takes the occurrences in the range, at their wall-clock time across a daylight saving change", () => {
      const result = findFreeSlots(berlin, {
        range: monday,
        duration: 30,
        workingHours: workday,
        busy: [standup],
        limit: 1,
      });
      expect(result.slots[0]?.start).toBe("2026-12-07T09:30:00+01:00");
    });

    it("leaves out the excluded occurrences", () => {
      const result = findFreeSlots(berlin, {
        range: monday,
        duration: 30,
        workingHours: workday,
        busy: [{ ...standup, exclude: ["2026-12-07T09:00"] }],
        limit: 1,
      });
      expect(result.slots[0]?.start).toBe("2026-12-07T09:00:00+01:00");
    });

    it("excludes days of an all-day series", () => {
      // every Monday, but 14 December
      const result = findFreeSlots(berlin, {
        range: { start: "2026-12-07T00:00", end: "2026-12-15T00:00" },
        duration: 60,
        busy: [{ start: "2026-12-07", end: "2026-12-08", allDay: true, rrule: "FREQ=WEEKLY", exclude: ["2026-12-14"] }],
      });
      expect(result.windows.map(({ start, end }) => [start, end])).toEqual([
        ["2026-12-08T00:00:00+01:00", "2026-12-15T00:00:00+01:00"],
      ]);
    });

    it("says which part of a rule it cannot read", () => {
      const call = () =>
        findFreeSlots(berlin, {
          range: monday,
          duration: 30,
          busy: [{ ...standup, rrule: "FREQ=MONTHLY;BYSETPOS=-1" }],
        });
      expect(call).toThrow(AgentToolError);
      expect(call).toThrow(/busy\[0\]\.rrule: .*BYSETPOS/);
    });
  });

  describe("recurring events in detectConflicts", () => {
    it("checks a meeting against the occurrence of its day", () => {
      const result = detectConflicts(berlin, {
        events: [standup, { id: "review", start: "2026-12-09T09:15", end: "2026-12-09T10:00" }],
      });
      expect(result.conflicts).toEqual([
        expect.objectContaining({
          ids: ["standup", "review"],
          start: "2026-12-09T09:15:00+01:00",
          end: "2026-12-09T09:30:00+01:00",
          minutes: 15,
        }),
      ]);
    });

    it("checks recurring events against each other in a range", () => {
      const result = detectConflicts(berlin, {
        events: [standup, { id: "sync", start: "2026-10-20T09:00", end: "2026-10-20T10:00", rrule: "FREQ=WEEKLY" }],
        range: { start: "2026-12-07T00:00", end: "2026-12-21T00:00" },
      });
      // the Tuesdays of the two weeks
      expect(result.conflicts.map(({ start }) => start)).toEqual([
        "2026-12-08T09:00:00+01:00",
        "2026-12-15T09:00:00+01:00",
      ]);
    });

    it("asks for a range when every event recurs", () => {
      expect(() => detectConflicts(berlin, { events: [standup] })).toThrow(/range/);
    });
  });
});
