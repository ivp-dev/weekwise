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

/**
 * A date the adapter accepts: its own date type, a timestamp in milliseconds, or an ISO 8601
 * string (read in the adapter's time zone when it has no offset).
 */
export type DateInput<TDate = Date> = TDate | number | string;

declare const calendarDateBrand: unique symbol;

/**
 * A date of whatever type the adapter works with (`Date`, `Temporal.ZonedDateTime`…). The UI
 * packages type their internals with it, so that only the adapter reads or changes dates.
 */
export type CalendarDate = { readonly [calendarDateBrand]: true };

type FormatFunction<TDate, Result = string> = (
  date: DateInput<TDate>,
  formatPattern?: DateFormatPattern | (string & {})
) => Result;

type IsMatchFunction<TDate> = (
  dateString: string,
  formatPattern?: DateFormatPattern | (string & {}),
  date?: TDate
) => boolean;

/**
 * Contract every date library adapter must implement.
 * The calendar never touches a date library directly, nor the dates themselves: it only
 * calls these methods, so any library (date-fns, dayjs, luxon, Temporal…) and any date type
 * (`TDate`) can be plugged in.
 */
export interface DateUtils<TDate = Date> {
  /**
   * BCP 47 code of the locale dates are formatted in, e.g. `"en-GB"`, `"ru"`.
   * The calendar also picks its interface language and heading formats by it.
   */
  readonly locale: string;
  /** First day of the week in this locale; the default for the calendar's `startWeek`. */
  readonly weekStartsOn: WeekDay;
  /**
   * IANA time zone the adapter reads and builds dates in, e.g. `"Europe/Berlin"`;
   * `undefined` for the runtime's own zone. Headings formatted with `Intl` use it too.
   */
  readonly timeZone?: string;
  /** Milliseconds since the Unix epoch: keys, sorting and timers. */
  toMillis: (date: DateInput<TDate>) => number;
  /** The date at a number of milliseconds since the Unix epoch. */
  fromMillis: (millis: number) => TDate;
  format: FormatFunction<TDate>;
  formatDistanceToNow: (date: DateInput<TDate>) => string;
  tryFormat: FormatFunction<TDate, string | null>;
  tryParse: (dateString: string, formatPattern?: DateFormatPattern | (string & {})) => TDate | null;
  parse: (dateString: string, formatPattern?: DateFormatPattern | (string & {})) => TDate;
  parseISO: (dateString: string) => TDate;
  /**
   * ISO 8601 to the second, with the offset of the adapter's time zone at that moment:
   * `"2026-12-08T15:00:00+01:00"`; UTC is `"+00:00"`, not `"Z"`. It reads back the same
   * moment with {@link parseISO} or any other ISO parser.
   */
  toISO: (date: DateInput<TDate>) => string;
  weekDayShortName: (value: number) => string;
  monthShortName: (value: DateInput<TDate>) => string;
  monthFullName: (value: DateInput<TDate>) => string;
  // Get
  getWeekDay: (value?: DateInput<TDate>) => number;
  getMonthDay: (value?: DateInput<TDate>) => number;
  getMilliseconds: (value?: DateInput<TDate>) => number;
  getSeconds: (value?: DateInput<TDate>) => number;
  getMinutes: (value?: DateInput<TDate>) => number;
  getHours: (value?: DateInput<TDate>) => number;
  getMonths: (value?: DateInput<TDate>) => number;
  getYears: (value?: DateInput<TDate>) => number;
  getNow: () => TDate;
  getEndOfMonth: (value?: DateInput<TDate>) => TDate;
  getToday: () => TDate;
  getStartOfDay: (date?: DateInput<TDate>) => TDate;
  getStartOfMonth: (date?: DateInput<TDate>) => TDate;
  getStartOfWeek: (date?: DateInput<TDate>, startWeek?: WeekDay) => TDate;
  getEndOfWeek: (date?: DateInput<TDate>, startWeek?: WeekDay) => TDate;
  getStartOfYearPeriod: (date?: DateInput<TDate>, period?: number) => TDate;
  getDifferenceInMinutes: (left: DateInput<TDate>, right?: DateInput<TDate>) => number;
  // Set
  addYears: (value: DateInput<TDate>, diff: number) => TDate;
  addMonths: (value: DateInput<TDate>, diff: number) => TDate;
  addDays: (value: DateInput<TDate>, diff: number) => TDate;
  addHours: (value: DateInput<TDate>, diff: number) => TDate;
  addMinutes: (value: DateInput<TDate>, diff: number) => TDate;
  addSeconds: (value: DateInput<TDate>, diff: number) => TDate;
  setYears: (value: DateInput<TDate>, year: number) => TDate;
  setMonths: (value: DateInput<TDate>, month: number) => TDate;
  setMonthDay: (value: DateInput<TDate>, date: number) => TDate;
  setHours: (value: DateInput<TDate>, hour: number) => TDate;
  setMinutes: (value: DateInput<TDate>, minute: number) => TDate;
  setSeconds: (value: DateInput<TDate>, second: number) => TDate;
  setMilliseconds: (value: DateInput<TDate>, millisecond: number) => TDate;
  // Compare
  isBefore: (date1: DateInput<TDate>, date2?: DateInput<TDate>) => boolean;
  isAfter: (date1: DateInput<TDate>, date2?: DateInput<TDate>) => boolean;
  isMatch: IsMatchFunction<TDate>;
  isValid: (date: DateInput<TDate>) => boolean;
  isToday: (date: DateInput<TDate>) => boolean;
  isSameMonth: (left: DateInput<TDate>, right?: DateInput<TDate>) => boolean;
  isSameYear: (left: DateInput<TDate>, right?: DateInput<TDate>) => boolean;
  isSameDay: (left: DateInput<TDate>, right?: DateInput<TDate>) => boolean;
  isSameHour: (left: DateInput<TDate>, right?: DateInput<TDate>) => boolean;
  isSameMinute: (left: DateInput<TDate>, right?: DateInput<TDate>) => boolean;
  isSameSecond: (left: DateInput<TDate>, right?: DateInput<TDate>) => boolean;
  isSameDate: (left: DateInput<TDate>, right?: DateInput<TDate>) => boolean;
  isSameDateTime: (left: DateInput<TDate>, right?: DateInput<TDate>) => boolean;
  isDateInRange: (
    date: DateInput<TDate>,
    isSame: (left: DateInput<TDate>, right: DateInput<TDate>) => boolean,
    start?: DateInput<TDate>,
    end?: DateInput<TDate>
  ) => boolean;
  isEqual: (left: DateInput<TDate>, right?: DateInput<TDate>) => boolean;
}

/** Alias of {@link DateUtils}: the interface a date adapter implements. */
export type DateAdapter<TDate = Date> = DateUtils<TDate>;
