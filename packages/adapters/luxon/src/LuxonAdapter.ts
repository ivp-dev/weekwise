import { DateTime, Info, type DateTimeUnit } from "luxon";

import {
  isString,
  type DateAdapter,
  type DateFormatPattern,
  type DateFormatPatterns,
  type WeekDay,
} from "@weekwise/core";

type DateInput = Date | number | string;

export interface LuxonAdapterOptions {
  /**
   * BCP 47 locale, e.g. `"ru"`, `"en-US"`: month and weekday names, date/time formats and the
   * first day of the week come from the browser's Intl data, so no locale files are imported.
   * The calendar picks its interface language by it too. Defaults to `"en-GB"`.
   *
   * @example
   * new LuxonAdapter({ locale: "ru" });
   */
  locale?: string;
  /**
   * IANA time zone the calendar shows, e.g. `"America/New_York"`: days start at its midnight
   * and times are its wall-clock times. Dates stay `Date`s (moments in time). Defaults to the
   * runtime's zone.
   */
  timeZone?: string;
  /** Overrides of the built-in patterns, in Luxon tokens: `{ timeShort: "h:mm a" }`. */
  formats?: Partial<DateFormatPatterns>;
}

/**
 * Built-in patterns. `D`/`DDD` (date), `t`/`tt` (time) and `f`/`F`/`ff` (date and time) are
 * Luxon macro tokens, so every locale gets its own order, separators and 12/24-hour clock.
 */
const DEFAULT_FORMATS: DateFormatPatterns = {
  dayNum: "dd",
  weekdayLong: "cccc",
  weekdayShort: "ccc",
  monthLong: "LLLL",
  month: "LLL",
  dateTimeShort: "f",
  dateTime: "F",
  dateTimeLong: "ff",
  date: "D",
  dateLong: "DDD",
  dateShort: "d MMMM",
  time: "tt",
  timeShort: "t",
  timeCompact: "t",
};

/**
 * {@link DateAdapter} implementation backed by Luxon.
 */
export default class LuxonAdapter implements DateAdapter {
  readonly locale: string;
  readonly weekStartsOn: WeekDay;
  readonly timeZone?: string;
  readonly formatPatterns: DateFormatPatterns;

  constructor(options: LuxonAdapterOptions = {}) {
    this.locale = options.locale ?? "en-GB";
    this.timeZone = options.timeZone;
    // Luxon numbers weekdays 1 (Monday) … 7 (Sunday)
    this.weekStartsOn = (Info.getStartOfWeek({ locale: this.locale }) % 7) as WeekDay;
    this.formatPatterns = { ...DEFAULT_FORMATS, ...options.formats };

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
  public withLocale(locale: string): LuxonAdapter {
    return new LuxonAdapter({ locale, timeZone: this.timeZone, formats: this._formatOverrides() });
  }

  private _formatOverrides(): Partial<DateFormatPatterns> {
    const overrides: Partial<DateFormatPatterns> = {};
    for (const key of Object.keys(DEFAULT_FORMATS) as DateFormatPattern[]) {
      if (this.formatPatterns[key] !== DEFAULT_FORMATS[key]) overrides[key] = this.formatPatterns[key];
    }
    return overrides;
  }

  private _resolve(formatOrPatternKey: string): string {
    return formatOrPatternKey in this.formatPatterns
      ? this.formatPatterns[formatOrPatternKey as DateFormatPattern]
      : formatOrPatternKey;
  }

  /** Luxon's zone option: the adapter's zone, else the runtime's. */
  private get _zone() {
    return this.timeZone ?? "default";
  }

  /**
   * A Luxon DateTime in the adapter's locale and time zone. Strings are read as ISO 8601,
   * in that zone when they have no offset.
   */
  private _dt(value: DateInput = new Date()): DateTime {
    const options = { zone: this._zone, locale: this.locale };
    return isString(value)
      ? DateTime.fromISO(value, options)
      : typeof value === "number"
        ? DateTime.fromMillis(value, options)
        : DateTime.fromJSDate(value, options);
  }

  private _isSame(left: DateInput, right: DateInput | undefined, unit: DateTimeUnit): boolean {
    return this._dt(left).hasSame(this._dt(right), unit);
  }

  public toMillis(date: DateInput): number {
    return this._dt(date).toMillis();
  }

  public fromMillis(millis: number): Date {
    return new Date(millis);
  }

  public format(date: DateInput, formatOrPatternKey: DateFormatPattern | (string & {}) = this.formatPatterns.dateTime) {
    const value = this._dt(date);
    if (!value.isValid) throw new RangeError("Invalid time value");
    return value.toFormat(this._resolve(formatOrPatternKey));
  }

  public formatDistanceToNow(date: DateInput) {
    return this._dt(date).toRelative() ?? "";
  }

  public tryFormat(
    date: DateInput,
    formatOrPatternKey: DateFormatPattern | (string & {}) = this.formatPatterns.dateTime
  ) {
    if (!this.isValid(date)) return null;
    return this.format(date, formatOrPatternKey);
  }

  public parse(
    dateString: string,
    formatOrPatternKey: DateFormatPattern | (string & {}) = this.formatPatterns.dateTime
  ): Date {
    return DateTime.fromFormat(dateString, this._resolve(formatOrPatternKey), {
      locale: this.locale,
      zone: this._zone,
    }).toJSDate();
  }

  public tryParse(
    dateString: string,
    formatOrPatternKey: DateFormatPattern | (string & {}) = this.formatPatterns.dateTime
  ) {
    const date = this.parse(dateString, formatOrPatternKey);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  public parseISO(date: string): Date {
    return DateTime.fromISO(date, { zone: this._zone }).toJSDate();
  }

  public toISO(date: DateInput): string {
    const iso = this._dt(date).startOf("second").toISO({ suppressMilliseconds: true });
    if (iso === null) throw new RangeError("Invalid time value");
    // Luxon writes UTC as "Z"; the contract always gives the offset
    return iso.replace(/Z$/, "+00:00");
  }

  public weekDayShortName(value: number): string {
    // 7 January 2024 is a Sunday: built in the adapter's zone, where a local midnight can be the day before
    return this.format(
      DateTime.fromObject({ year: 2024, month: 1, day: 7 + value, hour: 12 }, { zone: this._zone }).toJSDate(),
      "weekdayShort"
    );
  }

  public monthShortName(value: DateInput): string {
    return this._dt(value).toFormat("LLL");
  }

  public monthFullName(value: DateInput): string {
    return this._dt(value).toFormat("LLLL");
  }

  // Get
  public getNow(date?: number | string): Date {
    return date ? new Date(date) : new Date();
  }

  public getEndOfMonth(date?: DateInput): Date {
    return this._dt(date).endOf("month").toJSDate();
  }

  public getWeekDay(date?: DateInput) {
    return this._dt(date).weekday % 7;
  }

  public getMonthDay(date?: DateInput): number {
    return this._dt(date).day;
  }

  public getYears(date?: DateInput): number {
    return this._dt(date).year;
  }

  public getMonths(date?: DateInput) {
    // Luxon months are 1-based
    return this._dt(date).month - 1;
  }

  public getHours(date?: DateInput): number {
    return this._dt(date).hour;
  }

  public getMinutes(date?: DateInput): number {
    return this._dt(date).minute;
  }

  public getSeconds(date?: DateInput): number {
    return this._dt(date).second;
  }

  public getMilliseconds(date?: DateInput): number {
    return this._dt(date).millisecond;
  }

  public getToday(): Date {
    return this._dt().startOf("day").toJSDate();
  }

  public getStartOfDay(date?: DateInput): Date {
    return this._dt(date).startOf("day").toJSDate();
  }

  public getStartOfMonth(date?: DateInput): Date {
    return this._dt(date).startOf("month").toJSDate();
  }

  public getStartOfWeek(date?: DateInput, weekStart: WeekDay = this.weekStartsOn): Date {
    const day = this._dt(date).startOf("day");
    return day.minus({ days: ((day.weekday % 7) - weekStart + 7) % 7 }).toJSDate();
  }

  public getEndOfWeek(date?: DateInput, weekStart: WeekDay = this.weekStartsOn): Date {
    return this._dt(this.getStartOfWeek(date, weekStart)).plus({ days: 6 }).endOf("day").toJSDate();
  }

  public getStartOfYearPeriod(date?: DateInput, period = 0) {
    const yearStart = this._dt(date).startOf("year");
    if (period) {
      return yearStart.set({ year: Math.floor(yearStart.year / period) * period }).toJSDate();
    }

    return yearStart.toJSDate();
  }

  public getDifferenceInMinutes(left: DateInput, right?: DateInput): number {
    return Math.trunc(this._dt(left).diff(this._dt(right), "minutes").minutes);
  }

  public addYears(date: DateInput, count: number): Date {
    return this._dt(date).plus({ years: count }).toJSDate();
  }

  public addMonths(date: DateInput, count: number): Date {
    return this._dt(date).plus({ months: count }).toJSDate();
  }

  public addDays(date: DateInput, count: number): Date {
    return this._dt(date).plus({ days: count }).toJSDate();
  }

  public addHours(date: DateInput, count: number): Date {
    return this._dt(date).plus({ hours: count }).toJSDate();
  }

  public addMinutes(date: DateInput, count: number): Date {
    return this._dt(date).plus({ minutes: count }).toJSDate();
  }

  public addSeconds(date: DateInput, count: number): Date {
    return this._dt(date).plus({ seconds: count }).toJSDate();
  }

  public setYears(date: DateInput, year: number): Date {
    return this._dt(date).set({ year }).toJSDate();
  }

  public setMonths(date: DateInput, month: number): Date {
    return this._dt(date)
      .set({ month: month + 1 })
      .toJSDate();
  }

  public setMonthDay(date: DateInput, day: number): Date {
    return this._dt(date).set({ day }).toJSDate();
  }

  public setHours(date: DateInput, hour: number): Date {
    return this._dt(date).set({ hour }).toJSDate();
  }

  public setMinutes(date: DateInput, minute: number): Date {
    return this._dt(date).set({ minute }).toJSDate();
  }

  public setSeconds(date: DateInput, second: number): Date {
    return this._dt(date).set({ second }).toJSDate();
  }

  public setMilliseconds(date: DateInput, millisecond: number): Date {
    return this._dt(date).set({ millisecond }).toJSDate();
  }

  public isBefore(date1: DateInput, date2?: DateInput): boolean {
    return this._dt(date1) < this._dt(date2);
  }

  public isAfter(date1: DateInput, date2?: DateInput): boolean {
    return this._dt(date1) > this._dt(date2);
  }

  public isValid(date: DateInput): boolean {
    return this._dt(date).isValid;
  }

  public isMatch(
    date: string,
    formatOrPatternKey: DateFormatPattern | (string & {}) = this.formatPatterns.dateTime
  ): boolean {
    return DateTime.fromFormat(date, this._resolve(formatOrPatternKey), { locale: this.locale, zone: this._zone })
      .isValid;
  }

  public isToday(date: DateInput): boolean {
    return this._isSame(date, undefined, "day");
  }

  public isSameMonth(left: DateInput, right?: DateInput): boolean {
    return this._isSame(left, right, "month");
  }

  public isSameDay(left: DateInput, right?: DateInput): boolean {
    return this._isSame(left, right, "day");
  }

  public isSameYear(left: DateInput, right?: DateInput): boolean {
    return this._isSame(left, right, "year");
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
    return this._dt(left).toMillis() === this._dt(right).toMillis();
  }
}
