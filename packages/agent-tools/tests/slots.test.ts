import { AgentToolError, findFreeSlots } from "@weekwise/agent-tools";

import { describeEachAdapter } from "./adapters";

// Monday 7 December 2026
const monday = { start: "2026-12-07T00:00", end: "2026-12-08T00:00" };
const workday = { start: "09:00", end: "18:00" };

describeEachAdapter((create) => {
  const berlin = create({ timeZone: "Europe/Berlin" });

  describe("findFreeSlots", () => {
    it("fits meetings around busy time within working hours", () => {
      const result = findFreeSlots(berlin, {
        range: monday,
        duration: 60,
        workingHours: workday,
        busy: [{ start: "2026-12-07T10:00", end: "2026-12-07T11:00" }],
        limit: 4,
      });

      expect(result.timeZone).toBe("Europe/Berlin");
      expect(result.slots.map((slot) => slot.start)).toEqual([
        "2026-12-07T09:00:00+01:00",
        "2026-12-07T11:00:00+01:00",
        "2026-12-07T11:30:00+01:00",
        "2026-12-07T12:00:00+01:00",
      ]);
      expect(result.slots[0]?.end).toBe("2026-12-07T10:00:00+01:00");
      expect(result.truncated).toBe(true);
      expect(result.windows.map((window) => [window.start, window.end])).toEqual([
        ["2026-12-07T09:00:00+01:00", "2026-12-07T10:00:00+01:00"],
        ["2026-12-07T11:00:00+01:00", "2026-12-07T18:00:00+01:00"],
      ]);
    });

    it("merges overlapping busy time of several people and keeps a buffer around it", () => {
      const result = findFreeSlots(berlin, {
        range: monday,
        duration: 30,
        workingHours: { start: "09:00", end: "12:00" },
        busy: [
          { start: "2026-12-07T09:00", end: "2026-12-07T10:00", id: "anna" },
          { start: "2026-12-07T09:30", end: "2026-12-07T10:30", id: "ben" },
        ],
        buffer: 15,
      });
      expect(result.windows.map((window) => window.start)).toEqual(["2026-12-07T10:45:00+01:00"]);
      // 10:45 is not on the 30-minute grid
      expect(result.slots.map((slot) => slot.start)).toEqual([
        "2026-12-07T11:00:00+01:00",
        "2026-12-07T11:30:00+01:00",
      ]);
    });

    it("reads busy time given in another offset as that instant", () => {
      const result = findFreeSlots(berlin, {
        range: monday,
        duration: 60,
        workingHours: { start: "09:00", end: "11:00" },
        // 09:00–10:00 in Berlin
        busy: [{ start: "2026-12-07T08:00:00Z", end: "2026-12-07T09:00:00Z" }],
      });
      expect(result.slots.map((slot) => slot.start)).toEqual(["2026-12-07T10:00:00+01:00"]);
    });

    it("skips days outside the working days", () => {
      const result = findFreeSlots(berlin, {
        // Friday to Monday
        range: { start: "2026-12-04T00:00", end: "2026-12-08T00:00" },
        duration: 480,
        workingHours: { start: "09:00", end: "17:00" },
      });
      expect(result.slots.map((slot) => slot.start)).toEqual([
        "2026-12-04T09:00:00+01:00",
        "2026-12-07T09:00:00+01:00",
      ]);
    });

    it("keeps whole free nights as one window without working hours", () => {
      const result = findFreeSlots(berlin, {
        range: { start: "2026-12-07T20:00", end: "2026-12-08T08:00" },
        duration: 600,
      });
      expect(result.windows.map((window) => [window.start, window.end])).toEqual([
        ["2026-12-07T20:00:00+01:00", "2026-12-08T08:00:00+01:00"],
      ]);
      expect(result.slots).toHaveLength(5);
    });

    it("counts real time across the switch to summer time", () => {
      // Sunday 28 March 2027: clocks go from 02:00 to 03:00 in Berlin
      const result = findFreeSlots(berlin, {
        range: { start: "2027-03-28T00:00", end: "2027-03-29T00:00" },
        duration: 60,
        step: 60,
        workingHours: { start: "01:00", end: "05:00", days: [0] },
      });
      expect(result.slots.map((slot) => [slot.start, slot.end])).toEqual([
        ["2027-03-28T01:00:00+01:00", "2027-03-28T03:00:00+02:00"],
        ["2027-03-28T03:00:00+02:00", "2027-03-28T04:00:00+02:00"],
        ["2027-03-28T04:00:00+02:00", "2027-03-28T05:00:00+02:00"],
      ]);
    });

    it("works in the zone of its adapter", () => {
      const newYork = create({ timeZone: "America/New_York" });
      const result = findFreeSlots(newYork, {
        range: monday,
        duration: 60,
        workingHours: workday,
        busy: [{ start: "2026-12-07T09:00", end: "2026-12-07T17:00" }],
      });
      expect(result.timeZone).toBe("America/New_York");
      expect(result.slots.map((slot) => slot.start)).toEqual(["2026-12-07T17:00:00-05:00"]);
    });

    it("keeps the days of all-day busy time free of slots, as days of the time zone", () => {
      const result = findFreeSlots(berlin, {
        range: { start: "2026-12-07T00:00", end: "2026-12-10T00:00" },
        duration: 60,
        workingHours: workday,
        // Monday and Tuesday off, as a calendar exports it: the end is the day after
        busy: [{ start: "2026-12-07", end: "2026-12-09", allDay: true, id: "holiday" }],
        limit: 1,
      });
      expect(result.slots[0]?.start).toBe("2026-12-09T09:00:00+01:00");
      expect(result.windows.map((window) => window.start)).toEqual(["2026-12-09T09:00:00+01:00"]);

      expect(() =>
        findFreeSlots(berlin, {
          range: monday,
          duration: 30,
          busy: [{ start: "2026-12-07", end: "2026-12-07", allDay: true }],
        })
      ).toThrow(/busy\[0\]: an all-day event ends on the day after its last day/);
    });

    it("explains invalid input", () => {
      expect(() => findFreeSlots(berlin, { range: { start: "tomorrow", end: "2026-12-08" }, duration: 30 })).toThrow(
        /range\.start: "tomorrow" is not an ISO 8601 date-time/
      );
      expect(() => findFreeSlots(berlin, { range: { start: monday.end, end: monday.start }, duration: 30 })).toThrow(
        AgentToolError
      );
      expect(() =>
        findFreeSlots(berlin, { range: monday, duration: 30, workingHours: { start: "18:00", end: "09:00" } })
      ).toThrow(/workingHours\.end must be later/);
    });
  });
});
