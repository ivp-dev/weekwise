import {
  isString,
  type DateAdapter,
  type DateFormatPattern,
  type DateInput as CoreDateInput,
  type WeekDay,
} from "@weekwise/core";

import { formatPattern, intlFormatter, parsePattern, type DateFields, type TemporalFormat } from "./pattern";

type ZonedDateTime = Temporal.ZonedDateTime;
/**
 * What the adapter reads as a date: besides a ZonedDateTime, a timestamp and an ISO string,
 * any other Temporal value or a legacy `Date` (see `TemporalAdapter#from`).
 */
export type TemporalInput =
  CoreDateInput<ZonedDateTime> | Temporal.Instant | Temporal.PlainDateTime | Temporal.PlainDate | Date | bigint;

/** Dates the adapter's methods take: the calendar's contract. `from()` reads the rest. */
type DateInput = CoreDateInput<ZonedDateTime>;

/** Built-in patterns: `Intl.DateTimeFormat` options, or token strings (see `TemporalFormat`). */
export type TemporalFormats = Record<DateFormatPattern, TemporalFormat>;

export interface TemporalAdapterOptions {
  /**
   * BCP 47 locale, e.g. `"ru"`, `"en-US"`: month and weekday names, date/time formats and the
   * first day of the week come from the runtime's `Intl` data, so no locale files are imported.
   * The calendar picks its interface language by it too. Defaults to `"en-GB"`.
   */
  locale?: string;
  /**
   * IANA time zone the calendar shows, e.g. `"America/New_York"`: days start at its
   * midnight and times are its wall-clock times, wherever the user is. Defaults to the
   * runtime's zone.
   */
  timeZone?: string;
  /**
   * Overrides of the built-in patterns: `Intl.DateTimeFormat` options
   * (`{ hour: "2-digit", minute: "2-digit" }`) or tokens (`"HH:mm"`).
   */
  formats?: Partial<TemporalFormats>;
}

type Unit = "day" | "hour" | "minute" | "second";

/** Unicode extension of the runtime: `getWeekInfo()` (or the older `weekInfo` getter). */
interface LocaleWithWeekInfo extends Intl.Locale {
  getWeekInfo?: () => { firstDay: number };
  weekInfo?: { firstDay: number };
}

/** First day of the week of a locale, 0 = Sunday; Monday when the runtime cannot tell. */
function firstDayOfWeek(locale: string): WeekDay {
  try {
    const intlLocale = new Intl.Locale(locale) as LocaleWithWeekInfo;
    const info = intlLocale.getWeekInfo?.() ?? intlLocale.weekInfo;
    // Intl numbers weekdays 1 (Monday) … 7 (Sunday)
    return ((info?.firstDay ?? 1) % 7) as WeekDay;
  } catch {
    return 1;
  }
}

/**
 * Built-in patterns: localized `Intl` options, so every locale gets its own order,
 * separators and 12/24-hour clock. Hours have two digits on a 24-hour clock ("09:05").
 */
function defaultFormats(locale: string): TemporalFormats {
  const { hourCycle } = intlFormatter(locale, "UTC", { hour: "numeric" }).resolvedOptions();
  const hour = hourCycle === "h23" || hourCycle === "h24" ? "2-digit" : "numeric";
  const date = { year: "numeric", month: "2-digit", day: "2-digit" } as const;
  const time = { hour, minute: "2-digit" } as const;
  return {
    dayNum: { day: "2-digit" },
    weekdayLong: { weekday: "long" },
    weekdayShort: { weekday: "short" },
    monthLong: { month: "long" },
    month: { month: "short" },
    dateTimeShort: { ...date, ...time },
    dateTime: { ...date, ...time, second: "2-digit" },
    dateTimeLong: { dateStyle: "long", timeStyle: "short" },
    date,
    dateLong: { dateStyle: "long" },
    dateShort: { day: "numeric", month: "long" },
    time: { ...time, second: "2-digit" },
    timeShort: time,
    timeCompact: time,
  };
}

/**
 * {@link DateAdapter} implementation backed by Temporal: the calendar takes and gives
 * `Temporal.ZonedDateTime`s in the adapter's time zone. Uses the global `Temporal`: load a
 * polyfill (e.g. `temporal-polyfill/global`) where the runtime has none.
 */
export default class TemporalAdapter implements DateAdapter<ZonedDateTime> {
  readonly locale: string;
  readonly timeZone: string;
  readonly weekStartsOn: WeekDay;
  readonly formatPatterns: TemporalFormats;
  private readonly _formatOverrides: Partial<TemporalFormats>;

  constructor(options: TemporalAdapterOptions = {}) {
    if (typeof globalThis.Temporal === "undefined") {
      throw new TypeError(
        'TemporalAdapter needs the global Temporal: built into Node 26 and recent browsers. Elsewhere, import "@weekwise/adapter-temporal/polyfill" first.'
      );
    }
    this.locale = options.locale ?? "en-GB";
    this.timeZone = options.timeZone ?? Temporal.Now.timeZoneId();
    this.weekStartsOn = firstDayOfWeek(this.locale);
    this._formatOverrides = options.formats ?? {};
    this.formatPatterns = { ...defaultFormats(this.locale), ...options.formats };

    // The calendar destructures adapter methods (`const { format } = adapter`)
    for (
      let proto = Object.getPrototypeOf(this);
      proto && proto !== Object.prototype;
      proto = Object.getPrototypeOf(proto)
    ) {
      for (const name of Object.getOwnPropertyNames(proto)) {
        const descriptor = Object.getOwnPropertyDescriptor(proto, name);
        if (
          name !== "constructor" &&
          typeof descriptor?.value === "function" &&
          !Object.prototype.hasOwnProperty.call(this, name)
        ) {
          Object.defineProperty(this, name, { value: descriptor.value.bind(this), writable: true, configurable: true });
        }
      }
    }
  }

  /** Same settings with another locale, e.g. when the user switches the interface language. */
  public withLocale(locale: string): TemporalAdapter {
    return new TemporalAdapter({ locale, timeZone: this.timeZone, formats: this._formatOverrides });
  }

  /** Same settings in another time zone. */
  public withTimeZone(timeZone: string): TemporalAdapter {
    return new TemporalAdapter({ locale: this.locale, timeZone, formats: this._formatOverrides });
  }

  private _resolve(formatOrPatternKey: TemporalFormat): TemporalFormat {
    return isString(formatOrPatternKey) && formatOrPatternKey in this.formatPatterns
      ? this.formatPatterns[formatOrPatternKey as DateFormatPattern]
      : formatOrPatternKey;
  }

  /**
   * A ZonedDateTime in the adapter's time zone. A ZonedDateTime in another zone, an Instant,
   * a `Date` or a timestamp (milliseconds; nanoseconds as a bigint) is that moment seen from
   * this zone; a PlainDateTime or a PlainDate (at midnight) is that wall-clock time here; a
   * string is ISO 8601: with a zone or an offset it is that moment, without one a wall-clock
   * time here. A date in another calendar (`[u-ca=hebrew]`) is the same day in the ISO one,
   * which the adapter's fields and arithmetic count in.
   */
  private _z(value: TemporalInput = this.getNow()): ZonedDateTime {
    const date = this._zoned(value);
    return date.calendarId === "iso8601" ? date : date.withCalendar("iso8601");
  }

  private _zoned(value: TemporalInput): ZonedDateTime {
    if (value instanceof Temporal.ZonedDateTime) {
      return value.timeZoneId === this.timeZone ? value : value.withTimeZone(this.timeZone);
    }
    if (value instanceof Temporal.Instant) return value.toZonedDateTimeISO(this.timeZone);
    if (value instanceof Temporal.PlainDateTime) return value.toZonedDateTime(this.timeZone);
    if (value instanceof Temporal.PlainDate) return value.toZonedDateTime({ timeZone: this.timeZone });
    if (value instanceof Date) value = value.getTime();
    if (typeof value === "bigint") {
      return Temporal.Instant.fromEpochNanoseconds(value).toZonedDateTimeISO(this.timeZone);
    }
    if (typeof value === "number") {
      return Temporal.Instant.fromEpochMilliseconds(value).toZonedDateTimeISO(this.timeZone);
    }
    if (value.includes("[")) return Temporal.ZonedDateTime.from(value).withTimeZone(this.timeZone);
    if (/T.*(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(value)) {
      return Temporal.Instant.from(value).toZonedDateTimeISO(this.timeZone);
    }
    return Temporal.PlainDateTime.from(value).toZonedDateTime(this.timeZone);
  }

  private _fields(date: ZonedDateTime): DateFields {
    const { year, month, day, hour, minute, second, millisecond } = date;
    return { year, month, day, hour, minute, second, millisecond };
  }

  private _isSame(left: DateInput, right: DateInput | undefined, unit: Unit): boolean {
    const options = { smallestUnit: unit, roundingMode: "trunc" } as const;
    return this._z(left).round(options).equals(this._z(right).round(options));
  }

  public toMillis(date: DateInput): number {
    return this._z(date).epochMilliseconds;
  }

  public fromMillis(millis: number): ZonedDateTime {
    return this._z(millis);
  }

  /** Any date the adapter reads (see {@link TemporalInput}) as a ZonedDateTime in its zone. */
  public from(value: TemporalInput): ZonedDateTime {
    return this._z(value);
  }

  public format(
    date: DateInput,
    formatOrPatternKey: DateFormatPattern | (string & {}) | Intl.DateTimeFormatOptions = "dateTime"
  ) {
    const value = this._z(date);
    return formatPattern(
      this.locale,
      this.timeZone,
      this._resolve(formatOrPatternKey),
      value.epochMilliseconds,
      this._fields(value)
    );
  }

  /** "in 3 days", "1 hour ago": the largest whole unit, in the adapter's locale. */
  public formatDistanceToNow(date: DateInput) {
    const value = this._z(date);
    const now = this.getNow();
    const formatter = new Intl.RelativeTimeFormat(this.locale, { numeric: "auto" });
    const units = ["years", "months", "days", "hours", "minutes", "seconds"] as const;
    const duration = now.until(value, { largestUnit: "years", smallestUnit: "seconds" });
    const unit = units.find((name) => duration[name] !== 0) ?? "seconds";
    return formatter.format(duration[unit], unit);
  }

  public tryFormat(
    date: DateInput,
    formatOrPatternKey: DateFormatPattern | (string & {}) | Intl.DateTimeFormatOptions = "dateTime"
  ) {
    if (!this.isValid(date)) return null;
    return this.format(date, formatOrPatternKey);
  }

  /**
   * Reads a date written in a pattern. Fields the pattern leaves out are taken from today
   * (the date) or are zero (the time).
   */
  public parse(
    dateString: string,
    formatOrPatternKey: DateFormatPattern | (string & {}) | Intl.DateTimeFormatOptions = "dateTime"
  ): ZonedDateTime {
    const result = this.tryParse(dateString, formatOrPatternKey);
    if (!result) throw new RangeError(`Invalid date: ${dateString}`);
    return result;
  }

  public tryParse(
    dateString: string,
    formatOrPatternKey: DateFormatPattern | (string & {}) | Intl.DateTimeFormatOptions = "dateTime"
  ) {
    const fields = parsePattern(this.locale, this._resolve(formatOrPatternKey), dateString);
    if (!fields) return null;
    const today = this.getToday();
    try {
      return Temporal.PlainDateTime.from(
        {
          year: fields.year ?? today.year,
          month: fields.month ?? today.month,
          day: fields.day ?? today.day,
          hour: fields.hour ?? 0,
          minute: fields.minute ?? 0,
          second: fields.second ?? 0,
          millisecond: fields.millisecond ?? 0,
        },
        { overflow: "reject" }
      ).toZonedDateTime(this.timeZone);
    } catch {
      return null;
    }
  }

  public parseISO(date: string): ZonedDateTime {
    return this._z(date);
  }

  public toISO(date: TemporalInput): string {
    return this._z(date).toString({ smallestUnit: "second", timeZoneName: "never", calendarName: "never" });
  }

  public weekDayShortName(value: number): string {
    // 7 January 2024 is a Sunday
    return this.format(
      Temporal.PlainDate.from({ year: 2024, month: 1, day: 7 + value }).toZonedDateTime(this.timeZone),
      "weekdayShort"
    );
  }

  public monthShortName(value: DateInput): string {
    return this.format(value, { month: "short" });
  }

  public monthFullName(value: DateInput): string {
    return this.format(value, { month: "long" });
  }

  // Get
  public getNow(): ZonedDateTime {
    return Temporal.Now.zonedDateTimeISO(this.timeZone);
  }

  public getEndOfMonth(date?: DateInput): ZonedDateTime {
    return this.getStartOfMonth(date).add({ months: 1 }).startOfDay().subtract({ milliseconds: 1 });
  }

  public getWeekDay(date?: DateInput) {
    // Temporal numbers weekdays 1 (Monday) … 7 (Sunday)
    return this._z(date).dayOfWeek % 7;
  }

  public getMonthDay(date?: DateInput): number {
    return this._z(date).day;
  }

  public getYears(date?: DateInput): number {
    return this._z(date).year;
  }

  public getMonths(date?: DateInput) {
    // Temporal months are 1-based
    return this._z(date).month - 1;
  }

  public getHours(date?: DateInput): number {
    return this._z(date).hour;
  }

  public getMinutes(date?: DateInput): number {
    return this._z(date).minute;
  }

  public getSeconds(date?: DateInput): number {
    return this._z(date).second;
  }

  public getMilliseconds(date?: DateInput): number {
    return this._z(date).millisecond;
  }

  public getToday(): ZonedDateTime {
    return this.getNow().startOfDay();
  }

  public getStartOfDay(date?: DateInput): ZonedDateTime {
    return this._z(date).startOfDay();
  }

  public getStartOfMonth(date?: DateInput): ZonedDateTime {
    return this._z(date).with({ day: 1 }).startOfDay();
  }

  public getStartOfWeek(date?: DateInput, weekStart: WeekDay = this.weekStartsOn): ZonedDateTime {
    const value = this._z(date);
    return value.subtract({ days: (this.getWeekDay(value) - weekStart + 7) % 7 }).startOfDay();
  }

  public getEndOfWeek(date?: DateInput, weekStart: WeekDay = this.weekStartsOn): ZonedDateTime {
    return this.getStartOfWeek(date, weekStart).add({ days: 7 }).startOfDay().subtract({ milliseconds: 1 });
  }

  public getStartOfYearPeriod(date?: DateInput, period = 0) {
    const value = this._z(date);
    const year = period ? Math.floor(value.year / period) * period : value.year;
    return value.with({ year, month: 1, day: 1 }).startOfDay();
  }

  public getDifferenceInMinutes(left: DateInput, right: DateInput = this.getNow()): number {
    return Math.trunc((this.toMillis(left) - this.toMillis(right)) / 60_000);
  }

  public addYears(date: DateInput, count: number): ZonedDateTime {
    return this._z(date).add({ years: count });
  }

  public addMonths(date: DateInput, count: number): ZonedDateTime {
    return this._z(date).add({ months: count });
  }

  public addDays(date: DateInput, count: number): ZonedDateTime {
    return this._z(date).add({ days: count });
  }

  public addHours(date: DateInput, count: number): ZonedDateTime {
    return this._z(date).add({ hours: count });
  }

  public addMinutes(date: DateInput, count: number): ZonedDateTime {
    return this._z(date).add({ minutes: count });
  }

  public addSeconds(date: DateInput, count: number): ZonedDateTime {
    return this._z(date).add({ seconds: count });
  }

  public setYears(date: DateInput, year: number): ZonedDateTime {
    return this._z(date).with({ year });
  }

  public setMonths(date: DateInput, month: number): ZonedDateTime {
    return this._z(date).with({ month: month + 1 });
  }

  public setMonthDay(date: DateInput, day: number): ZonedDateTime {
    return this._z(date).with({ day });
  }

  public setHours(date: DateInput, hour: number): ZonedDateTime {
    return this._z(date).with({ hour });
  }

  public setMinutes(date: DateInput, minute: number): ZonedDateTime {
    return this._z(date).with({ minute });
  }

  public setSeconds(date: DateInput, second: number): ZonedDateTime {
    return this._z(date).with({ second });
  }

  public setMilliseconds(date: DateInput, millisecond: number): ZonedDateTime {
    return this._z(date).with({ millisecond, microsecond: 0, nanosecond: 0 });
  }

  public isBefore(date1: DateInput, date2?: DateInput): boolean {
    return Temporal.ZonedDateTime.compare(this._z(date1), this._z(date2)) < 0;
  }

  public isAfter(date1: DateInput, date2?: DateInput): boolean {
    return Temporal.ZonedDateTime.compare(this._z(date1), this._z(date2)) > 0;
  }

  public isValid(date: DateInput): boolean {
    try {
      this._z(date);
      return true;
    } catch {
      return false;
    }
  }

  public isMatch(
    date: string,
    formatOrPatternKey: DateFormatPattern | (string & {}) | Intl.DateTimeFormatOptions = "dateTime"
  ): boolean {
    return this.tryParse(date, formatOrPatternKey) !== null;
  }

  public isToday(date: DateInput): boolean {
    return this._isSame(date, undefined, "day");
  }

  public isSameMonth(left: DateInput, right?: DateInput): boolean {
    const [a, b] = [this._z(left), this._z(right)];
    return a.year === b.year && a.month === b.month;
  }

  public isSameDay(left: DateInput, right?: DateInput): boolean {
    return this._isSame(left, right, "day");
  }

  public isSameYear(left: DateInput, right?: DateInput): boolean {
    return this._z(left).year === this._z(right).year;
  }

  public isSameHour(left: DateInput, right?: DateInput): boolean {
    return this._isSame(left, right, "hour");
  }

  public isSameMinute(left: DateInput, right?: DateInput): boolean {
    return this._isSame(left, right, "minute");
  }

  public isSameSecond(left: DateInput, right?: DateInput): boolean {
    return this._isSame(left, right, "second");
  }

  public isDateInRange(
    date: DateInput,
    isSame: (left: DateInput, right: DateInput) => boolean,
    start?: DateInput,
    end?: DateInput
  ) {
    if (start && end) {
      return isSame(date, start) || isSame(date, end) || (this.isAfter(date, start) && this.isBefore(date, end));
    }
    return (start && isSame(date, start)) || (end && isSame(date, end)) || false;
  }

  public isSameDate(left: DateInput, right?: DateInput) {
    return this.isSameDay(left, right);
  }

  public isSameDateTime(left: DateInput, right?: DateInput) {
    return this.isSameSecond(left, right);
  }

  public isEqual(left: DateInput, right?: DateInput) {
    return Temporal.ZonedDateTime.compare(this._z(left), this._z(right)) === 0;
  }
}
