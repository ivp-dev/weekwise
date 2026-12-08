import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

import { createWeekwiseMcpHandler } from "../src";
import { MAX_REQUEST_BODY_SIZE } from "../src/http";
import { CALENDAR_VIEW_URI } from "../src/calendar/tool";
import { describeCalls } from "../src/usage";
import worker from "../src/worker";

/** A client talking to `fetch` over Streamable HTTP, as a remote MCP client would. */
async function connect(fetch: (request: Request) => Promise<Response>) {
  const transport = new StreamableHTTPClientTransport(new URL("https://mcp.weekwise.test/"), {
    fetch: (url, init) => fetch(new Request(url, init)),
  });
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(transport);
  return client;
}

describe("weekwise MCP over HTTP", () => {
  it("serves the tools statelessly, show_calendar included", async () => {
    const handler = createWeekwiseMcpHandler({ timeZone: "Europe/Berlin" });
    const client = await connect(handler.fetch);
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      "find_free_slots",
      "detect_conflicts",
      "resolve_datetime",
      "show_calendar",
    ]);
    const result = await client.callTool({
      name: "resolve_datetime",
      arguments: { now: "2026-12-04T10:00", weekday: 5, time: "15:00" },
    });
    expect(result.structuredContent).toMatchObject({ iso: "2026-12-11T15:00:00+01:00" });
  });

  it("leaves show_calendar out on the 2026-07-28 protocol for a client without MCP Apps", async () => {
    const handler = createWeekwiseMcpHandler();
    const call = async (method: string, capabilities: object, params: Record<string, unknown> = {}) => {
      const name = typeof params.name === "string" ? params.name : typeof params.uri === "string" ? params.uri : "";
      const response = await handler.fetch(
        new Request("https://mcp.weekwise.test/", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
            "mcp-protocol-version": "2026-07-28",
            "mcp-method": method,
            ...(name ? { "mcp-name": name } : {}),
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method,
            params: {
              ...params,
              _meta: {
                "io.modelcontextprotocol/protocolVersion": "2026-07-28",
                "io.modelcontextprotocol/clientCapabilities": capabilities,
                "io.modelcontextprotocol/clientInfo": { name: "test", version: "1.0.0" },
              },
            },
          }),
        })
      );
      return (await response.json()) as {
        result?: { tools?: { name: string }[]; resources?: unknown[]; contents?: unknown[] };
        error?: { message: string };
      };
    };
    const apps = { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } };

    const tools = async (capabilities: object) =>
      (await call("tools/list", capabilities)).result?.tools?.map((tool) => tool.name);
    expect(await tools(apps)).toContain("show_calendar");
    expect(await tools({})).toEqual(["find_free_slots", "detect_conflicts", "resolve_datetime"]);

    expect((await call("resources/list", apps)).result?.resources).toHaveLength(1);
    expect((await call("resources/list", {})).result?.resources).toEqual([]);
    expect((await call("resources/read", apps, { uri: CALENDAR_VIEW_URI })).result?.contents).toHaveLength(1);
    expect((await call("resources/read", {}, { uri: CALENDAR_VIEW_URI })).error?.message).toContain("disabled");
    expect((await call("tools/call", {}, { name: "show_calendar", arguments: {} })).error?.message).toContain(
      "disabled"
    );
  });

  it("rejects a wrong default time zone at once", () => {
    expect(() => createWeekwiseMcpHandler({ timeZone: "Mars/Olympus" })).toThrow("Invalid time zone");
  });
});

describe("mcp.weekwise.dev worker", () => {
  it("serves MCP at the root, with CORS", async () => {
    const client = await connect(worker.fetch);
    const { contents } = await client.readResource({ uri: CALENDAR_VIEW_URI });
    expect(contents[0]).toMatchObject({ mimeType: "text/html;profile=mcp-app" });
    expect(client.getServerVersion()?.icons?.[0]).toMatchObject({ src: "https://weekwise.dev/apple-touch-icon.png" });

    const favicon = await worker.fetch(new Request("https://mcp.weekwise.test/favicon.ico"));
    expect(favicon.status).toBe(301);
    expect(favicon.headers.get("location")).toBe("https://weekwise.dev/favicon.svg");

    const preflight = await worker.fetch(new Request("https://mcp.weekwise.test/", { method: "OPTIONS" }));
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-headers")).toContain("mcp-protocol-version");
  });

  it("sends a browser to the guide and answers 404 on other paths", async () => {
    const page = await worker.fetch(
      new Request("https://mcp.weekwise.test/", { headers: { accept: "text/html,application/xhtml+xml,*/*;q=0.8" } })
    );
    expect(page.status).toBe(302);
    expect(page.headers.get("location")).toBe("https://weekwise.dev/guides/ai-agents/");
    // an MCP client's GET is for the server's event stream, not the guide
    const stream = await worker.fetch(
      new Request("https://mcp.weekwise.test/", { headers: { accept: "text/event-stream" } })
    );
    expect(stream.status).not.toBe(302);
    expect((await worker.fetch(new Request("https://mcp.weekwise.test/mcp"))).status).toBe(404);
  });
});

describe("mcp.weekwise.dev rate limit", () => {
  const request = (ip?: string) =>
    new Request("https://mcp.weekwise.test/", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(ip ? { "cf-connecting-ip": ip } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });

  /** A limiter that lets `allowed` requests through per key. */
  function limiter(allowed: number) {
    const counts = new Map<string, number>();
    const limit = vi.fn(async ({ key }: { key: string }) => {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return { success: (counts.get(key) ?? 0) <= allowed };
    });
    return { limit };
  }

  it("answers 429 with a JSON-RPC error and Retry-After over the limit of an IP", async () => {
    const env = { MCP_RATE_LIMIT: limiter(1) };
    expect((await worker.fetch(request("203.0.113.1"), env)).status).not.toBe(429);

    const limited = await worker.fetch(request("203.0.113.1"), env);
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("60");
    expect(limited.headers.get("access-control-allow-origin")).toBe("*");
    expect(await limited.json()).toMatchObject({ jsonrpc: "2.0", error: { code: -32000 } });

    // another IP has its own count
    expect((await worker.fetch(request("203.0.113.2"), env)).status).not.toBe(429);
    expect(env.MCP_RATE_LIMIT.limit).toHaveBeenCalledWith({ key: "203.0.113.1" });
  });

  it("limits nothing without the binding or the client IP", async () => {
    expect((await worker.fetch(request("203.0.113.1"))).status).not.toBe(429);
    const env = { MCP_RATE_LIMIT: limiter(0) };
    expect((await worker.fetch(request(), env)).status).not.toBe(429);
    expect(env.MCP_RATE_LIMIT.limit).not.toHaveBeenCalled();
  });
});

describe("mcp.weekwise.dev usage counts", () => {
  function dataset() {
    return { writeDataPoint: vi.fn() };
  }

  it("counts the method, tool, client and status of each call, nothing about the person", async () => {
    const env = { MCP_USAGE: dataset() };
    const client = await connect((request) =>
      worker.fetch(
        new Request(request, {
          headers: { ...Object.fromEntries(request.headers), "cf-connecting-ip": "203.0.113.1" },
        }),
        env
      )
    );
    await client.callTool({
      name: "resolve_datetime",
      arguments: { now: "2026-12-04T10:00", weekday: 5, time: "15:00" },
    });

    const points = env.MCP_USAGE.writeDataPoint.mock.calls.map(([point]) => point);
    expect(points[0]).toMatchObject({ blobs: ["initialize", "", "test", "200", "no"], indexes: ["initialize"] });
    expect(points.at(-1)).toMatchObject({ blobs: ["tools/call", "resolve_datetime", "", "200", ""] });
    expect(points.at(-1)).not.toHaveProperty("doubles");
    expect(JSON.stringify(points)).not.toContain("203.0.113.1");
    expect(JSON.stringify(points)).not.toContain("2026-12-04");
  });

  it("reads the client of a 2026-07-28 request from its envelope, and a batch call by call", () => {
    expect(
      describeCalls([
        {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "show_calendar",
            _meta: { "io.modelcontextprotocol/clientInfo": { name: "claude-ai", version: "1" } },
          },
        },
        { jsonrpc: "2.0", method: "notifications/initialized" },
        { jsonrpc: "2.0", id: 2, result: {} },
      ])
    ).toEqual([
      { method: "tools/call", tool: "show_calendar", client: "claude-ai" },
      { method: "notifications/initialized", tool: undefined, client: undefined },
    ]);
    expect(describeCalls({ method: "tools/call", params: { name: "x\n<script>".repeat(20) } })[0]?.tool).toHaveLength(
      64
    );
    expect(describeCalls("nonsense")).toEqual([]);

    const ui = (mimeTypes: string[]) => ({ extensions: { "io.modelcontextprotocol/ui": { mimeTypes } } });
    expect(
      describeCalls([
        {
          method: "tools/list",
          params: { _meta: { "io.modelcontextprotocol/clientCapabilities": ui(["text/html;profile=mcp-app"]) } },
        },
        { method: "initialize", params: { capabilities: ui(["text/plain"]), clientInfo: { name: "c" } } },
        { method: "tools/list", params: { _meta: { "io.modelcontextprotocol/clientCapabilities": {} } } },
        { method: "tools/list" },
      ]).map((call) => call.apps)
    ).toEqual(["yes", "other", "no", undefined]);
  });

  it("counts a request refused by the rate limit without reading it, and nothing for a body that is not JSON", async () => {
    const env = { MCP_USAGE: dataset(), MCP_RATE_LIMIT: { limit: async () => ({ success: false }) } };
    const ping = new Request("https://mcp.weekwise.test/", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.1" },
      body: JSON.stringify([
        { jsonrpc: "2.0", id: 1, method: "ping" },
        { jsonrpc: "2.0", id: 2, method: "ping" },
      ]),
    });
    await worker.fetch(ping, env);
    expect(env.MCP_USAGE.writeDataPoint).toHaveBeenCalledOnce();
    expect(env.MCP_USAGE.writeDataPoint).toHaveBeenCalledWith(
      expect.objectContaining({ blobs: ["(rate limited)", "", "", "429", ""] })
    );
    expect(ping.bodyUsed).toBe(false);

    env.MCP_USAGE.writeDataPoint.mockClear();
    await worker.fetch(new Request("https://mcp.weekwise.test/", { method: "POST", body: "{" }), env);
    expect(env.MCP_USAGE.writeDataPoint).not.toHaveBeenCalled();
  });

  it("answers 413 to a body over the limit and does not parse it for the counts", async () => {
    const env = { MCP_USAGE: dataset() };
    const method = "tools/list";
    const padding = "x".repeat(MAX_REQUEST_BODY_SIZE);
    const response = await worker.fetch(
      new Request("https://mcp.weekwise.test/", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: { padding } }),
      }),
      env
    );
    expect(response.status).toBe(413);
    expect(env.MCP_USAGE.writeDataPoint).not.toHaveBeenCalledWith(
      expect.objectContaining({ blobs: expect.arrayContaining([method]) })
    );
  });

  it("counts nothing on a preview's workers.dev address", async () => {
    const env = { MCP_USAGE: dataset() };
    await worker.fetch(
      new Request("https://branch-weekwise-mcp.example.workers.dev/", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
      }),
      env
    );
    expect(env.MCP_USAGE.writeDataPoint).not.toHaveBeenCalled();
  });
});

describe("mcp.weekwise.dev for app directories", () => {
  it("serves OpenAI's domain challenge token when it is set, and 404 otherwise", async () => {
    const url = "https://mcp.weekwise.test/.well-known/openai-apps-challenge";
    const challenge = await worker.fetch(new Request(url), { OPENAI_APPS_CHALLENGE: "token-123\n" });
    expect(challenge.status).toBe(200);
    expect(await challenge.text()).toBe("token-123");
    expect((await worker.fetch(new Request(url))).status).toBe(404);
  });

  it("marks every tool read-only and not destructive, and the view self-contained", async () => {
    const client = await connect(worker.fetch);
    const { tools } = await client.listTools();
    for (const tool of tools) {
      expect(tool.annotations).toEqual({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
    }
    const { contents } = await client.readResource({ uri: CALENDAR_VIEW_URI });
    expect(contents[0]?._meta).toEqual({
      ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } },
    });
  });
});
