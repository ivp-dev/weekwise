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

import {
  isString,
  type DateAdapter,
  type DateFormatPattern,
  type DateFormatPatterns,
  type Language,
  type WeekDay,
} from "@weekwise/core";

/**
 * {@link DateAdapter} implementation backed by date-fns.
 */
export default class DateFnsAdapter implements DateAdapter {
  constructor(private lang: Language = "en") {
    this.format = this.format.bind(this);
    this.tryFormat = this.tryFormat.bind(this);
    this.parse = this.parse.bind(this);
    this.tryParse = this.tryParse.bind(this);
    this.isMatch = this.isMatch.bind(this);
    this.isValid = this.isValid.bind(this);
    this.isSameDate = this.isSameDate.bind(this);
    this.isSameDateTime = this.isSameDateTime.bind(this);
  }

  get formatPatterns(): DateFormatPatterns {
    switch (this.lang) {
      case "fr":
      case "es":
      case "it":
      case "de":
      case "zh":
      case "nl":
      case "en":
        return {
          dayNum: "dd",
          weekdayLong: "cccc",
          monthLong: "MMMM",
          month: "MMM",
          dateTimeShort: "dd-MM-yyyy HH:mm",
          dateTime: "dd-MM-yyyy HH:mm:ss",
          dateTimeLong: "dd-MM-yyyy 'at' HH:mm",
          date: "dd-MM-yyyy",
          dateLong: "dd MMMM yyyy",
          dateShort: "dd MMMM",
          time: "HH:mm:ss",
          timeShort: "HH:mm",
          timeCompact: "HH'h'mm",
        };
    }
  }

  #isBuildInFormat(format: string): format is DateFormatPattern {
    return format in this.formatPatterns;
  }

  public format(
    date: Date | number | string,
    formatOrPatternKey: DateFormatPattern | (string & {}) = this.formatPatterns.dateTime
  ) {
    let resolvedFormat = formatOrPatternKey;
    if (this.#isBuildInFormat(formatOrPatternKey)) {
      resolvedFormat = this.formatPatterns[formatOrPatternKey];
    }

    return format(date, resolvedFormat);
  }

  public formatDistanceToNow(date: Date | number | string) {
    return formatDistanceToNow(date);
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
    let resolvedFormat = formatOrPatternKey;
    if (this.#isBuildInFormat(formatOrPatternKey)) {
      resolvedFormat = this.formatPatterns[formatOrPatternKey];
    }
    return parse(dateString, resolvedFormat, new Date());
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

  public weekDayShortName(value: number): string {
    return format(new Date(0, 0, value), "E");
  }

  public monthShortName(value: string | number | Date): string {
    return format(value, "MMM");
  }

  public monthFullName(value: string | number | Date): string {
    return format(value, "LLLL");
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

  public getStartOfWeek(date: Date | number | string = new Date(), weekStart: WeekDay = 1): Date {
    return startOfWeek(date, { weekStartsOn: weekStart });
  }

  public getEndOfWeek(date: Date | number | string = new Date(), weekStart: WeekDay = 1): Date {
    return endOfWeek(date, { weekStartsOn: weekStart });
  }

  public getStartOfYearPeriod(date: Date | number | string = new Date(), period = 0) {
    const yearStart = startOfYear(date);
    if (period) {
      return setYear(yearStart, Math.floor(getYear(date) / period) * period);
    }

    return yearStart;
  }

  public getDifferenceInMinutes(
    left: string | number | Date,
    right: string | number | Date = new Date()
  ): number {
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

  public isBefore(
    date1: Date | number | string,
    date2: Date | number | string = new Date()
  ): boolean {
    return isBefore(date1, date2);
  }

  public isAfter(
    date1: Date | number | string,
    date2: Date | number | string = new Date()
  ): boolean {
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
    let resolvedFormat = formatOrPatternKey;
    if (this.#isBuildInFormat(formatOrPatternKey)) {
      resolvedFormat = this.formatPatterns[formatOrPatternKey];
    }

    return isMatch(date, resolvedFormat);
  }

  public isToday(date: Date | number | string): boolean {
    return isToday(date);
  }

  public isSameMonth(
    left: Date | number | string,
    right: Date | number | string = new Date()
  ): boolean {
    return isSameMonth(left, right);
  }

  public isSameDay(
    left: Date | number | string,
    right: Date | number | string = new Date()
  ): boolean {
    return isSameDay(left, right);
  }

  public isSameYear(
    left: Date | number | string,
    right: Date | number | string = new Date()
  ): boolean {
    return isSameYear(left, right);
  }

  public isSameHour(
    left: Date | number | string,
    right: Date | number | string = new Date()
  ): boolean {
    return isSameHour(left, right);
  }

  public isSameMinute(
    left: Date | number | string,
    right: Date | number | string = new Date()
  ): boolean {
    return isSameMinute(left, right);
  }

  public isSameSecond(
    left: Date | number | string,
    right: Date | number | string = new Date()
  ): boolean {
    return isSameSecond(left, right);
  }

  public isDateInRange(
    date: Date | number | string,
    isSame: (left: Date | number | string, right: Date | number | string) => boolean,
    start?: Date | number | string,
    end?: Date | number | string
  ) {
    if (start && end) {
      return (
        isSame(date, start) || isSame(date, end) || (isAfter(date, start) && isBefore(date, end))
      );
    }
    return (start && isSame(date, start)) || (end && isSame(date, end)) || false;
  }

  public isSameDate(left: Date | number | string, right: Date | number | string = new Date()) {
    return [this.isSameYear, this.isSameMonth, this.isSameDay].every((fn) => fn(left, right));
  }

  public isSameDateTime(left: Date | number | string, right: Date | number | string = new Date()) {
    return (
      this.isSameDate(left, right) &&
      [isSameHour, isSameMinute, isSameSecond].every((fn) => fn(left, right))
    );
  }

  public isEqual(left: Date | number | string, right: Date | number | string = new Date()) {
    return isEqual(left, right);
  }
}
