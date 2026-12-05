#!/usr/bin/env node
/**
 * `npx @weekwise/mcp`: the weekwise tools over stdio.
 *
 *   weekwise-mcp [--time-zone Europe/Berlin] [--locale de]
 *
 * The options set the defaults for calls that name no time zone or locale; the
 * WEEKWISE_TIME_ZONE and WEEKWISE_LOCALE environment variables do the same.
 */
import { parseArgs } from "node:util";

import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";

import { createWeekwiseMcpServer } from "./server";

const { values } = parseArgs({
  options: {
    "time-zone": { type: "string" },
    locale: { type: "string" },
  },
});

const server = createWeekwiseMcpServer({
  timeZone: values["time-zone"] ?? process.env.WEEKWISE_TIME_ZONE,
  locale: values.locale ?? process.env.WEEKWISE_LOCALE,
});

await server.connect(new StdioServerTransport());
