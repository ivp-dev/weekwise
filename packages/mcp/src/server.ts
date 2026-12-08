import "@weekwise/adapter-temporal/polyfill";
import { fromJsonSchema, McpServer } from "@modelcontextprotocol/server";
import { TemporalAdapter } from "@weekwise/adapter-temporal";
import { agentTools, assertZoneSettings, runAgentTool, type ZoneSettings } from "@weekwise/agent-tools";

import { agentToolErrorResult, passThroughValidator, READ_ONLY_TOOL, textResult } from "./tooling";
import { registerCalendarApp } from "./calendar/tool";

export interface WeekwiseMcpServerOptions {
  /** IANA time zone of calls that name none. Defaults to the runtime's zone. */
  timeZone?: string;
  /** BCP 47 locale of the labels of calls that name none. Defaults to "en-GB". */
  locale?: string;
}

/** The site's icon, which hosts show beside the server. */
export const ICON_URL = "https://weekwise.dev/favicon.svg";

/** An MCP server with the weekwise tools, working in the time zone of each call. */
export function createWeekwiseMcpServer(options: WeekwiseMcpServerOptions = {}): McpServer {
  // a wrong default fails at start, not in the middle of the first call
  assertZoneSettings(options);

  const server = new McpServer(
    {
      name: "weekwise",
      title: "weekwise calendar tools",
      version: WEEKWISE_MCP_VERSION,
      websiteUrl: "https://weekwise.dev",
      // the icon of weekwise.dev, which hosts show beside the server
      icons: [
        { src: "https://weekwise.dev/apple-touch-icon.png", mimeType: "image/png", sizes: ["180x180"] },
        { src: ICON_URL, mimeType: "image/svg+xml", sizes: ["any"] },
      ],
    },
    {
      instructions:
        "Exact calendar arithmetic. Use these tools instead of computing dates, free time or overlaps " +
        "yourself, and pass the user's IANA time zone in `timeZone` whenever you know it.",
    }
  );

  const createAdapter = (settings: ZoneSettings) =>
    new TemporalAdapter({ timeZone: settings.timeZone ?? options.timeZone, locale: settings.locale ?? options.locale });

  for (const tool of agentTools) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: fromJsonSchema(tool.inputSchema, passThroughValidator),
        annotations: READ_ONLY_TOOL,
      },
      (input) => {
        try {
          const result = runAgentTool(tool.name, input, createAdapter);
          return {
            ...textResult(JSON.stringify(result, null, 2)),
            structuredContent: result as Record<string, unknown>,
          };
        } catch (error) {
          return agentToolErrorResult(error);
        }
      }
    );
  }

  registerCalendarApp(server, options);

  return server;
}
