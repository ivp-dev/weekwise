import { createMcpHandler, type McpHttpHandler } from "@modelcontextprotocol/server";
import { assertZoneSettings } from "@weekwise/agent-tools";

import { createWeekwiseMcpServer, type WeekwiseMcpServerOptions } from "./server";

/**
 * The weekwise tools over Streamable HTTP, as a web-standard `{ fetch }` handler: for Cloudflare
 * Workers, Deno, Bun, or Node through `toNodeHandler` of `@modelcontextprotocol/node`.
 *
 * Stateless: every request gets a fresh server, so it scales out without sessions. A request
 * after `initialize` reaches a server that never saw the client's capabilities, so
 * `show_calendar` is offered to every client here, not only to those that render MCP Apps.
 */
export function createWeekwiseMcpHandler(options: WeekwiseMcpServerOptions = {}): McpHttpHandler {
  // a wrong default fails here, not in the first request
  assertZoneSettings(options);
  return createMcpHandler(() => createWeekwiseMcpServer(options));
}
