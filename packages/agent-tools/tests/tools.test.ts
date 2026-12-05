import { TemporalAdapter } from "@weekwise/adapter-temporal";
import { AgentToolError, agentTools, runAgentTool, type AdapterFactory } from "@weekwise/agent-tools";

const factory: AdapterFactory<Temporal.ZonedDateTime> = ({ timeZone, locale }) =>
  new TemporalAdapter({ timeZone, locale });

describe("agentTools", () => {
  it("defines every tool with a JSON Schema object", () => {
    expect(agentTools.map((tool) => tool.name)).toEqual(["find_free_slots", "detect_conflicts", "resolve_datetime"]);
    for (const tool of agentTools) {
      expect(tool.inputSchema).toMatchObject({ type: "object", additionalProperties: false });
      expect(tool.inputSchema).not.toHaveProperty("$schema");
      expect(tool.inputSchema).toHaveProperty("properties.timeZone");
      expect(tool.description.length).toBeGreaterThan(50);
    }
  });

  it("makes fields with defaults optional", () => {
    const slots = agentTools.find((tool) => tool.name === "find_free_slots");
    expect(slots?.inputSchema.required).toEqual(["range", "duration"]);
  });
});

describe("runAgentTool", () => {
  it("runs a call in the time zone it names", () => {
    const result = runAgentTool(
      "resolve_datetime",
      { now: "2026-12-04T10:00:00Z", weekday: 1, time: "09:00", timeZone: "Asia/Tokyo" },
      factory
    );
    expect(result).toMatchObject({ iso: "2026-12-07T09:00:00+09:00", timeZone: "Asia/Tokyo" });
  });

  it("rejects unknown tools, invalid input and unknown zones with a message for the model", () => {
    expect(() => runAgentTool("book_room", {}, factory)).toThrow(/Unknown tool "book_room"/);
    expect(() => runAgentTool("find_free_slots", { range: {}, duration: "1h" }, factory)).toThrow(AgentToolError);
    expect(() => runAgentTool("find_free_slots", { range: {}, duration: "1h" }, factory)).toThrow(/duration/);
    expect(() => runAgentTool("detect_conflicts", { events: [], extra: 1 }, factory)).toThrow(/extra/);
    expect(() => runAgentTool("detect_conflicts", { events: [], timeZone: "Mars/Olympus" }, factory)).toThrow(
      /Cannot work in time zone "Mars\/Olympus"/
    );
  });
});
