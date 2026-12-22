/**
 * Inputs of the tools as zod schemas: they validate what a model sends and are turned into
 * the JSON Schema of each tool definition. Descriptions are written for the model.
 */
import { z } from "zod";

/** Limits of the inputs: generous for any real calendar, and they keep one call cheap. */
export const INPUT_LIMITS = {
  /** Busy periods of find_free_slots. */
  busy: 1000,
  /** Events of detect_conflicts: every pair is compared. */
  events: 500,
  /** Days find_free_slots searches. */
  rangeDays: 366,
  /** People and rooms of one call: every slot is checked against each of them. */
  people: 100,
  /** Meetings of a recurring one find_free_slots checks. */
  repeats: 26,
  /** Days find_free_slots searches for the first of recurring meetings. */
  repeatRangeDays: 35,
  /** Characters of an id or a label. */
  text: 200,
  /** Years resolve_datetime moves by, and the same span in every other unit. */
  years: 1000,
} as const;

const DAYS_PER_YEAR = 366;

const dateTime = z
  .string()
  .min(1)
  .max(64)
  .describe(
    'ISO 8601 date-time. With an offset or Z ("2026-12-11T15:00:00+01:00") it is that instant; ' +
      'without one ("2026-12-11T15:00") it is a wall-clock time in `timeZone`.'
  );

const allDay = z
  .boolean()
  .optional()
  .describe(
    'An all-day event, e.g. a holiday or a trip: `start` and `end` are then calendar days, "YYYY-MM-DD", ' +
      'the end exclusive (the day after the last), as calendars export them: "2026-12-24" to "2026-12-26" ' +
      "is two days. They are read as midnights in `timeZone`."
  );

const rrule = z
  .string()
  .max(500)
  .optional()
  .describe(
    'How it repeats, as the RRULE of iCalendar (what Google Calendar and Outlook store), e.g. "FREQ=WEEKLY;BYDAY=MO,WE" ' +
      'or "FREQ=MONTHLY;BYDAY=-1FR;UNTIL=20271231T000000Z". `start` and `end` are then the first occurrence. Takes FREQ ' +
      '(DAILY, WEEKLY, MONTHLY, YEARLY), INTERVAL, COUNT, UNTIL, WKST, BYDAY and BYMONTHDAY; leave out the "RRULE:" prefix or keep it.'
  );

const exclude = z
  .array(z.string().min(1).max(64))
  .max(INPUT_LIMITS.busy)
  .optional()
  .describe(
    "With `rrule`: starts of occurrences that were cancelled (iCalendar's EXDATE), ISO 8601 like `start`; " +
      'for an all-day event the days, "YYYY-MM-DD".'
  );

/** How an event repeats: `rrule` and its cancelled occurrences, for the events of any tool. */
export const recurrenceFields = { rrule, exclude };

/** A person or a room, by the name the user knows it by. */
export const personName = z.string().trim().min(1).max(INPUT_LIMITS.text);

/** Whose time an event takes, for the events of any tool. */
export const who = z
  .array(personName)
  .max(INPUT_LIMITS.people)
  .optional()
  .describe(
    'Whose time it takes: names of people, rooms or equipment, e.g. ["Anna", "Room 2"], each spelled the same way ' +
      "in every event. Leave it out when it is not known, or takes everyone's."
  );

const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected 24-hour "HH:mm", e.g. "09:00".');

const weekDay = z.number().int().min(0).max(6);

/** Settings every tool adds to its function's input: they choose the date adapter. */
export const zoneSettings = {
  timeZone: z
    .string()
    .max(64)
    .optional()
    .describe(
      'IANA time zone to work in, e.g. "Europe/Berlin". Days, working hours and wall-clock inputs ' +
        "are read in it, and results are given in it. Defaults to the server's zone."
    ),
  locale: z
    .string()
    .max(64)
    .optional()
    .describe('BCP 47 locale of the human-readable labels in the result, e.g. "en-US", "de". Defaults to "en-GB".'),
};

export const timeRangeSchema = z.strictObject({
  start: dateTime,
  end: dateTime.describe("End of the range, exclusive. Same format as `start`."),
});

export const findFreeSlotsInput = z.strictObject({
  range: timeRangeSchema.describe(`Period to search in, at most ${INPUT_LIMITS.rangeDays} days.`),
  duration: z
    .number()
    .int()
    .min(1)
    .max(7 * 24 * 60)
    .describe("Length of the meeting in minutes."),
  busy: z
    .array(
      z.strictObject({
        start: dateTime,
        end: dateTime,
        allDay,
        rrule,
        exclude,
        who,
        id: z.string().max(INPUT_LIMITS.text).optional().describe("Optional label, e.g. the event it comes from."),
      })
    )
    .max(INPUT_LIMITS.busy)
    .default([])
    .describe(
      "Busy time of every participant, all in one list. Overlaps are fine. A recurring event is one item " +
        "with its first occurrence and `rrule`. Leave out all-day events that do not take anyone's time, " +
        "e.g. birthdays or reminders. Name each person in `who`: when no time suits everyone, `alternatives` " +
        "then tell who is busy at the best ones."
    ),
  repeat: z
    .strictObject({
      count: z.number().int().min(2).max(INPUT_LIMITS.repeats).describe("How many meetings to check, e.g. 8."),
      everyWeeks: z.number().int().min(1).max(4).default(1).describe("1 for every week, 2 for every other week."),
    })
    .optional()
    .describe(
      "For a recurring meeting, on the same weekday and at the same time: slots are free at every one of its " +
        `meetings. \`range\` is then where the first may be, at most ${INPUT_LIMITS.repeatRangeDays} days, e.g. next week; ` +
        "pass the busy time of all the weeks."
    ),
  workingHours: z
    .strictObject({
      start: timeOfDay.describe('Start of the working day, "HH:mm".'),
      end: timeOfDay.describe('End of the working day, "HH:mm". Later than `start`.'),
      days: z
        .array(weekDay)
        .min(1)
        .optional()
        .describe("Working days: 0 = Sunday … 6 = Saturday. Defaults to Monday–Friday."),
    })
    .refine((hours) => hours.start < hours.end, "workingHours.end must be later than workingHours.start.")
    .optional()
    .describe("Only look for slots inside these hours. Without it, any time of any day counts."),
  buffer: z
    .number()
    .int()
    .min(0)
    .max(24 * 60)
    .default(0)
    .describe("Minutes kept free before and after every busy period."),
  step: z
    .number()
    .int()
    .min(5)
    .max(24 * 60)
    .default(30)
    .describe(
      "Slots start at times of day that are multiples of this many minutes from midnight, e.g. 30 → 09:00, 09:30."
    ),
  limit: z.number().int().min(1).max(200).default(20).describe("Most slots to return, earliest first."),
});

export const detectConflictsInput = z.strictObject({
  events: z
    .array(
      z.strictObject({
        id: z.string().max(INPUT_LIMITS.text).describe("Identifier the result refers to."),
        start: dateTime,
        end: dateTime,
        allDay,
        rrule,
        exclude,
        who,
      })
    )
    .max(INPUT_LIMITS.events)
    .describe(
      "Events to check against each other. A recurring event is one item with its first occurrence and `rrule`. " +
        "With the events of several people, or rooms, name them in `who`: two events with no one in common do not conflict."
    ),
  range: timeRangeSchema
    .optional()
    .describe(
      `Period to check recurring events in, at most ${INPUT_LIMITS.rangeDays} days. Defaults to the period the ` +
        "events that do not recur take, e.g. a new meeting checked against a weekly standup."
    ),
});

/** A whole number of a unit, `perYear` of which make a year, within ± INPUT_LIMITS.years years. */
function amount(perYear: number) {
  const bound = INPUT_LIMITS.years * perYear;
  return z.number().int().min(-bound).max(bound).optional();
}

export const resolveDateTimeInput = z.strictObject({
  now: dateTime
    .optional()
    .describe("The current moment the request is relative to. Defaults to the real current time."),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected "YYYY-MM-DD".')
    .optional()
    .describe('A calendar day, "YYYY-MM-DD". Use it when the user named a date.'),
  add: z
    .strictObject({
      years: amount(1),
      months: amount(12),
      weeks: amount(53),
      days: amount(DAYS_PER_YEAR),
      hours: amount(DAYS_PER_YEAR * 24),
      minutes: amount(DAYS_PER_YEAR * 24 * 60),
    })
    .optional()
    .describe(
      'Calendar arithmetic applied after `date`/`now`, e.g. { "weeks": 2 } for "in two weeks". Negative goes back.'
    ),
  weekday: weekDay
    .optional()
    .describe(
      'Move to the next such weekday (0 = Sunday … 6 = Saturday) after the day reached so far, e.g. 5 for "next Friday". ' +
        "Applied after `add`."
    ),
  includeToday: z
    .boolean()
    .default(false)
    .describe("With `weekday`: whether the day reached so far counts when it already is that weekday."),
  time: timeOfDay
    .optional()
    .describe(
      'Wall-clock time to set, "HH:mm". Without it a `date` or `weekday` result is at 00:00, otherwise the time is kept.'
    ),
});

export type FindFreeSlotsInput = z.input<typeof findFreeSlotsInput>;
export type DetectConflictsInput = z.input<typeof detectConflictsInput>;
export type ResolveDateTimeInput = z.input<typeof resolveDateTimeInput>;
