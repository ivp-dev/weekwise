import { detectConflicts, resolveDateTime } from "@weekwise/agent-tools";

import { describeEachAdapter } from "./adapters";

describeEachAdapter((create) => {
  const berlin = create({ timeZone: "Europe/Berlin", locale: "en-GB" });

  describe("detectConflicts", () => {
    it("reads all-day events as whole days of the time zone", () => {
      const { conflicts } = detectConflicts(berlin, {
        events: [
          { id: "holiday", start: "2026-12-24", end: "2026-12-25", allDay: true },
          // 23:30 on the 23rd in UTC is already the 24th in Berlin
          { id: "call", start: "2026-12-23T23:30:00Z", end: "2026-12-24T00:30:00Z" },
          { id: "dinner", start: "2026-12-23T19:00", end: "2026-12-23T21:00" },
        ],
      });
      expect(conflicts.map((conflict) => conflict.ids.concat(conflict.start, conflict.end))).toEqual([
        ["holiday", "call", "2026-12-24T00:30:00+01:00", "2026-12-24T01:30:00+01:00"],
      ]);
    });

    it("lists overlapping pairs with the overlap, and not events that only touch", () => {
      const { conflicts } = detectConflicts(berlin, {
        events: [
          { id: "standup", start: "2026-12-07T09:00", end: "2026-12-07T09:30" },
          { id: "review", start: "2026-12-07T09:30", end: "2026-12-07T11:00" },
          { id: "lunch", start: "2026-12-07T10:30", end: "2026-12-07T11:30" },
          { id: "call", start: "2026-12-07T09:45:00Z", end: "2026-12-07T10:00:00Z" },
        ],
      });
      // the call is at 10:45–11:00 in Berlin
      expect(conflicts.map((conflict) => [...conflict.ids, conflict.minutes])).toEqual([
        ["review", "lunch", 30],
        ["review", "call", 15],
        ["lunch", "call", 15],
      ]);
      expect(conflicts[1]).toEqual({
        ids: ["review", "call"],
        start: "2026-12-07T10:45:00+01:00",
        end: "2026-12-07T11:00:00+01:00",
        label: "07/12/2026, 10:45 - 11:00",
        minutes: 15,
      });
    });

    it("finds an event inside a long one", () => {
      const { conflicts } = detectConflicts(berlin, {
        events: [
          { id: "offsite", start: "2026-12-07T09:00", end: "2026-12-07T17:00" },
          { id: "a", start: "2026-12-07T10:00", end: "2026-12-07T10:30" },
          { id: "b", start: "2026-12-07T15:00", end: "2026-12-07T16:00" },
        ],
      });
      expect(conflicts.map((conflict) => conflict.ids)).toEqual([
        ["offsite", "a"],
        ["offsite", "b"],
      ]);
    });
  });

  describe("resolveDateTime", () => {
    // Friday 4 December 2026, 10:00 in Berlin
    const now = "2026-12-04T10:00";

    it("resolves the next weekday at a time", () => {
      const result = resolveDateTime(berlin, { now, weekday: 5, time: "15:00" });
      expect(result).toEqual({
        timeZone: "Europe/Berlin",
        iso: "2026-12-11T15:00:00+01:00",
        utc: "2026-12-11T14:00:00.000Z",
        date: "2026-12-11",
        time: "15:00",
        weekday: 5,
        label: expect.stringMatching(/Friday.*11 December 2026.*15:00/),
      });
    });

    it("counts today with includeToday", () => {
      expect(resolveDateTime(berlin, { now, weekday: 5, includeToday: true, time: "15:00" }).date).toBe("2026-12-04");
    });

    it("adds calendar units and keeps the time without `time`", () => {
      expect(resolveDateTime(berlin, { now, add: { weeks: 2 } }).iso).toBe("2026-12-18T10:00:00+01:00");
      expect(resolveDateTime(berlin, { now, add: { months: 1, days: -1 } }).date).toBe("2027-01-03");
    });

    it("keeps the wall-clock time across a change of offset", () => {
      const result = resolveDateTime(berlin, { date: "2027-03-26", add: { days: 3 }, time: "09:30" });
      expect(result.iso).toBe("2027-03-29T09:30:00+02:00");
    });

    it("moves to a weekday after the arithmetic, at midnight without a time", () => {
      // in two weeks, then the following Monday
      expect(resolveDateTime(berlin, { now, add: { weeks: 2 }, weekday: 1 }).iso).toBe("2026-12-21T00:00:00+01:00");
    });
  });
});
