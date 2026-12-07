import "@weekwise/adapter-temporal/polyfill";
import { fromJsonSchema, McpServer, type CallToolResult, type jsonSchemaValidator } from "@modelcontextprotocol/server";
import { TemporalAdapter } from "@weekwise/adapter-temporal";
import { AgentToolError, agentTools, assertZoneSettings, runAgentTool, type ZoneSettings } from "@weekwise/agent-tools";

import { READ_ONLY_TOOL } from "./annotations";
import { registerCalendarApp } from "./calendar/tool";

export interface WeekwiseMcpServerOptions {
  /** IANA time zone of calls that name none. Defaults to the runtime's zone. */
  timeZone?: string;
  /** BCP 47 locale of the labels of calls that name none. Defaults to "en-GB". */
  locale?: string;
}

/**
 * Lets every input through: `runAgentTool` validates it, with messages written for the model,
 * while the JSON Schema is still what clients list.
 */
const passThroughValidator: jsonSchemaValidator = {
  getValidator: () => (input) => ({ valid: true, data: input as never, errorMessage: undefined }),
};

function textResult(text: string, isError = false): CallToolResult {
  return { content: [{ type: "text", text }], isError };
}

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
        { src: "https://weekwise.dev/favicon.svg", mimeType: "image/svg+xml", sizes: ["any"] },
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
          // a mistake in the call: the model reads why and corrects it
          if (error instanceof AgentToolError) return textResult(error.message, true);
          throw error;
        }
      }
    );
  }

  registerCalendarApp(server, options);

  return server;
}
