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
/**
 * Largest POST body read, in bytes: the tools' arguments, even at their limits, are far
 * smaller. A bigger one is answered 413 before it is parsed.
 */
export const MAX_REQUEST_BODY_SIZE = 1024 * 1024;

export function createWeekwiseMcpHandler(options: WeekwiseMcpServerOptions = {}): McpHttpHandler {
  // a wrong default fails here, not in the first request
  assertZoneSettings(options);
  return createMcpHandler(() => createWeekwiseMcpServer(options), { maxRequestBodySize: MAX_REQUEST_BODY_SIZE });
}
