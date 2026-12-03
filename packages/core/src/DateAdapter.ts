/** Day of the week: 0 = Sunday … 6 = Saturday. */
export type WeekDay = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type DateFormatPatterns = {
  dayNum: string;
  weekdayLong: string;
  /** Weekday in column headers: "Mon", "пнд". */
  weekdayShort: string;
  month: string;
  monthLong: string;
  dateTimeShort: string;
  dateTime: string;
  dateTimeLong: string;
  date: string;
  dateLong: string;
  dateShort: string;
  time: string;
  timeShort: string;
  timeCompact: string;
};

export type DateFormatPattern = keyof DateFormatPatterns;

type FormatFunction<Result = string> = (
  date: Date | number | string,
  formatPattern?: DateFormatPattern | (string & {})
) => Result;

type IsMatchFunction = (
  dateString: string,
  formatPattern?: DateFormatPattern | (string & {}),
  date?: Date
) => boolean;

/**
 * Contract every date library adapter must implement.
 * The calendar never touches a date library directly: it only calls these methods,
 * so any library (date-fns, dayjs, luxon, Temporal…) can be plugged in.
 */
export interface DateUtils {
  /**
   * BCP 47 code of the locale dates are formatted in, e.g. `"en-GB"`, `"ru"`.
   * The calendar also picks its interface language and heading formats by it.
   */
  readonly locale: string;
  /** First day of the week in this locale; the default for the calendar's `startWeek`. */
  readonly weekStartsOn: WeekDay;
  format: FormatFunction;
  formatDistanceToNow: (date: Date | number | string) => string;
  tryFormat: FormatFunction<string | null>;
  tryParse: (dateString: string, formatPattern?: DateFormatPattern | (string & {})) => Date | null;
  parse: (dateString: string, formatPattern?: DateFormatPattern | (string & {})) => Date;
  parseISO: (dateString: string) => Date;
  weekDayShortName: (value: number) => string;
  monthShortName: (value: Date | number | string) => string;
  monthFullName: (value: Date | number | string) => string;
  // Get
  getWeekDay: (value?: Date | number | string) => number;
  getMonthDay: (value?: Date | number | string) => number;
  getMilliseconds: (value?: Date | number | string) => number;
  getSeconds: (value?: Date | number | string) => number;
  getMinutes: (value?: Date | number | string) => number;
  getHours: (value?: Date | number | string) => number;
  getMonths: (value?: Date | number | string) => number;
  getYears: (value?: Date | number | string) => number;
  getNow: () => Date;
  getEndOfMonth: (value?: Date | number | string) => Date;
  getToday: () => Date;
  getStartOfDay: (date?: Date | number | string) => Date;
  getStartOfMonth: (date?: Date | number | string) => Date;
  getStartOfWeek: (date?: Date | number | string, startWeek?: WeekDay) => Date;
  getEndOfWeek: (date?: Date | number | string, startWeek?: WeekDay) => Date;
  getStartOfYearPeriod: (date?: Date | number | string, period?: number) => Date;
  getDifferenceInMinutes: (left: Date | number | string, right?: Date | number | string) => number;
  // Set
  addYears: (value: Date | number | string, diff: number) => Date;
  addMonths: (value: Date | number | string, diff: number) => Date;
  addDays: (value: Date | number | string, diff: number) => Date;
  addHours: (value: Date | number | string, diff: number) => Date;
  addMinutes: (value: Date | number | string, diff: number) => Date;
  addSeconds: (value: Date | number | string, diff: number) => Date;
  setYears: (value: Date | number | string, year: number) => Date;
  setMonths: (value: Date | number | string, month: number) => Date;
  setMonthDay: (value: Date | number | string, date: number) => Date;
  setHours: (value: Date | number | string, hour: number) => Date;
  setMinutes: (value: Date | number | string, minute: number) => Date;
  setSeconds: (value: Date | number | string, second: number) => Date;
  setMilliseconds: (value: Date | number | string, millisecond: number) => Date;
  // Compare
  isBefore: (date1: Date | number | string, date2?: Date | number | string) => boolean;
  isAfter: (date1: Date | number | string, date2?: Date | number | string) => boolean;
  isMatch: IsMatchFunction;
  isValid: (date: Date | number | string) => boolean;
  isToday: (date: Date | number | string) => boolean;
  isSameMonth: (left: Date | number | string, right?: Date | number | string) => boolean;
  isSameYear: (left: Date | number | string, right?: Date | number | string) => boolean;
  isSameDay: (left: Date | number | string, right?: Date | number | string) => boolean;
  isSameHour: (left: Date | number | string, right?: Date | number | string) => boolean;
  isSameMinute: (left: Date | number | string, right?: Date | number | string) => boolean;
  isSameSecond: (left: Date | number | string, right?: Date | number | string) => boolean;
  isSameDate: (left: Date | number | string, right?: Date | number | string) => boolean;
  isSameDateTime: (left: Date | number | string, right?: Date | number | string) => boolean;
  isDateInRange: (
    date: Date | number | string,
    isSame: (left: Date | number | string, right: Date | number | string) => boolean,
    start?: Date | number | string,
    end?: Date | number | string
  ) => boolean;
  isEqual: (left: Date | number | string, right?: Date | number | string) => boolean;
}

/** Alias of {@link DateUtils}: the interface a date adapter implements. */
export type DateAdapter = DateUtils;
