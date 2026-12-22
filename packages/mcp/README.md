# @weekwise/mcp

An [MCP](https://modelcontextprotocol.io) server that gives AI assistants exact calendar
arithmetic: free slots, conflicts and dates like "next Friday at 3 pm" in any time zone. The
tools come from [`@weekwise/agent-tools`](https://github.com/ivp-dev/weekwise/tree/main/packages/agent-tools); this package runs them over stdio
with the Temporal adapter.

Needs Node.js 22 or later: `Temporal` is built in from Node 26, and comes from
[`@weekwise/adapter-temporal/polyfill`](https://github.com/ivp-dev/weekwise/tree/main/packages/adapters/temporal) before.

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

## By URL

Clients that connect to MCP servers only by URL, such as claude.ai in the browser, can use the
hosted server: `https://mcp.weekwise.dev` (Streamable HTTP, no sign-in). It stores nothing;
with no `--time-zone`, the assistant passes the user's zone in each call, and UTC is the default. Each client IP may send 600 requests a minute; above that the server answers `429`.
It counts calls by method, tool, client program (such as `claude-ai`), whether the client declares MCP Apps, and status, to see how the
server is used; it records no IP address, no arguments and no events. See the
[privacy policy](https://weekwise.dev/privacy/) and the [terms of use](https://weekwise.dev/terms/).

## MCP Registry

`server.json` describes the server for the [MCP Registry](https://registry.modelcontextprotocol.io)
as `io.github.ivp-dev/weekwise`: the npm package and the hosted URL. The Release workflow publishes
it on every `v*` tag, once npm serves `@weekwise/mcp` of that version (the registry checks its
`mcpName`), logged in as the repository with GitHub OIDC; a version already in the registry is
skipped. By hand, with `brew install mcp-publisher`:

```bash
mcp-publisher login github
mcp-publisher publish   # in packages/mcp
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
| `find_free_slots` | Times a meeting fits around everyone's busy time, optionally within working hours. For a recurring meeting, times free every week; with no time for everyone, the best ones and who is busy. |
| `detect_conflicts` | Every pair of overlapping events, with the overlap. Events of different people do not conflict. |
| `resolve_datetime` | An exact ISO date-time from a relative or partial date. |
| `show_calendar` | An interactive calendar in the conversation, where the user picks a time or days, or looks at their events. |

All are read-only and work offline: no calendar account is connected. The assistant passes
in the events it already has, e.g. from a calendar connector.

## Picking a time in the chat

`show_calendar` is an [MCP App](https://modelcontextprotocol.io/docs/extensions/apps): in
clients that support them it renders a weekwise calendar inside the conversation, with the
user's events as busy time and the times the assistant proposes. The user drags, resizes or
draws a time and confirms it; the choice becomes their next message, with exact ISO times
in the calendar's zone. The month tab sums up each day (how many times are proposed, the
chosen one, when the user is busy), the year tab marks the days with proposed times, and a click
on a day in either opens it to pick a time:

> I choose 08/12/2026, 15:00 - 16:00 (2026-12-08T15:00:00+01:00 – 2026-12-08T16:00:00+01:00, Europe/Berlin).

The opening is in the calendar's language. Some clients, such as Claude Desktop, put the message
in the chat input for the user to send instead of sending it themselves.

To have the user pick whole days instead, for example when to hold a two-day offsite or which day
to take off, the assistant proposes days (`allDay: true`, `"YYYY-MM-DD"` with the end exclusive)
or passes `pick: "days"`. The days are bars in the row above the hours and in the month, where the
user moves or stretches them, draws their own, or double-clicks a day; the hours stay as they
are, to show what those days hold. The choice comes back as days, in the format they were passed
in:

> I choose Wed 9 December – Thu 10 December (all day: 2026-12-09 – 2026-12-11, the end exclusive; 2 days, Europe/Berlin).

With the events of several people or rooms, named in `who`, the day view has a column for each, so the
user sees who is free when; a proposed time is in every column, and the warning tells whose event it
overlaps.

To answer "what is on my calendar this week?" the assistant passes `pick: "none"`: the calendar only shows the
events, in every view and as a list, the agenda, with nothing to confirm and no message after.

Clients that declare their capabilities without MCP Apps are not offered `show_calendar` at all,
so the model proposes the times in text instead of waiting for a choice the user cannot make. Over
HTTP with the 2026-07-28 protocol every request carries the capabilities; with the 2025 protocol a
request after `initialize` reaches a fresh server that never saw them, so there `show_calendar` is
offered to every client.

| Input | |
| --- | --- |
| `events` | The user's events in the period, shown as busy time that cannot be moved. All-day ones (`allDay: true`, with days `"YYYY-MM-DD"`) are shown in a row above the hours. A recurring one is its first occurrence with `rrule` and `exclude`: it shows in every week the user opens. `who` names the people or rooms it is of. |
| `people` | The people or rooms the day view shows side by side, in this order; defaults to those the events name. |
| `proposals` | Times the assistant proposes, or days (`allDay: true`); the first starts selected. |
| `pick` | `"time"`, `"days"` for whole days, or `"none"` to only show the events; defaults to what the proposals are. |
| `title` | Heading above the calendar. |
| `view`, `date` | `"week"` or `"day"`, `"month"` when no time is picked, and `"agenda"` with `pick: "none"`, around a `"YYYY-MM-DD"` day. Defaults to the day with 2 to 12 people, unless days are picked, else the week. |
| `days` | Days in a row from `date` in place of the week, 2 to 14. |
| `hideDaysOff` | Leaves the days that are not in `workingDays` out, Monday–Friday by default. |
| `hours` | Visible hours, `{ from: 7, to: 21 }` by default: times stay within them. With `pick: "none"` the day opens at them. |
| `workingDays` | Days the user can pick, `0` = Sunday … `6` = Saturday; the others are disabled. |
| `timeStep` | Minutes the times snap to, 15 by default. |
| `timeZone`, `locale` | The zone of the times and the language of the calendar. |

To try the view without a client, `pnpm dev:host` serves it in a minimal host page.

## In your own server

```ts
import { createWeekwiseMcpServer } from "@weekwise/mcp";

const server = createWeekwiseMcpServer({ timeZone: "Europe/Berlin" });
await server.connect(transport);
```

Over HTTP, `createWeekwiseMcpHandler` gives a stateless web-standard handler, `{ fetch }`, for
Cloudflare Workers, Deno or Bun (in Node, wrap it with `toNodeHandler` of `@modelcontextprotocol/node`):

```ts
import { createWeekwiseMcpHandler } from "@weekwise/mcp";

const handler = createWeekwiseMcpHandler();
export default { fetch: (request: Request) => handler.fetch(request) };
```

`src/worker.ts` is the Worker behind mcp.weekwise.dev: `pnpm dev:worker` runs it locally with
wrangler, `pnpm build:worker` bundles it.
