import { createMcpHandler, type McpHttpHandler } from "@modelcontextprotocol/server";
import { assertZoneSettings } from "@weekwise/agent-tools";

import { createWeekwiseMcpServer, type WeekwiseMcpServerOptions } from "./server";

/**
 * The weekwise tools over Streamable HTTP, as a web-standard `{ fetch }` handler: for Cloudflare
 * Workers, Deno, Bun, or Node through `toNodeHandler` of `@modelcontextprotocol/node`.
 *
 * Stateless: every request gets a fresh server, so it scales out without sessions. On the
 * 2026-07-28 protocol each request carries the client's capabilities, so `show_calendar` is
 * left out for a client without MCP Apps; on the 2025 protocol a request after `initialize`
 * reaches a server that never saw them, so there it is offered to every client.
 */
export function createWeekwiseMcpHandler(options: WeekwiseMcpServerOptions = {}): McpHttpHandler {
  // a wrong default fails here, not in the first request
  assertZoneSettings(options);
  return createMcpHandler(() => createWeekwiseMcpServer(options));
}
