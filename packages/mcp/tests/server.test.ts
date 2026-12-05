import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";

import { createWeekwiseMcpServer, type WeekwiseMcpServerOptions } from "../src";

async function connect(options?: WeekwiseMcpServerOptions) {
  const server = createWeekwiseMcpServer(options);
  const client = new Client({ name: "test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return client;
}

describe("weekwise MCP server", () => {
  it("lists the tools with their JSON Schema", async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      "find_free_slots",
      "detect_conflicts",
      "resolve_datetime",
      "show_calendar",
    ]);
    const slots = tools.find((tool) => tool.name === "find_free_slots");
    expect(slots?.inputSchema).toMatchObject({ type: "object", required: ["range", "duration"] });
    expect(slots?.annotations).toMatchObject({ readOnlyHint: true });
  });

  it("answers a call in the default time zone", async () => {
    const client = await connect({ timeZone: "Europe/Berlin" });
    const result = await client.callTool({
      name: "resolve_datetime",
      arguments: { now: "2026-12-04T10:00", weekday: 5, time: "15:00" },
    });
    expect(result.isError).toBe(false);
    expect(result.structuredContent).toMatchObject({ iso: "2026-12-11T15:00:00+01:00", timeZone: "Europe/Berlin" });
    expect(result.content).toEqual([
      { type: "text", text: expect.stringContaining('"iso": "2026-12-11T15:00:00+01:00"') },
    ]);
  });

  it("returns mistakes as tool errors the model can read", async () => {
    const client = await connect();
    const result = await client.callTool({
      name: "find_free_slots",
      arguments: { range: { start: "next week", end: "2026-12-08" }, duration: 30 },
    });
    expect(result.isError).toBe(true);
    expect(result.content).toEqual([{ type: "text", text: expect.stringContaining('range.start: "next week"') }]);
  });

  it("refuses an unknown default time zone at start", () => {
    expect(() => createWeekwiseMcpServer({ timeZone: "Mars/Olympus" })).toThrow(RangeError);
  });
});
