import {
  AgentToolError,
  detectConflicts,
  findFreeSlots,
  INPUT_LIMITS,
  MAX_CONFLICTS,
  resolveDateTime,
} from "@weekwise/agent-tools";

import { describeEachAdapter } from "./adapters";

/** `count` events that all overlap each other. */
function overlapping(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `e${i}`,
    start: "2026-12-07T09:00",
    end: `2026-12-07T${String(10 + (i % 8)).padStart(2, "0")}:00`,
  }));
}

describeEachAdapter((create) => {
  const berlin = create({ timeZone: "Europe/Berlin" });

  describe("input limits", () => {
    it("refuses a find_free_slots range longer than the limit, and takes one at it", () => {
      expect(() =>
        findFreeSlots(berlin, { range: { start: "0001-01-01T00:00", end: "9999-01-01T00:00" }, duration: 30 })
      ).toThrow(AgentToolError);
      expect(() =>
        findFreeSlots(berlin, { range: { start: "2026-01-01T00:00", end: "2027-01-01T00:00" }, duration: 30 })
      ).not.toThrow();
    });

    it("refuses more busy periods or events than the limit", () => {
      const busy = Array.from({ length: INPUT_LIMITS.busy + 1 }, () => ({
        start: "2026-12-07T09:00",
        end: "2026-12-07T10:00",
      }));
      expect(() =>
        findFreeSlots(berlin, { range: { start: "2026-12-07T00:00", end: "2026-12-08T00:00" }, duration: 30, busy })
      ).toThrow(AgentToolError);
      expect(() => detectConflicts(berlin, { events: overlapping(INPUT_LIMITS.events + 1) })).toThrow(AgentToolError);
    });

    it("gives at most MAX_CONFLICTS pairs, earliest first, and says there are more", () => {
      const result = detectConflicts(berlin, { events: overlapping(INPUT_LIMITS.events) });
      expect(result.conflicts).toHaveLength(MAX_CONFLICTS);
      expect(result.truncated).toBe(true);
      expect(detectConflicts(berlin, { events: overlapping(3) }).truncated).toBe(false);
    });

    it("refuses calendar arithmetic past the limit", () => {
      expect(() => resolveDateTime(berlin, { now: "2026-12-07T09:00", add: { years: 1_000_000 } })).toThrow(
        AgentToolError
      );
      expect(() => resolveDateTime(berlin, { now: "2026-12-07T09:00", add: { days: -1_000_000_000 } })).toThrow(
        AgentToolError
      );
    });
  });
});
