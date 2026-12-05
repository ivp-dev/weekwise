import dayjs, { type Dayjs, type OpUnitType } from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import localizedFormat from "dayjs/plugin/localizedFormat";
import relativeTime from "dayjs/plugin/relativeTime";
import enGB from "dayjs/locale/en-gb";

import {
  isString,
  type DateAdapter,
  type DateFormatPattern,
  type DateFormatPatterns,
  type WeekDay,
} from "@weekwise/core";

// Registered on the app's dayjs instance: these plugins only add methods and options
dayjs.extend(customParseFormat);
dayjs.extend(localizedFormat);
dayjs.extend(relativeTime);

type DateInput = Date | number | string;

/** A Day.js locale object, e.g. the default export of `dayjs/locale/ru`. */
export type DayjsLocale = ILocale;

export interface DayjsAdapterOptions {
  /**
   * Day.js locale object: month and weekday names, date/time formats, first day of the week.
   * The calendar picks its interface language by it too. Defaults to `en-gb`.
   * The adapter registers it with Day.js without changing the global locale.
   *
   * @example
   * import ru from "dayjs/locale/ru";
   * new DayjsAdapter({ locale: ru });
   */
  locale?: DayjsLocale;
  /** Overrides of the built-in patterns, in Day.js tokens: `{ timeShort: "h:mm A" }`. */
  formats?: Partial<DateFormatPatterns>;
}

/**
 * Built-in patterns. `L`/`LL` (date) and `LT`/`LTS` (time) are Day.js localized tokens,
 * so every locale gets its own order, separators and 12/24-hour clock.
 */
const DEFAULT_FORMATS: DateFormatPatterns = {
  dayNum: "DD",
  weekdayLong: "dddd",
  weekdayShort: "ddd",
  monthLong: "MMMM",
  month: "MMM",
  dateTimeShort: "L LT",
  dateTime: "L LTS",
  dateTimeLong: "LLL",
  date: "L",
  dateLong: "LL",
  dateShort: "D MMMM",
  time: "LTS",
  timeShort: "LT",
  timeCompact: "LT",
};

/** `"en-gb"` → `"en-GB"`, `"zh-cn"` → `"zh-CN"`; Day.js's base `"en"` is US English. */
function toLanguageTag(name: string): string {
  if (name === "en") return "en-US";
  try {
    return Intl.getCanonicalLocales(name)[0] ?? name;
  } catch {
    return name;
  }
}

/**
 * {@link DateAdapter} implementation backed by Day.js.
 */
export default class DayjsAdapter implements DateAdapter {
  readonly locale: string;
  readonly weekStartsOn: WeekDay;
  readonly formatPatterns: DateFormatPatterns;
  private readonly _locale: DayjsLocale;
  private readonly _localeName: string;

  constructor(options: DayjsAdapterOptions = {}) {
    this._locale = options.locale ?? enGB;
    this._localeName = dayjs.locale(this._locale, undefined, true);
    this.locale = toLanguageTag(this._locale.name);
    this.weekStartsOn = ((this._locale.weekStart ?? 0) % 7) as WeekDay;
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
  public withLocale(locale: DayjsLocale): DayjsAdapter {
    return new DayjsAdapter({ locale, formats: this._formatOverrides() });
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

  /** A Day.js object in the adapter's locale. Strings are read as ISO 8601 in local time. */
  private _d(value: DateInput = new Date()): Dayjs {
    return dayjs(value).locale(this._localeName);
  }

  private _isSame(left: DateInput, right: DateInput | undefined, unit: OpUnitType): boolean {
    return this._d(left).isSame(this._d(right), unit);
  }

  public toMillis(date: DateInput): number {
    return this._d(date).valueOf();
  }

  public fromMillis(millis: number): Date {
    return new Date(millis);
  }

  public format(date: DateInput, formatOrPatternKey: DateFormatPattern | (string & {}) = this.formatPatterns.dateTime) {
    const value = this._d(date);
    if (!value.isValid()) throw new RangeError("Invalid time value");
    return value.format(this._resolve(formatOrPatternKey));
  }

  public formatDistanceToNow(date: DateInput) {
    return this._d(date).fromNow(true);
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
    return dayjs(dateString, this._resolve(formatOrPatternKey), this._localeName).toDate();
  }

  public tryParse(
    dateString: string,
    formatOrPatternKey: DateFormatPattern | (string & {}) = this.formatPatterns.dateTime
  ) {
    const date = this.parse(dateString, formatOrPatternKey);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  public parseISO(date: string): Date {
    return dayjs(date).toDate();
  }

  public toISO(date: DateInput): string {
    const value = dayjs(date);
    if (!value.isValid()) throw new RangeError("Invalid time value");
    // no locale: ISO digits whatever the adapter's locale
    return value.format("YYYY-MM-DDTHH:mm:ssZ");
  }

  public weekDayShortName(value: number): string {
    // 7 January 2024 is a Sunday
    return this.format(new Date(2024, 0, 7 + value), "weekdayShort");
  }

  public monthShortName(value: DateInput): string {
    return this._d(value).format("MMM");
  }

  public monthFullName(value: DateInput): string {
    return this._d(value).format("MMMM");
  }

  // Get
  public getNow(date?: number | string): Date {
    return date ? new Date(date) : new Date();
  }

  public getEndOfMonth(date?: DateInput): Date {
    return this._d(date).endOf("month").toDate();
  }

  public getWeekDay(date?: DateInput) {
    return this._d(date).day();
  }

  public getMonthDay(date?: DateInput): number {
    return this._d(date).date();
  }

  public getYears(date?: DateInput): number {
    return this._d(date).year();
  }

  public getMonths(date?: DateInput) {
    return this._d(date).month();
  }

  public getHours(date?: DateInput): number {
    return this._d(date).hour();
  }

  public getMinutes(date?: DateInput): number {
    return this._d(date).minute();
  }

  public getSeconds(date?: DateInput): number {
    return this._d(date).second();
  }

  public getMilliseconds(date?: DateInput): number {
    return this._d(date).millisecond();
  }

  public getToday(): Date {
    return this._d().startOf("day").toDate();
  }

  public getStartOfDay(date?: DateInput): Date {
    return this._d(date).startOf("day").toDate();
  }

  public getStartOfMonth(date?: DateInput): Date {
    return this._d(date).startOf("month").toDate();
  }

  public getStartOfWeek(date?: DateInput, weekStart: WeekDay = this.weekStartsOn): Date {
    const day = this._d(date).startOf("day");
    return day.subtract((day.day() - weekStart + 7) % 7, "day").toDate();
  }

  public getEndOfWeek(date?: DateInput, weekStart: WeekDay = this.weekStartsOn): Date {
    return dayjs(this.getStartOfWeek(date, weekStart)).add(6, "day").endOf("day").toDate();
  }

  public getStartOfYearPeriod(date?: DateInput, period = 0) {
    const yearStart = this._d(date).startOf("year");
    if (period) {
      return yearStart.year(Math.floor(yearStart.year() / period) * period).toDate();
    }

    return yearStart.toDate();
  }

  public getDifferenceInMinutes(left: DateInput, right?: DateInput): number {
    return this._d(left).diff(this._d(right), "minute");
  }

  public addYears(date: DateInput, count: number): Date {
    return this._d(date).add(count, "year").toDate();
  }

  public addMonths(date: DateInput, count: number): Date {
    return this._d(date).add(count, "month").toDate();
  }

  public addDays(date: DateInput, count: number): Date {
    return this._d(date).add(count, "day").toDate();
  }

  public addHours(date: DateInput, count: number): Date {
    return this._d(date).add(count, "hour").toDate();
  }

  public addMinutes(date: DateInput, count: number): Date {
    return this._d(date).add(count, "minute").toDate();
  }

  public addSeconds(date: DateInput, count: number): Date {
    return this._d(date).add(count, "second").toDate();
  }

  public setYears(date: DateInput, year: number): Date {
    return this._d(date).year(year).toDate();
  }

  public setMonths(date: DateInput, month: number): Date {
    return this._d(date).month(month).toDate();
  }

  public setMonthDay(date: DateInput, num: number): Date {
    return this._d(date).date(num).toDate();
  }

  public setHours(date: DateInput, hour: number): Date {
    return this._d(date).hour(hour).toDate();
  }

  public setMinutes(date: DateInput, minute: number): Date {
    return this._d(date).minute(minute).toDate();
  }

  public setSeconds(date: DateInput, second: number): Date {
    return this._d(date).second(second).toDate();
  }

  public setMilliseconds(date: DateInput, millisecond: number): Date {
    return this._d(date).millisecond(millisecond).toDate();
  }

  public isBefore(date1: DateInput, date2?: DateInput): boolean {
    return this._d(date1).isBefore(this._d(date2));
  }

  public isAfter(date1: DateInput, date2?: DateInput): boolean {
    return this._d(date1).isAfter(this._d(date2));
  }

  public isValid(date: DateInput): boolean {
    if (isString(date)) return !Number.isNaN(this.parseISO(date).getTime());
    return this._d(date).isValid();
  }

  public isMatch(
    date: string,
    formatOrPatternKey: DateFormatPattern | (string & {}) = this.formatPatterns.dateTime
  ): boolean {
    return dayjs(date, this._resolve(formatOrPatternKey), this._localeName, true).isValid();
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
    return this._d(left).valueOf() === this._d(right).valueOf();
  }
}
