import {
  addDays,
  addHours,
  addMinutes,
  addMonths,
  addSeconds,
  addYears,
  differenceInMinutes,
  endOfMonth,
  endOfWeek,
  format,
  formatDistanceToNow,
  getDate,
  getDay,
  getHours,
  getMilliseconds,
  getMinutes,
  getMonth,
  getSeconds,
  getTime,
  getYear,
  isAfter,
  isBefore,
  isEqual,
  isMatch,
  isSameDay,
  isSameHour,
  isSameMinute,
  isSameMonth,
  isSameSecond,
  isSameYear,
  isToday,
  isValid,
  parse,
  parseISO,
  setDate,
  setHours,
  setMilliseconds,
  setMinutes,
  setMonth,
  setSeconds,
  setYear,
  startOfDay,
  startOfMonth,
  startOfToday,
  startOfWeek,
  startOfYear,
} from "date-fns";

import { enGB } from "date-fns/locale/en-GB";
import type { Locale } from "date-fns";

import {
  isString,
  type DateAdapter,
  type DateFormatPattern,
  type DateFormatPatterns,
  type WeekDay,
} from "@weekwise/core";

export interface DateFnsAdapterOptions {
  /**
   * date-fns locale: month and weekday names, date/time formats, first day of the week.
   * The calendar picks its interface language by it too. Defaults to `enGB`.
   *
   * @example
   * import { ru } from "date-fns/locale/ru";
   * new DateFnsAdapter({ locale: ru });
   */
  locale?: Locale;
  /** Overrides of the built-in patterns, in date-fns tokens: `{ timeShort: "h:mm a" }`. */
  formats?: Partial<DateFormatPatterns>;
}

/**
 * Built-in patterns. `P`/`PPP` (date) and `p`/`pp` (time) are date-fns localized tokens,
 * so every locale gets its own order, separators and 12/24-hour clock.
 */
const DEFAULT_FORMATS: DateFormatPatterns = {
  dayNum: "dd",
  weekdayLong: "cccc",
  weekdayShort: "EEE",
  monthLong: "LLLL",
  month: "LLL",
  dateTimeShort: "Pp",
  dateTime: "Ppp",
  dateTimeLong: "PPPp",
  date: "P",
  dateLong: "PPP",
  dateShort: "d MMMM",
  time: "pp",
  timeShort: "p",
  timeCompact: "p",
};

/**
 * {@link DateAdapter} implementation backed by date-fns.
 */
export default class DateFnsAdapter implements DateAdapter {
  readonly locale: string;
  readonly weekStartsOn: WeekDay;
  readonly formatPatterns: DateFormatPatterns;
  readonly #locale: Locale;

  constructor(options: DateFnsAdapterOptions = {}) {
    this.#locale = options.locale ?? enGB;
    this.locale = this.#locale.code;
    this.weekStartsOn = this.#locale.options?.weekStartsOn ?? 1;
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
  public withLocale(locale: Locale): DateFnsAdapter {
    return new DateFnsAdapter({ locale, formats: this.#formatOverrides() });
  }

  #formatOverrides(): Partial<DateFormatPatterns> {
    const overrides: Partial<DateFormatPatterns> = {};
    for (const key of Object.keys(DEFAULT_FORMATS) as DateFormatPattern[]) {
      if (this.formatPatterns[key] !== DEFAULT_FORMATS[key]) overrides[key] = this.formatPatterns[key];
    }
    return overrides;
  }

  #isBuildInFormat(format: string): format is DateFormatPattern {
    return format in this.formatPatterns;
  }

  #resolve(formatOrPatternKey: string): string {
    return this.#isBuildInFormat(formatOrPatternKey) ? this.formatPatterns[formatOrPatternKey] : formatOrPatternKey;
  }

  public toMillis(date: Date | number | string): number {
    return getTime(date);
  }

  public fromMillis(millis: number): Date {
    return new Date(millis);
  }

  public format(
    date: Date | number | string,
    formatOrPatternKey: DateFormatPattern | (string & {}) = this.formatPatterns.dateTime
  ) {
    return format(date, this.#resolve(formatOrPatternKey), { locale: this.#locale });
  }

  public formatDistanceToNow(date: Date | number | string) {
    return formatDistanceToNow(date, { locale: this.#locale });
  }

  public tryFormat(
    date: Date | number | string,
    formatOrPatternKey: DateFormatPattern | (string & {}) = this.formatPatterns.dateTime
  ) {
    if (!this.isValid(date)) return null;
    return this.format(date, formatOrPatternKey);
  }

  public parse(
    dateString: string,
    formatOrPatternKey: DateFormatPattern | (string & {}) = this.formatPatterns.dateTime
  ): Date {
    return parse(dateString, this.#resolve(formatOrPatternKey), new Date(), { locale: this.#locale });
  }

  public tryParse(
    dateString: string,
    formatOrPatternKey: DateFormatPattern | (string & {}) = this.formatPatterns.dateTime
  ) {
    if (!this.isValid(dateString)) return null;
    return this.parse(dateString, formatOrPatternKey);
  }

  public parseISO(date: string): Date {
    return parseISO(date);
  }

  public toISO(date: Date | number | string): string {
    // no locale: ISO digits and fields whatever the adapter's locale
    return format(date, "yyyy-MM-dd'T'HH:mm:ssxxx");
  }

  public weekDayShortName(value: number): string {
    // 7 January 2024 is a Sunday
    return this.format(new Date(2024, 0, 7 + value), "weekdayShort");
  }

  public monthShortName(value: string | number | Date): string {
    return format(value, "LLL", { locale: this.#locale });
  }

  public monthFullName(value: string | number | Date): string {
    return format(value, "LLLL", { locale: this.#locale });
  }

  // Get
  public getNow(date?: number | string): Date {
    return date ? new Date(date) : new Date();
  }

  public getEndOfMonth(date: Date | number | string = new Date()): Date {
    return endOfMonth(date);
  }

  public getWeekDay(date: Date | number | string = new Date()) {
    return getDay(date);
  }

  public getMonthDay(date: Date | number | string = new Date()): number {
    return getDate(date);
  }

  public getYears(date: Date | number | string = new Date()): number {
    return getYear(date);
  }

  public getMonths(date: Date | number | string = new Date()) {
    return getMonth(date);
  }

  public getHours(date: Date | number | string = new Date()): number {
    return getHours(date);
  }

  public getMinutes(date: Date | number | string = new Date()): number {
    return getMinutes(date);
  }

  public getSeconds(date: Date | number | string = new Date()): number {
    return getSeconds(date);
  }

  public getMilliseconds(date: Date | number | string = new Date()): number {
    return getMilliseconds(date);
  }

  public getToday(): Date {
    return startOfToday();
  }

  public getStartOfDay(date: Date | number | string = new Date()): Date {
    return startOfDay(date);
  }

  public getStartOfMonth(date: Date | number | string = new Date()): Date {
    return startOfMonth(date);
  }

  public getStartOfWeek(date: Date | number | string = new Date(), weekStart: WeekDay = this.weekStartsOn): Date {
    return startOfWeek(date, { weekStartsOn: weekStart });
  }

  public getEndOfWeek(date: Date | number | string = new Date(), weekStart: WeekDay = this.weekStartsOn): Date {
    return endOfWeek(date, { weekStartsOn: weekStart });
  }

  public getStartOfYearPeriod(date: Date | number | string = new Date(), period = 0) {
    const yearStart = startOfYear(date);
    if (period) {
      return setYear(yearStart, Math.floor(getYear(date) / period) * period);
    }

    return yearStart;
  }

  public getDifferenceInMinutes(left: string | number | Date, right: string | number | Date = new Date()): number {
    return differenceInMinutes(left, right);
  }

  public addYears(date: string | number | Date, count: number): Date {
    return addYears(date, count);
  }

  public addMonths(date: string | number | Date, count: number): Date {
    return addMonths(date, count);
  }

  public addDays(date: string | number | Date, count: number): Date {
    return addDays(date, count);
  }

  public addHours(date: string | number | Date, count: number): Date {
    return addHours(date, count);
  }

  public addMinutes(date: string | number | Date, count: number): Date {
    return addMinutes(date, count);
  }

  public addSeconds(date: string | number | Date, count: number): Date {
    return addSeconds(date, count);
  }

  public setYears(date: string | number | Date, year: number): Date {
    return setYear(date, year);
  }

  public setMonths(date: string | number | Date, month: number): Date {
    return setMonth(date, month);
  }

  public setMonthDay(date: string | number | Date, num: number): Date {
    return setDate(date, num);
  }

  public setHours(date: string | number | Date, hour: number): Date {
    return setHours(date, hour);
  }

  public setMinutes(date: string | number | Date, minute: number): Date {
    return setMinutes(date, minute);
  }

  public setSeconds(date: string | number | Date, second: number): Date {
    return setSeconds(date, second);
  }

  public setMilliseconds(date: string | number | Date, millisecond: number): Date {
    return setMilliseconds(date, millisecond);
  }

  public isBefore(date1: Date | number | string, date2: Date | number | string = new Date()): boolean {
    return isBefore(date1, date2);
  }

  public isAfter(date1: Date | number | string, date2: Date | number | string = new Date()): boolean {
    return isAfter(date1, date2);
  }

  public isValid(date: Date | number | string): boolean {
    if (isValid(date)) return true;
    if (isString(date)) return isValid(this.parseISO(date));
    return false;
  }

  public isMatch(
    date: string,
    formatOrPatternKey: DateFormatPattern | (string & {}) = this.formatPatterns.dateTime
  ): boolean {
    return isMatch(date, this.#resolve(formatOrPatternKey), { locale: this.#locale });
  }

  public isToday(date: Date | number | string): boolean {
    return isToday(date);
  }

  public isSameMonth(left: Date | number | string, right: Date | number | string = new Date()): boolean {
    return isSameMonth(left, right);
  }

  public isSameDay(left: Date | number | string, right: Date | number | string = new Date()): boolean {
    return isSameDay(left, right);
  }

  public isSameYear(left: Date | number | string, right: Date | number | string = new Date()): boolean {
    return isSameYear(left, right);
  }

  public isSameHour(left: Date | number | string, right: Date | number | string = new Date()): boolean {
    return isSameHour(left, right);
  }

  public isSameMinute(left: Date | number | string, right: Date | number | string = new Date()): boolean {
    return isSameMinute(left, right);
  }

  public isSameSecond(left: Date | number | string, right: Date | number | string = new Date()): boolean {
    return isSameSecond(left, right);
  }

  public isDateInRange(
    date: Date | number | string,
    isSame: (left: Date | number | string, right: Date | number | string) => boolean,
    start?: Date | number | string,
    end?: Date | number | string
  ) {
    if (start && end) {
      return isSame(date, start) || isSame(date, end) || (isAfter(date, start) && isBefore(date, end));
    }
    return (start && isSame(date, start)) || (end && isSame(date, end)) || false;
  }

  public isSameDate(left: Date | number | string, right: Date | number | string = new Date()) {
    return [this.isSameYear, this.isSameMonth, this.isSameDay].every((fn) => fn(left, right));
  }

  public isSameDateTime(left: Date | number | string, right: Date | number | string = new Date()) {
    return this.isSameDate(left, right) && [isSameHour, isSameMinute, isSameSecond].every((fn) => fn(left, right));
  }

  public isEqual(left: Date | number | string, right: Date | number | string = new Date()) {
    return isEqual(left, right);
  }
}
