# @weekwise/agent-tools

Calendar tools for AI agents. Language models get dates wrong: time zones, daylight saving,
"next Friday", overlapping calendars. These tools give exact answers instead, through any
weekwise [date adapter](https://weekwise.dev/guides/date-adapters/).

| Tool | |
| --- | --- |
| `find_free_slots` | Times a meeting of a given length fits around everyone's busy time, optionally within working hours. For a recurring meeting, times free every week; with no time for everyone, the best ones and who is busy. |
| `detect_conflicts` | Every pair of events that overlap, with the overlapping period. Events of different people do not conflict. |
| `resolve_datetime` | An exact ISO date-time from the parts of a request: a date or now, `+2 weeks`, the next Friday, at 15:00. |

Every result has ISO 8601 times with the offset of the time zone (`2026-12-11T15:00:00+01:00`)
and a `label` to show people.

```bash
npm install @weekwise/agent-tools @weekwise/adapter-temporal
```

For an MCP server that is ready to run, see [`@weekwise/mcp`](https://github.com/ivp-dev/weekwise/tree/main/packages/mcp).

## As tools for a model

`agentTools` holds a definition per tool, with a JSON Schema (draft 2020-12) of its input.
`runAgentTool` runs a call the model made: the input's `timeZone` and `locale` go to your
adapter factory, so use an adapter that supports time zones (Temporal or Luxon).

```ts
import Anthropic from "@anthropic-ai/sdk";
import { TemporalAdapter } from "@weekwise/adapter-temporal";
import { AgentToolError, agentTools, runAgentTool, type ZoneSettings } from "@weekwise/agent-tools";

const tools = agentTools.map(({ name, description, inputSchema }) => ({ name, description, input_schema: inputSchema }));
const createAdapter = ({ timeZone, locale }: ZoneSettings) => new TemporalAdapter({ timeZone: timeZone ?? "Europe/Berlin", locale });

// for each tool_use block of a response
function toolResult(block: Anthropic.ToolUseBlock): Anthropic.ToolResultBlockParam {
  try {
    const result = runAgentTool(block.name, block.input, createAdapter);
    return { type: "tool_result", tool_use_id: block.id, content: JSON.stringify(result) };
  } catch (error) {
    // input the model got wrong: it reads the message and corrects the call
    if (!(error instanceof AgentToolError)) throw error;
    return { type: "tool_result", tool_use_id: block.id, content: error.message, is_error: true };
  }
}
```

Other providers take the same `name`, `description` and JSON Schema under their own field names.

## As functions

```ts
import { TemporalAdapter } from "@weekwise/adapter-temporal";
import { findFreeSlots } from "@weekwise/agent-tools";

const { slots } = findFreeSlots(new TemporalAdapter({ timeZone: "Europe/Berlin" }), {
  range: { start: "2026-12-07T00:00", end: "2026-12-12T00:00" },
  duration: 45,
  workingHours: { start: "09:00", end: "18:00" },
  busy: [{ start: "2026-12-07T10:00", end: "2026-12-07T11:30" }],
  buffer: 10,
});
// slots[0] → { start: "2026-12-07T09:00:00+01:00", end: "2026-12-07T09:45:00+01:00", label: "07/12/2026, 09:00 - 09:45" }
```

Times with an offset or `Z` are those instants; times without one are wall-clock times in the
adapter's zone. Working hours and days follow the zone's wall clock, so a working day on which
the clocks change still runs 09:00–18:00. Invalid input throws an `AgentToolError` that says
what to fix.

An all-day event, such as a holiday or a trip, is passed with `allDay: true` and its days as a
calendar exports them: `{ start: "2026-12-24", end: "2026-12-26", allDay: true }` is two days, the
end exclusive. The days are read as midnights in the time zone. Leave out all-day events that take
no one's time, such as birthdays.

A recurring event is one item: its first occurrence, with `rrule`, the RRULE of iCalendar as
Google Calendar and Outlook store it, and `exclude`, the starts of cancelled occurrences
(EXDATE): `{ start: "2026-12-07T09:00", end: "2026-12-07T09:15", rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" }`.
`find_free_slots` and `detect_conflicts` count each occurrence in the range they check;
`detect_conflicts` takes a `range` for that, or checks the period of the events that do not
recur. RRULE parts the tools cannot read, such as `BYHOUR`, are an error that names them.

## Several people

Say whose time an event takes in `who`: names of people, rooms or equipment, spelled the same way in
every event. `detect_conflicts` then pairs only events with someone in common, and tells who. An event
without `who` may be anyone's: it conflicts with every other.

When no time suits everyone, `find_free_slots` returns `alternatives`: the times the fewest are busy at,
with who is.

```ts
findFreeSlots(adapter, {
  range: { start: "2026-12-07T09:00", end: "2026-12-07T11:00" },
  duration: 60,
  step: 60,
  busy: [
    { start: "2026-12-07T09:00", end: "2026-12-07T11:00", who: ["Anna"] },
    { start: "2026-12-07T09:00", end: "2026-12-07T10:00", who: ["Ben"] },
  ],
}).alternatives[0];
// → { start: "2026-12-07T10:00:00+01:00", …, conflicts: [{ start: "2026-12-07T10:00:00+01:00", …, who: ["Anna"] }] }
```

## A meeting every week

With `repeat: { count: 8 }` the slots are free at each of the eight weekly meetings, `everyWeeks: 2` for
every other week. `range` is where the first may be, up to 35 days, and `busy` the busy time of all the weeks. The
result has the `rrule` to create the event with. When no time is free every week, the `alternatives` are those
with the fewest meetings on busy time; `conflicts` lists which.
