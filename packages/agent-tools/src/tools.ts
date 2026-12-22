/**
 * The functions as tools for a language model: definitions with a JSON Schema each, for any
 * provider or MCP, and {@link runAgentTool} to run a call the model made.
 */
import type { DateAdapter } from "@weekwise/core";
import { z } from "zod";

import { detectConflicts } from "./conflicts";
import { AgentToolError } from "./iso";
import { resolveDateTime } from "./resolve";
import { detectConflictsInput, findFreeSlotsInput, resolveDateTimeInput, zoneSettings } from "./schemas";
import { findFreeSlots } from "./slots";
import { parseInput } from "./validate";

/** What chooses the adapter of a call: the tool input's `timeZone` and `locale`. */
export interface ZoneSettings {
  timeZone?: string;
  locale?: string;
}

/**
 * Makes the adapter a call works with. It must honor `timeZone`: use an adapter with time zone
 * support, e.g. `({ timeZone, locale }) => new TemporalAdapter({ timeZone, locale })`.
 */
export type AdapterFactory<TDate> = (settings: ZoneSettings) => DateAdapter<TDate>;

const tools = {
  find_free_slots: {
    title: "Find free slots",
    description:
      "Finds times when a meeting of a given length fits around everyone's busy time, optionally only " +
      "within working hours. Use it instead of working out free time yourself: it handles time zones, " +
      "daylight saving and overlapping calendars exactly. Pass the busy periods of all participants " +
      "in one list, with `who` each is of; a recurring event is one item with its `rrule`, not each " +
      "occurrence. For a recurring meeting pass `repeat`. Returns meeting-length `slots` (earliest first) and " +
      "whole free `windows`. When no slot suits everyone, `alternatives` are the times the fewest are busy at, " +
      "or the fewest of the recurring meetings fall on busy time, with who is busy when: offer those.",
    schema: findFreeSlotsInput.extend(zoneSettings),
    run: findFreeSlots,
  },
  detect_conflicts: {
    title: "Detect conflicts",
    description:
      "Finds every pair of events that overlap in time, with the overlapping period. Use it before " +
      "proposing or saving a change to a schedule. Events that only touch (one ends as the next starts) " +
      "do not conflict, nor do events with no one in common in `who`. A recurring event is one item with its `rrule`: its occurrences in `range`, or in " +
      "the period the other events take, are checked. Gives the first 500 pairs by start of the overlap; " +
      "`truncated` says there are more.",
    schema: detectConflictsInput.extend(zoneSettings),
    run: detectConflicts,
  },
  resolve_datetime: {
    title: "Resolve a date-time",
    description:
      'Turns a relative or partial date the user gave ("next Friday at 3 pm", "in two weeks", ' +
      '"the 12th at 9:30") into an exact ISO 8601 date-time in a time zone. Read the request into ' +
      "the structured fields (`date`, `add`, `weekday`, `time`) and let this tool do the calendar " +
      "arithmetic; show the user the returned `label` to confirm when the request was ambiguous.",
    schema: resolveDateTimeInput.extend(zoneSettings),
    run: resolveDateTime,
  },
} as const;

export type AgentToolName = keyof typeof tools;

export interface AgentToolDefinition {
  name: AgentToolName;
  title: string;
  description: string;
  /** JSON Schema (draft 2020-12) of the tool's input. */
  inputSchema: Record<string, unknown>;
}

function toJsonSchema(schema: z.ZodType): Record<string, unknown> {
  // `io: "input"`: fields with defaults are optional for the model
  const { $schema: _, ...jsonSchema } = z.toJSONSchema(schema, { target: "draft-2020-12", io: "input" });
  return jsonSchema;
}

/**
 * Definitions of every tool. Map them to your provider's shape, e.g. for the Anthropic API:
 * `agentTools.map(({ name, description, inputSchema }) => ({ name, description, input_schema: inputSchema }))`.
 */
export const agentTools: AgentToolDefinition[] = Object.entries(tools).map(([name, tool]) => ({
  name: name as AgentToolName,
  title: tool.title,
  description: tool.description,
  inputSchema: toJsonSchema(tool.schema),
}));

export function isAgentToolName(name: string): name is AgentToolName {
  return Object.prototype.hasOwnProperty.call(tools, name);
}

/**
 * Throws a `RangeError` for a time zone or locale the runtime does not know. Adapters may read
 * the zone lazily, so an unknown one would otherwise fail on first use, or never.
 */
export function assertZoneSettings(settings: ZoneSettings): void {
  if (settings.timeZone !== undefined) Intl.DateTimeFormat("en", { timeZone: settings.timeZone }).resolvedOptions();
  if (settings.locale !== undefined) Intl.getCanonicalLocales(settings.locale);
}

function createAdapter<TDate>(factory: AdapterFactory<TDate>, settings: ZoneSettings): DateAdapter<TDate> {
  try {
    assertZoneSettings(settings);
    return factory(settings);
  } catch (error) {
    const reason = error instanceof Error ? ` (${error.message})` : "";
    throw new AgentToolError(
      `Cannot work in time zone "${settings.timeZone ?? "default"}" with locale "${settings.locale ?? "default"}"${reason}. ` +
        'Use an IANA time zone such as "Europe/Berlin" and a BCP 47 locale such as "en-US".'
    );
  }
}

/**
 * Runs a tool call. Throws {@link AgentToolError} for input the model got wrong: send its
 * message back as an error tool result so that the model can correct the call.
 */
export function runAgentTool<TDate>(name: string, input: unknown, factory: AdapterFactory<TDate>): unknown {
  if (!isAgentToolName(name)) {
    throw new AgentToolError(`Unknown tool "${name}". Available: ${Object.keys(tools).join(", ")}.`);
  }
  const tool = tools[name];
  const { timeZone, locale, ...options } = parseInput(tool.schema, input);
  const adapter = createAdapter(factory, { timeZone, locale });
  // the input was validated with the tool's schema already; the function checks it again
  return (tool.run as (adapter: DateAdapter<TDate>, input: unknown) => unknown)(adapter, options);
}
