/**
 * Recurring events: a rule that repeats an event by days, weeks, months or years, its
 * occurrences in a range of dates, and the RRULE text of iCalendar (RFC 5545) for it.
 */
import type { DateAdapter, WeekDay } from "./DateAdapter";
import { fromDayMinutes, toDayMinutes } from "./dates";
import { atDayMinute, DAY_MINUTES } from "./internal";

export type RecurrenceFrequency = "daily" | "weekly" | "monthly" | "yearly";

/**
 * How an event repeats. The event itself is the first occurrence, whether or not the rule
 * would give its day; the rule gives the ones after it, at the same time of day (a wall-clock
 * time, so across a daylight saving change too).
 *
 * - `{ frequency: "daily" }`: every day.
 * - `{ frequency: "weekly", interval: 2, weekDays: [1, 3] }`: Mondays and Wednesdays of every
 *   other week.
 * - `{ frequency: "monthly", monthDay: -1 }`: the last day of every month.
 * - `{ frequency: "monthly", weekOfMonth: 2, weekDays: [2] }`: the second Tuesday of every month.
 * - `{ frequency: "yearly", count: 5 }`: on the event's date, five times in all.
 *
 * A day a month or year does not have (the 31st, 29 February) is skipped there, as RFC 5545
 * does.
 */
export interface Recurrence<TDate = Date> {
  frequency: RecurrenceFrequency;
  /** Every how many days, weeks, months or years: 1 (every one) by default. */
  interval?: number;
  /** How many occurrences there are in all, the event itself included. */
  count?: number;
  /** The last moment an occurrence may start at. */
  until?: TDate;
  /**
   * Weekly: the days of the week, 0 (Sunday) to 6 (Saturday); the event's day by default.
   * Monthly with `weekOfMonth`: the day of the week, the first one given.
   */
  weekDays?: readonly WeekDay[];
  /**
   * Monthly: on the nth such day of the week (1 to 5, or -1 for the last) of every month,
   * instead of on a day of the month.
   */
  weekOfMonth?: number;
  /** Monthly: the day of the month (1 to 31, or -1 for the last); the event's by default. */
  monthDay?: number;
  /** The day weeks start on for `interval`, as RRULE's WKST: Monday (1) by default. */
  weekStart?: WeekDay;
  /** Starts of occurrences taken out of the series (RRULE's EXDATE). */
  exclude?: readonly TDate[];
}

/** One occurrence of a recurring event. */
export interface Occurrence<TDate = Date> {
  /** Its place in the series, from 0: the event itself is 0. */
  index: number;
  /** Its start. */
  start: TDate;
}

/** At most this many dates are tried for occurrences of one rule in one range. */
const MAX_STEPS = 100_000;

const WEEK_DAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;

/** Whole days from `from`'s day to `to`'s day. */
const daysBetween = <TDate>(dateUtils: DateAdapter<TDate>, from: TDate, to: TDate) =>
  Math.floor(toDayMinutes(dateUtils, from, dateUtils.getStartOfDay(to)) / DAY_MINUTES);

/** Days in the month of `month`. */
const daysInMonth = <TDate>(dateUtils: DateAdapter<TDate>, month: TDate) =>
  dateUtils.getMonthDay(dateUtils.getEndOfMonth(month));

/** The day of the month of `month` that `monthDay` names (-1 the last), or null when it has none. */
function dayOfMonth<TDate>(dateUtils: DateAdapter<TDate>, month: TDate, monthDay: number): TDate | null {
  const days = daysInMonth(dateUtils, month);
  const day = monthDay < 0 ? days + monthDay + 1 : monthDay;
  if (day < 1 || day > days) return null;
  return dateUtils.addDays(dateUtils.getStartOfMonth(month), day - 1);
}

/** The `nth` (-1 the last) `weekDay` of the month of `month`, or null when it has none. */
function weekDayOfMonth<TDate>(
  dateUtils: DateAdapter<TDate>,
  month: TDate,
  weekDay: number,
  nth: number
): TDate | null {
  const first = dateUtils.getStartOfMonth(month);
  const days = daysInMonth(dateUtils, month);
  const firstOffset = (weekDay - dateUtils.getWeekDay(first) + 7) % 7;
  const lastOffset = firstOffset + Math.floor((days - 1 - firstOffset) / 7) * 7;
  const offset = nth > 0 ? firstOffset + (nth - 1) * 7 : lastOffset + (nth + 1) * 7;
  if (offset < 0 || offset >= days) return null;
  return dateUtils.addDays(first, offset);
}

/**
 * The days the rule gives after the event's start, in order, each with its index in the
 * series; it may begin past the first ones (with their count in the index) when they all end
 * before `from`.
 */
function* ruleDays<TDate>(
  dateUtils: DateAdapter<TDate>,
  start: TDate,
  rule: Recurrence<TDate>,
  from: TDate
): Generator<[TDate, number]> {
  const interval = Math.max(1, Math.floor(rule.interval ?? 1));
  const startDay = dateUtils.getStartOfDay(start);
  // days of the event that can be skipped: they end before `from`
  const skipDays = Math.max(0, daysBetween(dateUtils, startDay, from));

  switch (rule.frequency) {
    case "daily": {
      const first = Math.max(1, Math.floor(skipDays / interval));
      for (let step = first; ; step++) yield [dateUtils.addDays(startDay, step * interval), step];
    }
    case "weekly": {
      const weekStart = rule.weekStart ?? 1;
      const offsets = [...new Set(rule.weekDays?.length ? rule.weekDays : [dateUtils.getWeekDay(start)])]
        .map((day) => (day - weekStart + 7) % 7)
        .sort((a, b) => a - b);
      const startOffset = (dateUtils.getWeekDay(start) - weekStart + 7) % 7;
      const firstWeek = dateUtils.addDays(startDay, -startOffset);
      const inFirstWeek = offsets.filter((offset) => offset > startOffset).length;
      const skipWeeks = Math.max(0, Math.floor((skipDays + startOffset) / 7 / interval) - 1);
      let index = skipWeeks === 0 ? 1 : 1 + inFirstWeek + (skipWeeks - 1) * offsets.length;
      for (let week = skipWeeks; ; week++) {
        const weekDay = dateUtils.addDays(firstWeek, week * interval * 7);
        for (const offset of offsets) {
          if (week === 0 && offset <= startOffset) continue;
          yield [dateUtils.addDays(weekDay, offset), index++];
        }
      }
    }
    case "monthly": {
      const firstMonth = dateUtils.getStartOfMonth(start);
      const weekDay = rule.weekDays?.[0] ?? dateUtils.getWeekDay(start);
      const monthDay = rule.monthDay ?? dateUtils.getMonthDay(start);
      let index = 1;
      for (let step = 0; ; step++) {
        const month = dateUtils.addMonths(firstMonth, step * interval);
        const day =
          rule.weekOfMonth === undefined
            ? dayOfMonth(dateUtils, month, monthDay)
            : weekDayOfMonth(dateUtils, month, weekDay, rule.weekOfMonth);
        if (day === null || !dateUtils.isAfter(day, startDay)) {
          // a month with no such day still counts as a step of the rule
          if (day === null) yield [month, -1];
          continue;
        }
        yield [day, index++];
      }
    }
    case "yearly": {
      const firstMonth = dateUtils.getStartOfMonth(start);
      const monthDay = dateUtils.getMonthDay(start);
      let index = 1;
      for (let step = 1; ; step++) {
        const day = dayOfMonth(dateUtils, dateUtils.addYears(firstMonth, step * interval), monthDay);
        // 29 February in a year that has none
        if (day === null) {
          yield [dateUtils.addYears(firstMonth, step * interval), -1];
          continue;
        }
        yield [day, index++];
      }
    }
  }
}

/**
 * The occurrences of an event that starts at `start`, lasts `duration` minutes and repeats by
 * `rule`, that are in the range from `rangeStart` up to `rangeEnd`: they end after its start
 * and start before its end. The excluded ones are left out, but keep their place (`index`).
 */
export function getOccurrences<TDate>(
  dateUtils: DateAdapter<TDate>,
  start: TDate,
  duration: number,
  rule: Recurrence<TDate>,
  rangeStart: TDate,
  rangeEnd: TDate
): Occurrence<TDate>[] {
  const count = rule.count ?? Number.POSITIVE_INFINITY;
  const excluded = new Set((rule.exclude ?? []).map((date) => dateUtils.toMillis(date)));
  const rangeStartMillis = dateUtils.toMillis(rangeStart);
  const rangeEndMillis = dateUtils.toMillis(rangeEnd);
  const untilMillis = rule.until === undefined ? Number.POSITIVE_INFINITY : dateUtils.toMillis(rule.until);
  const durationMillis = Math.max(0, duration) * 60_000;
  const occurrences: Occurrence<TDate>[] = [];

  const add = (occurrenceStart: TDate, index: number) => {
    const millis = dateUtils.toMillis(occurrenceStart);
    const inRange =
      millis < rangeEndMillis &&
      (durationMillis > 0 ? millis + durationMillis > rangeStartMillis : millis >= rangeStartMillis);
    if (inRange && !excluded.has(millis)) occurrences.push({ index, start: occurrenceStart });
  };

  if (count < 1 || dateUtils.toMillis(start) > untilMillis) return occurrences;
  add(start, 0);

  const minute = dateUtils.getHours(start) * 60 + dateUtils.getMinutes(start);
  // the event's days before the range end before it, all but as many as one lasts
  const from = dateUtils.addDays(rangeStart, -Math.ceil(Math.max(0, duration) / DAY_MINUTES) - 1);
  let steps = 0;
  for (const [day, index] of ruleDays(dateUtils, start, rule, from)) {
    if (++steps > MAX_STEPS) break;
    // a month or year with no such day: nothing there, but on to the next
    if (index < 0) {
      if (dateUtils.toMillis(day) >= rangeEndMillis) break;
      continue;
    }
    if (index >= count) break;
    const occurrenceStart = atDayMinute(dateUtils, day, minute);
    const millis = dateUtils.toMillis(occurrenceStart);
    if (millis > untilMillis || millis >= rangeEndMillis) break;
    add(occurrenceStart, index);
  }
  return occurrences;
}

/** RRULE's basic date-time format in UTC: 20250131T090000Z. */
function formatUtc(millis: number): string {
  return new Date(millis)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

/**
 * Reads the RRULE text of iCalendar (RFC 5545), as Google Calendar, Outlook and others store
 * it: `"FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;UNTIL=20250630T000000Z"`, with or without `RRULE:`.
 * It takes FREQ (DAILY, WEEKLY, MONTHLY or YEARLY), INTERVAL, COUNT, UNTIL, WKST, BYDAY (days of
 * the week; monthly, one day with its week, as `2TU` or `-1FR`) and BYMONTHDAY (monthly, one
 * day). It throws on any other part, rather than show the event on days it does not repeat on.
 */
export function parseRecurrenceRule<TDate>(dateUtils: DateAdapter<TDate>, text: string): Recurrence<TDate> {
  const parts = new Map<string, string>();
  for (const part of text
    .trim()
    .replace(/^RRULE:/i, "")
    .split(";")) {
    if (part === "") continue;
    const [name, value] = part.split("=");
    if (!name || value === undefined) throw new Error(`Cannot read the RRULE part "${part}"`);
    parts.set(name.toUpperCase(), value.toUpperCase());
  }

  const frequencies: Record<string, RecurrenceFrequency> = {
    DAILY: "daily",
    WEEKLY: "weekly",
    MONTHLY: "monthly",
    YEARLY: "yearly",
  };
  const frequency = frequencies[parts.get("FREQ") ?? ""];
  if (!frequency) throw new Error(`An RRULE needs FREQ=DAILY, WEEKLY, MONTHLY or YEARLY: "${text}"`);
  const rule: Recurrence<TDate> = { frequency };

  const positive = (name: string) => {
    const value = Number(parts.get(name));
    if (!Number.isInteger(value) || value < 1) throw new Error(`The RRULE's ${name} is not a whole number above 0`);
    return value;
  };
  const weekDay = (code: string) => {
    const day = WEEK_DAY_CODES.indexOf(code as (typeof WEEK_DAY_CODES)[number]);
    if (day < 0) throw new Error(`"${code}" is not a day of the week in the RRULE`);
    return day as WeekDay;
  };

  for (const [name, value] of parts) {
    switch (name) {
      case "FREQ":
        break;
      case "INTERVAL":
        rule.interval = positive(name);
        break;
      case "COUNT":
        rule.count = positive(name);
        break;
      case "UNTIL": {
        const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/.exec(value);
        if (!match) throw new Error(`The RRULE's UNTIL "${value}" is not a date`);
        const [, year, month, day, hours, minutes, seconds, utc] = match;
        const date = `${year}-${month}-${day}`;
        rule.until =
          hours === undefined
            ? // a date: the whole of that day
              dateUtils.addSeconds(dateUtils.addDays(dateUtils.getStartOfDay(dateUtils.parseISO(date)), 1), -1)
            : dateUtils.parseISO(`${date}T${hours}:${minutes}:${seconds}${utc}`);
        break;
      }
      case "WKST":
        rule.weekStart = weekDay(value);
        break;
      case "BYDAY": {
        const days = value.split(",").map((code) => /^([+-]?\d{1,2})?([A-Z]{2})$/.exec(code));
        if (days.some((day) => day === null)) throw new Error(`Cannot read the RRULE's BYDAY "${value}"`);
        const ordinals = days.map((day) => day?.[1]).filter((ordinal) => ordinal !== undefined);
        rule.weekDays = days.map((day) => weekDay(day?.[2] ?? ""));
        if (frequency === "monthly" && ordinals.length > 0) {
          if (days.length > 1) throw new Error("Monthly, the RRULE's BYDAY may name one day only, as 2TU");
          const nth = Number(ordinals[0]);
          if (nth === 0 || nth < -1 || nth > 5) throw new Error("Monthly, the week of BYDAY is 1 to 5, or -1");
          rule.weekOfMonth = nth;
        } else if (frequency !== "weekly" || ordinals.length > 0) {
          throw new Error(
            `BYDAY is taken weekly, or monthly as one day with its week; not with FREQ=${parts.get("FREQ")}`
          );
        }
        break;
      }
      case "BYMONTHDAY": {
        const day = Number(value);
        if (frequency !== "monthly" || !Number.isInteger(day) || day === 0 || day < -1 || day > 31) {
          throw new Error("BYMONTHDAY is taken monthly, as one day: 1 to 31, or -1");
        }
        rule.monthDay = day;
        break;
      }
      default:
        throw new Error(`The RRULE part ${name} is not supported`);
    }
  }
  return rule;
}

/**
 * The RRULE text of iCalendar for `rule`, without `RRULE:`: what {@link parseRecurrenceRule}
 * reads. Its `exclude` dates are not part of it (iCalendar keeps them as EXDATE).
 */
export function formatRecurrenceRule<TDate>(dateUtils: DateAdapter<TDate>, rule: Recurrence<TDate>): string {
  const parts = [`FREQ=${rule.frequency.toUpperCase()}`];
  if (rule.interval !== undefined && rule.interval > 1) parts.push(`INTERVAL=${rule.interval}`);
  if (rule.count !== undefined) parts.push(`COUNT=${rule.count}`);
  if (rule.until !== undefined) parts.push(`UNTIL=${formatUtc(dateUtils.toMillis(rule.until))}`);
  if (rule.weekDays?.length) {
    const prefix = rule.frequency === "monthly" && rule.weekOfMonth !== undefined ? String(rule.weekOfMonth) : "";
    const days = rule.frequency === "monthly" ? rule.weekDays.slice(0, 1) : rule.weekDays;
    if (rule.frequency === "weekly" || prefix)
      parts.push(`BYDAY=${days.map((day) => prefix + WEEK_DAY_CODES[day]).join(",")}`);
  }
  if (rule.frequency === "monthly" && rule.weekOfMonth === undefined && rule.monthDay !== undefined) {
    parts.push(`BYMONTHDAY=${rule.monthDay}`);
  }
  if (rule.weekStart !== undefined && rule.weekStart !== 1) parts.push(`WKST=${WEEK_DAY_CODES[rule.weekStart]}`);
  return parts.join(";");
}

/**
 * `rule` for its series moved, as one occurrence moved from `from` to `to`, for "all events":
 * its excluded dates and its end move as much (by wall-clock time), and its days of the week
 * and day of the month by as many days. The series' own start is the app's to move.
 */
export function moveRecurrence<TDate>(
  dateUtils: DateAdapter<TDate>,
  rule: Recurrence<TDate>,
  from: TDate,
  to: TDate
): Recurrence<TDate> {
  const shift = toDayMinutes(dateUtils, from, to) - toDayMinutes(dateUtils, from, from);
  const days = Math.round(toDayMinutes(dateUtils, from, dateUtils.getStartOfDay(to)) / DAY_MINUTES);
  const move = (date: TDate) => fromDayMinutes(dateUtils, date, toDayMinutes(dateUtils, date, date) + shift);
  const moved: Recurrence<TDate> = { ...rule };
  if (rule.exclude) moved.exclude = rule.exclude.map(move);
  if (rule.until !== undefined) moved.until = move(rule.until);
  if (rule.weekDays) moved.weekDays = rule.weekDays.map((day) => ((((day + days) % 7) + 7) % 7) as WeekDay);
  if (rule.monthDay !== undefined && rule.monthDay > 0)
    moved.monthDay = Math.min(31, Math.max(1, rule.monthDay + days));
  return moved;
}

/** `rule` with the occurrence that starts at `start` taken out: "delete this event" only. */
export function excludeOccurrence<TDate>(rule: Recurrence<TDate>, start: TDate): Recurrence<TDate> {
  return { ...rule, exclude: [...(rule.exclude ?? []), start] };
}

/**
 * Splits a series at an occurrence, for "this and following events": `before` is the rule of
 * the event's series up to that occurrence, which it no longer reaches; `after` is the rule of
 * a new series that starts with it, from its start. Each keeps the excluded dates on its side.
 */
export function splitRecurrence<TDate>(
  dateUtils: DateAdapter<TDate>,
  rule: Recurrence<TDate>,
  occurrence: Occurrence<TDate>
): { before: Recurrence<TDate>; after: Recurrence<TDate> } {
  const millis = dateUtils.toMillis(occurrence.start);
  const exclude = rule.exclude ?? [];
  const before: Recurrence<TDate> = {
    ...rule,
    until: dateUtils.addSeconds(occurrence.start, -1),
    exclude: exclude.filter((date) => dateUtils.toMillis(date) < millis),
  };
  const after: Recurrence<TDate> = {
    ...rule,
    exclude: exclude.filter((date) => dateUtils.toMillis(date) >= millis),
  };
  if (rule.count !== undefined) {
    before.count = occurrence.index;
    delete before.until;
    after.count = rule.count - occurrence.index;
  }
  return { before, after };
}
