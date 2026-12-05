# @weekwise/mcp

An [MCP](https://modelcontextprotocol.io) server that gives AI assistants exact calendar
arithmetic: free slots, conflicts and dates like "next Friday at 3 pm" in any time zone. The
tools come from [`@weekwise/agent-tools`](https://github.com/ivp-dev/weekwise/tree/main/packages/agent-tools); this package runs them over stdio
with the Temporal adapter.

Needs Node.js 26 or later (built-in `Temporal`).

## Claude Code

```bash
claude mcp add weekwise -- npx -y @weekwise/mcp --time-zone Europe/Berlin
```

## Claude Desktop and other clients

```json
{
  "mcpServers": {
    "weekwise": {
      "command": "npx",
      "args": ["-y", "@weekwise/mcp", "--time-zone", "Europe/Berlin"]
    }
  }
}
```

## Options

| Option | Environment variable | |
| --- | --- | --- |
| `--time-zone` | `WEEKWISE_TIME_ZONE` | IANA time zone of calls that name none. Defaults to the system's. |
| `--locale` | `WEEKWISE_LOCALE` | BCP 47 locale of the labels in results. Defaults to `en-GB`. |

A model can also pass `timeZone` and `locale` in each call.

## Tools

| Tool | |
| --- | --- |
| `find_free_slots` | Times a meeting fits around everyone's busy time, optionally within working hours. |
| `detect_conflicts` | Every pair of overlapping events, with the overlap. |
| `resolve_datetime` | An exact ISO date-time from a relative or partial date. |

All are read-only and work offline: no calendar account is connected. The assistant passes
in the events it already has, e.g. from a calendar connector.

## In your own server

```ts
import { createWeekwiseMcpServer } from "@weekwise/mcp";

const server = createWeekwiseMcpServer({ timeZone: "Europe/Berlin" });
await server.connect(transport);
```
