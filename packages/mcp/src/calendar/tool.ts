/**
 * `show_calendar`: shows the user a weekwise calendar in the conversation (an MCP App), with
 * their events and the times the agent proposes. The user picks a time there and confirms it;
 * the view sends the choice to the conversation as the user's next message.
 */
import "@weekwise/adapter-temporal/polyfill";
import type { McpUiResourceMeta } from "@modelcontextprotocol/ext-apps";
import { getUiCapability, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import type {
  CallToolResult,
  ClientCapabilities,
  McpServer,
  RegisteredResourceTemplate,
} from "@modelcontextprotocol/server";
import { fromJsonSchema, ResourceNotFoundError, ResourceTemplate } from "@modelcontextprotocol/server";
import { TemporalAdapter } from "@weekwise/adapter-temporal";
import {
  AgentToolError,
  assertZoneSettings,
  getTimeZone,
  INPUT_LIMITS,
  parseEventRecurrence,
  parseEventTimes,
  parseInput,
  personName,
  recurrenceFields,
  who,
  zoneSettings,
  type ZoneSettings,
} from "@weekwise/agent-tools";
import { formatTimelineRange } from "@weekwise/core";
import { z } from "zod";

import { agentToolErrorResult, passThroughValidator, READ_ONLY_TOOL, textResult } from "../tooling";
import type { CalendarViewData } from "./data";
import { getCalendarViewHtml } from "./html";

/**
 * The view's `_meta`. The view is one self-contained document: it loads and calls nothing
 * outside it. No `domain`: that is the origin of the host's sandbox, in a format each host sets
 * ({hash}.claudemcpcontent.com in Claude), and a site URL there stops Claude rendering it.
 */
const CALENDAR_VIEW_META = {
  ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } },
} satisfies { ui: McpUiResourceMeta };

/** FNV-1a, 32 bits, as 8 hex digits: a fingerprint of the view, not a security hash. */
export function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

const calendarViewHtml = getCalendarViewHtml();

/**
 * The view's URI carries a fingerprint of the view in `v`, so every change to it is a new URI.
 * Hosts keep a view they have read (the Claude app until it restarts): under the same URI they
 * would go on showing the old one after a deploy.
 */
export const CALENDAR_VIEW_URI = `ui://weekwise/calendar.html?v=${fingerprint(
  calendarViewHtml + JSON.stringify(CALENDAR_VIEW_META)
)}`;

/**
 * The view is read under any `v`, not only the current one: a host also keeps the tool list it
 * read, so after a deploy its show_calendar may still name an earlier `v`.
 */
const VIEW_FILE = /^calendar\.html\?v=[0-9a-f]{8}$/;

const dateTime = z
  .string()
  .min(1)
  .max(64)
  .describe("ISO 8601; without an offset it is a wall-clock time in `timeZone`.");

/** Columns of people in the day view: more do not fit a conversation. */
const MAX_PEOPLE = 12;

const showCalendarInput = z.strictObject({
  title: z
    .string()
    .max(120)
    .optional()
    .describe('Short heading above the calendar, e.g. "Pick a time for the design review".'),
  events: z
    .array(
      z.strictObject({
        id: z.string().max(INPUT_LIMITS.text).optional(),
        title: z.string().max(INPUT_LIMITS.text).default("Busy"),
        start: dateTime,
        end: dateTime,
        allDay: z
          .boolean()
          .optional()
          .describe(
            'An all-day event, e.g. a holiday or a trip: `start` and `end` are then calendar days, "YYYY-MM-DD", ' +
              "the end exclusive (the day after the last), as calendars export them. It is shown in a row above " +
              "the hours."
          ),
        ...recurrenceFields,
        who,
      })
    )
    .max(INPUT_LIMITS.events)
    .default([])
    .describe(
      "The user's existing events in the shown period: shown as busy, not movable. A recurring event is one " +
        "item with its first occurrence and `rrule`: it shows in every week the user opens. Leave out all-day " +
        "events that do not take the user's time, e.g. birthdays or reminders. With the events of several people, " +
        "or rooms, name them in `who`: the day view then has a column for each."
    ),
  people: z
    .array(personName)
    .max(MAX_PEOPLE)
    .optional()
    .describe(
      "People or rooms to show side by side in the day view, in this order, spelled as in the events' `who`: also " +
        "those without events. Defaults to everyone named in the events."
    ),
  proposals: z
    .array(
      z.strictObject({
        start: dateTime,
        end: dateTime,
        allDay: z
          .boolean()
          .optional()
          .describe(
            'Whole days, e.g. for an offsite or a day off: `start` and `end` are then calendar days, "YYYY-MM-DD", ' +
              "the end exclusive. Either every proposal is days or none is."
          ),
      })
    )
    .max(20)
    .default([])
    .describe("Times you propose, e.g. from find_free_slots, or days. The first one starts selected."),
  pick: z
    .enum(["time", "days", "none"])
    .optional()
    .describe(
      'What the user picks: a time ("time"), or whole days ("days"), e.g. when to hold a two-day offsite or ' +
        'which day to take off. "none" only shows the events, e.g. for "what is on my calendar this week?". ' +
        'Defaults to "days" when the proposals are days, else "time".'
    ),
  view: z
    .enum(["day", "week", "month", "agenda"])
    .optional()
    .describe(
      'View shown first: "month" only with `pick: "days"` or "none", "agenda", a list of the events of a week, only ' +
        'with "none". Defaults to "day" with the events of 2 to 12 people, unless days are picked, else "week".'
    ),
  days: z
    .number()
    .int()
    .min(2)
    .max(14)
    .optional()
    .describe('Days in a row to show from `date` in place of the week, e.g. 3 for "the next three days".'),
  hideDaysOff: z
    .boolean()
    .default(false)
    .describe(
      "Leaves the days that are not in `workingDays` out of the calendar, which gives the others more room. " +
        "`workingDays` then defaults to Monday–Friday."
    ),
  timeStep: z
    .union([z.literal(5), z.literal(10), z.literal(15), z.literal(20), z.literal(30), z.literal(60)])
    .default(15)
    .describe("Minutes the times snap to when the user moves, resizes or draws them."),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected "YYYY-MM-DD".')
    .optional()
    .describe("Day to show. Defaults to the day of the first proposal, or today."),
  hours: z
    .strictObject({ from: z.number().int().min(0).max(23), to: z.number().int().min(1).max(24) })
    .refine((hours) => hours.from < hours.to, "hours.to must be later than hours.from.")
    .default({ from: 7, to: 21 })
    .describe('Visible hours of the day. With `pick: "none"` it opens at `from`, and every hour can be scrolled to.'),
  workingDays: z
    .array(z.number().int().min(0).max(6))
    .min(1)
    .optional()
    .describe(
      "Days the user can pick: 0 = Sunday … 6 = Saturday, e.g. [1, 2, 3, 4, 5] for Monday–Friday. The other " +
        "days are shown disabled. Pass the same days as to find_free_slots. Defaults to every day."
    ),
  ...zoneSettings,
});

type ShowCalendarInput = z.input<typeof showCalendarInput>;

/** Label of days: "24 December 2026", or "24 December 2026 – 25 December 2026" for several. */
const formatDays = (first: string, last: string) => (first === last ? first : `${first} – ${last}`);

type ShowCalendarOptions = z.output<typeof showCalendarInput>;

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const MONDAY_TO_FRIDAY = [1, 2, 3, 4, 5];

/** What the user picks, checked against what is proposed and the view asked for. */
function getPick({ pick: asked, proposals, view }: ShowCalendarOptions): CalendarViewData["pick"] {
  const proposedDays = proposals.filter((proposal) => proposal.allDay).length;
  if (proposedDays > 0 && proposedDays < proposals.length) {
    throw new AgentToolError("proposals: either every proposal is days (`allDay: true`) or none is.");
  }
  const pick = asked ?? (proposedDays > 0 ? "days" : "time");
  if (pick === "none" && proposals.length > 0) {
    throw new AgentToolError('`pick: "none"` only shows the events: leave out `proposals`, or have the user pick.');
  }
  if (pick === "time" && proposedDays > 0) {
    throw new AgentToolError('proposals are days (`allDay: true`): pass `pick: "days"`, or propose times.');
  }
  if (pick === "time" && view === "month") {
    throw new AgentToolError('view "month" shows only with `pick: "days"`: times are picked in "day" or "week".');
  }
  if (pick !== "none" && view === "agenda") {
    throw new AgentToolError('view "agenda" shows only with `pick: "none"`: nothing can be picked in a list.');
  }
  return pick;
}

/** The people of the columns: those asked for, or everyone the events name. */
function getPeople({ people, events }: ShowCalendarOptions): string[] {
  return [...new Set(people?.length ? people : events.flatMap((event) => event.who ?? []))];
}

/**
 * The view shown first: a day of several people, a column each, or the week, where there are too many
 * of them, some days in a row were asked for, or days are picked, more than one at a time.
 */
function getView({ view, days }: ShowCalendarOptions, pick: CalendarViewData["pick"], people: number) {
  const isDay = people > 1 && people <= MAX_PEOPLE && days === undefined && pick !== "days";
  const shown = view ?? (isDay ? "day" : "week");
  if (days !== undefined && shown !== "week") {
    throw new AgentToolError(`days are shown in the view "week": leave out \`view\`, or \`days\` for the "${shown}".`);
  }
  if (shown === "day" && people > MAX_PEOPLE) {
    throw new AgentToolError(
      `events name ${people} people in \`who\`, a column each in the "day": name at most ${MAX_PEOPLE} in \`people\`, or show the "week".`
    );
  }
  return shown;
}

/** Validates the input and puts every time into ISO 8601 with the zone's offset. */
export function buildCalendarViewData(input: ShowCalendarInput, defaults: ZoneSettings) {
  const options = parseInput(showCalendarInput, input);
  const settings: ZoneSettings = {
    timeZone: options.timeZone ?? defaults.timeZone,
    locale: options.locale ?? defaults.locale,
  };
  try {
    assertZoneSettings(settings);
  } catch {
    throw new AgentToolError(`Unknown time zone "${settings.timeZone}" or locale "${settings.locale}".`);
  }
  const adapter = new TemporalAdapter(settings);

  const range = (event: { start: string; end: string; allDay?: boolean }, field: string) => {
    const { start: from, end: to } = parseEventTimes(adapter, event, field);
    if (!adapter.isAfter(to, from)) throw new AgentToolError(`${field}: end must be later than start.`);
    return { from, to, start: adapter.toISO(from), end: adapter.toISO(to) };
  };

  const pick = getPick(options);
  const people = getPeople(options);
  const view = getView(options, pick, people.length);
  const workingDays = [
    ...new Set(options.workingDays ?? (options.hideDaysOff ? MONDAY_TO_FRIDAY : EVERY_DAY)),
  ].toSorted((a, b) => a - b);
  const hiddenDays = options.hideDaysOff ? EVERY_DAY.filter((day) => !workingDays.includes(day)) : [];

  const events = options.events.flatMap((event, index) => {
    const field = `events[${index}]`;
    const { start, end } = range(event, field);
    const rule = parseEventRecurrence(adapter, event, field);
    const own = event.who?.filter((name) => people.includes(name)) ?? [];
    // with `people`, the events of others are not shown
    if (event.who?.length && own.length === 0) return [];
    return {
      id: event.id ?? `event-${index + 1}`,
      title: event.title,
      start,
      end,
      allDay: event.allDay ?? false,
      // the rule as sent, checked; the cancelled starts as instants, which the view reads as they are
      ...(rule && {
        rrule: event.rrule,
        exclude: (rule.exclude ?? []).map((date) => adapter.toISO(date)),
      }),
      ...(own.length > 0 && { who: own }),
    };
  });
  const proposals = options.proposals.map((proposal, index) => {
    // days whatever the proposal says when days are picked: a time counts by its days
    const { from, to, start, end } = range({ ...proposal, allDay: pick === "days" }, `proposals[${index}]`);
    if (hiddenDays.includes(adapter.getWeekDay(from))) {
      throw new AgentToolError(
        `proposals[${index}] starts on a day \`hideDaysOff\` hides: propose another, or add its day to \`workingDays\`.`
      );
    }
    const label =
      pick === "days"
        ? formatDays(adapter.format(from, "dateLong"), adapter.format(adapter.addDays(to, -1), "dateLong"))
        : formatTimelineRange(adapter, from, to);
    return { id: `proposal-${index + 1}`, start, end, label };
  });

  const firstProposal = proposals[0];
  const date =
    options.date ?? (firstProposal ? firstProposal.start.slice(0, 10) : adapter.toISO(adapter.getNow()).slice(0, 10));

  const data: CalendarViewData = {
    title: options.title,
    timeZone: getTimeZone(adapter),
    locale: adapter.locale,
    pick,
    view,
    timeStep: options.timeStep,
    date,
    hours: options.hours,
    workingDays,
    ...(options.days !== undefined && { days: options.days }),
    ...(hiddenDays.length > 0 && { hiddenDays }),
    ...(people.length > 0 && { people }),
    events,
    proposals,
  };
  return data;
}

/** Whether the client renders MCP Apps views, as it declared in its capabilities. */
export function supportsCalendarApp(capabilities: ClientCapabilities | undefined): boolean {
  return getUiCapability(capabilities)?.mimeTypes?.includes(RESOURCE_MIME_TYPE) ?? false;
}

/**
 * Makes `enabled` of a tool or resource also depend on the client: false while the client has
 * declared capabilities without MCP Apps. The SDK reads `enabled` as it answers a request, when
 * the capabilities are those of `initialize` (2025 protocol) or of the request itself
 * (2026-07-28). A client that declared none, as with stateless HTTP after `initialize`, keeps them.
 */
function onlyForCalendarApps(registered: { enabled: boolean }, server: McpServer): void {
  let enabled = registered.enabled;
  Object.defineProperty(registered, "enabled", {
    get: () => {
      const capabilities = server.server.getClientCapabilities();
      return enabled && (capabilities === undefined || supportsCalendarApp(capabilities));
    },
    set: (value: boolean) => {
      enabled = value;
    },
  });
}

/**
 * Registers `show_calendar` and its view. A client that declares capabilities without MCP Apps
 * never lists them: there the model would wait for a choice the user cannot make, so it offers
 * the times in text.
 */
export function registerCalendarApp(server: McpServer, defaults: ZoneSettings): void {
  const description = "Interactive week calendar to pick a time in.";
  // listed under the current URI, read under any `v` (VIEW_FILE), always the current view
  const resource: RegisteredResourceTemplate = server.registerResource(
    "weekwise calendar",
    new ResourceTemplate("ui://weekwise/{file}", {
      // the SDK lists a disabled template's resources too
      list: () => ({
        resources: resource.enabled
          ? [{ uri: CALENDAR_VIEW_URI, name: "weekwise calendar", description, mimeType: RESOURCE_MIME_TYPE }]
          : [],
      }),
    }),
    { description, mimeType: RESOURCE_MIME_TYPE },
    (uri, { file }) => {
      if (typeof file !== "string" || !VIEW_FILE.test(file)) throw new ResourceNotFoundError(uri.href);
      return {
        contents: [{ uri: uri.href, mimeType: RESOURCE_MIME_TYPE, text: calendarViewHtml, _meta: CALENDAR_VIEW_META }],
      };
    }
  );

  const { $schema: _, ...inputSchema }: Record<string, unknown> = z.toJSONSchema(showCalendarInput, {
    target: "draft-2020-12",
    io: "input",
  });

  const tool = registerAppTool(
    server,
    "show_calendar",
    {
      title: "Show calendar",
      description:
        "Shows the user an interactive calendar in the conversation with their events (as busy time) and the " +
        "times you propose. The user picks one of them, moves or resizes it, or draws another time, and confirms; " +
        "their choice then arrives as their next message, with exact ISO times. Use it whenever the user should " +
        "choose or confirm a time themselves, e.g. after find_free_slots, instead of drawing a calendar, table or " +
        "widget of your own: this one is interactive and returns exact times. Pass `locale` in the language of the " +
        "conversation. Do not book anything until the choice arrives. To have the user pick whole days instead, " +
        'e.g. for an offsite or a day off, propose days (`allDay: true`) or pass `pick: "days"`. ' +
        "To compare several people or rooms, name them in the events' `who`: the day view shows them side by side. " +
        'To only show the user their events, with nothing to choose, pass `pick: "none"`; no message follows then.',
      inputSchema: fromJsonSchema(inputSchema, passThroughValidator),
      annotations: READ_ONLY_TOOL,
      _meta: { ui: { resourceUri: CALENDAR_VIEW_URI } },
    },
    (input): CallToolResult => {
      try {
        const data = buildCalendarViewData(input as ShowCalendarInput, defaults);
        const showing = `Showing the user a ${data.view} calendar (${data.timeZone}) with ${data.events.length} event(s)`;
        const summary =
          data.pick === "none"
            ? `${showing}. There is nothing to confirm in it: no message follows.`
            : `${showing} and ${data.proposals.length} proposed time(s). The user confirms a time in it; it arrives as their next message.`;
        return { ...textResult(summary), structuredContent: { ...data } };
      } catch (error) {
        return agentToolErrorResult(error);
      }
    }
  );

  onlyForCalendarApps(tool, server);
  onlyForCalendarApps(resource, server);
}
