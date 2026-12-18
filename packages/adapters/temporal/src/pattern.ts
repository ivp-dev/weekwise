/**
 * Date patterns for the Temporal adapter. Temporal itself has no format strings, so a
 * pattern is either `Intl.DateTimeFormat` options (localized: order, separators and clock
 * come from the locale) or a string of tokens:
 *
 * | Token | Meaning | Example |
 * | --- | --- | --- |
 * | `yyyy`, `yy` | year | `2024`, `24` |
 * | `M`, `MM` | month number | `5`, `05` |
 * | `MMM`, `MMMM` | month name in a date (genitive where a language has it) | `May`, `мая` |
 * | `LLL`, `LLLL` | month name on its own | `May`, `май` |
 * | `d`, `dd` | day of the month | `5`, `05` |
 * | `EEE`, `EEEE`, `EEEEE` | weekday: short, long, narrow | `Wed`, `Wednesday`, `W` |
 * | `H`, `HH` | hour 0–23 | `9`, `09` |
 * | `h`, `hh` | hour 1–12 | `9`, `09` |
 * | `m`, `mm`, `s`, `ss`, `SSS` | minutes, seconds, milliseconds | `05`, `07`, `123` |
 * | `a` | day period | `AM`, `PM` |
 * | `'text'` | literal text (`''` for a quote) | |
 *
 * Patterns compile to segments that both format and parse dates.
 */

export type TemporalFormat = string | Intl.DateTimeFormatOptions;

type Field =
  "year" | "month" | "day" | "weekday" | "hour" | "hour12" | "minute" | "second" | "millisecond" | "dayPeriod";

type Segment =
  | { kind: "literal"; text: string }
  | {
      kind: "field";
      field: Field;
      /** Zero-padded width of a number; 0 for no padding. */
      width: number;
      /** Two-digit year. */
      short?: boolean;
      /** Intl options of a field written as text (month and weekday names, day periods). */
      text?: Intl.DateTimeFormatOptions;
    };

/** Wall-clock fields of a date in the adapter's time zone. */
export interface DateFields {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * An `Intl` formatter in the Gregorian calendar: the adapter's fields are ISO, so names and
 * numbers must be too. Some locales default to their own calendar (`fa` to the Persian one,
 * `th` to the Buddhist era), which would name another month than the grid shows.
 */
export function intlFormatter(locale: string, timeZone: string, options: Intl.DateTimeFormatOptions) {
  const key = `${locale}|${timeZone}|${JSON.stringify(options)}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    const resolved = { ...options, calendar: "gregory", timeZone };
    try {
      formatter = new Intl.DateTimeFormat(locale, resolved);
    } catch {
      formatter = new Intl.DateTimeFormat("en", resolved);
    }
    formatters.set(key, formatter);
  }
  return formatter;
}

const digitMaps = new Map<string, Map<string, string>>();

/**
 * The text with the locale's digits written as Latin ones: `Intl` writes `fa` dates as
 * "۱۵/۰۵/۲۰۲۴", `ar-EG` as "١٥/٠٥/٢٠٢٤". Latin digits stay as they are, so both read.
 */
function latinDigits(locale: string, text: string): string {
  const digits = digitMaps.get(locale) ?? localeDigits(locale);
  digitMaps.set(locale, digits);
  return digits.size === 0 ? text : text.replace(/\p{Nd}/gu, (char) => digits.get(char) ?? char);
}

/** The locale's own digits, other than Latin ones, mapped to Latin ones. */
function localeDigits(locale: string): Map<string, string> {
  const digits = new Map<string, string>();
  let written: string[] = [];
  try {
    written = new Intl.NumberFormat(locale, { useGrouping: false }).format(1234567890).match(/\p{Nd}/gu) ?? [];
  } catch {
    // an unknown locale writes Latin digits
  }
  for (const [idx, char] of written.entries()) {
    const latin = String((idx + 1) % 10);
    if (char !== latin) digits.set(char, latin);
  }
  return digits;
}

const TOKEN = /'(?:[^']|'')*'|y+|M+|L+|d+|E+|c+|H+|h+|m+|s+|S+|a+/g;

function tokenSegment(token: string): Segment {
  const n = token.length;
  switch (token[0]) {
    case "y":
      return { kind: "field", field: "year", width: n === 2 ? 2 : 0, short: n === 2 };
    case "M":
    case "L":
      if (n <= 2) return { kind: "field", field: "month", width: n === 2 ? 2 : 0 };
      // a month name in a date takes the grammatical case of a date ("15 мая")
      return {
        kind: "field",
        field: "month",
        width: 0,
        text:
          token[0] === "M"
            ? { month: n === 3 ? "short" : "long", day: "numeric" }
            : { month: n === 3 ? "short" : "long" },
      };
    case "d":
      return { kind: "field", field: "day", width: n === 2 ? 2 : 0 };
    case "E":
    case "c":
      return {
        kind: "field",
        field: "weekday",
        width: 0,
        text: { weekday: n >= 5 ? "narrow" : n === 4 ? "long" : "short" },
      };
    case "H":
      return { kind: "field", field: "hour", width: n === 2 ? 2 : 0 };
    case "h":
      return { kind: "field", field: "hour12", width: n === 2 ? 2 : 0 };
    case "m":
      return { kind: "field", field: "minute", width: n === 2 ? 2 : 0 };
    case "s":
      return { kind: "field", field: "second", width: n === 2 ? 2 : 0 };
    case "S":
      return { kind: "field", field: "millisecond", width: 3 };
    case "a":
      return { kind: "field", field: "dayPeriod", width: 0, text: { hour: "numeric", hour12: true } };
    default:
      return { kind: "literal", text: token.slice(1, -1).replaceAll("''", "'") };
  }
}

/** Segments of a token string: fields and the literal text between them. */
function compileTokens(pattern: string): Segment[] {
  const segments: Segment[] = [];
  let last = 0;
  for (const match of pattern.matchAll(TOKEN)) {
    if (match.index > last) segments.push({ kind: "literal", text: pattern.slice(last, match.index) });
    segments.push(tokenSegment(match[0]));
    last = match.index + match[0].length;
  }
  if (last < pattern.length) segments.push({ kind: "literal", text: pattern.slice(last) });
  return segments;
}

/** A date whose fields are all different, to tell them apart in `formatToParts`. */
const SAMPLE = Date.UTC(2024, 10, 23, 15, 47, 39);

/** Segments of localized options, in the order and with the separators the locale uses. */
function compileIntl(locale: string, options: Intl.DateTimeFormatOptions): Segment[] {
  const formatter = intlFormatter(locale, "UTC", options);
  const { hourCycle } = formatter.resolvedOptions();
  const twoDigits = (value: string) => (value.length === 2 && value.startsWith("0") ? 2 : 0);
  return formatter.formatToParts(SAMPLE).map(({ type, value: written }): Segment => {
    const value = latinDigits(locale, written);
    switch (type) {
      case "year":
        return { kind: "field", field: "year", width: 0, short: value.length === 2 };
      case "month":
        return /^\d+$/.test(value)
          ? { kind: "field", field: "month", width: options.month === "2-digit" ? 2 : 0 }
          : { kind: "field", field: "month", width: 0, text: { ...options, month: options.month ?? "long" } };
      case "day":
        return { kind: "field", field: "day", width: options.day === "2-digit" || twoDigits(value) ? 2 : 0 };
      case "weekday":
        return { kind: "field", field: "weekday", width: 0, text: { weekday: options.weekday ?? "long" } };
      case "hour":
        return {
          kind: "field",
          field: hourCycle === "h11" || hourCycle === "h12" ? "hour12" : "hour",
          width: options.hour === "2-digit" ? 2 : 0,
        };
      case "minute":
        return { kind: "field", field: "minute", width: 2 };
      case "second":
        return { kind: "field", field: "second", width: 2 };
      case "fractionalSecond":
        return { kind: "field", field: "millisecond", width: 3 };
      case "dayPeriod":
        return { kind: "field", field: "dayPeriod", width: 0, text: { hour: "numeric", hour12: true } };
      default:
        return { kind: "literal", text: written };
    }
  });
}

const compiled = new Map<string, Segment[]>();

function compile(locale: string, pattern: TemporalFormat): Segment[] {
  const key = `${locale}|${typeof pattern === "string" ? pattern : JSON.stringify(pattern)}`;
  let segments = compiled.get(key);
  if (!segments) {
    segments = typeof pattern === "string" ? compileTokens(pattern) : compileIntl(locale, pattern);
    compiled.set(key, segments);
  }
  return segments;
}

/** The text of a field written as a word, taken from `Intl` for the date at `millis`. */
function fieldText(
  locale: string,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
  field: Field,
  millis: number
) {
  const type = field === "hour12" ? "hour" : field;
  const parts = intlFormatter(locale, timeZone, options).formatToParts(millis);
  return parts.find((part) => part.type === type)?.value ?? "";
}

function pad(value: number, width: number) {
  return String(value).padStart(width, "0");
}

/**
 * Formats a date. Localized options go straight to `Intl` (the result is exactly what the
 * locale writes); token strings are put together field by field.
 */
export function formatPattern(
  locale: string,
  timeZone: string,
  pattern: TemporalFormat,
  millis: number,
  fields: DateFields
): string {
  if (typeof pattern !== "string") {
    return intlFormatter(locale, timeZone, pattern).format(millis);
  }
  return compile(locale, pattern)
    .map((segment) => {
      if (segment.kind === "literal") return segment.text;
      if (segment.text) return fieldText(locale, timeZone, segment.text, segment.field, millis);
      switch (segment.field) {
        case "year":
          return segment.short ? pad(fields.year % 100, 2) : pad(fields.year, segment.width);
        case "month":
          return pad(fields.month, segment.width);
        case "day":
          return pad(fields.day, segment.width);
        case "hour":
          return pad(fields.hour, segment.width);
        case "hour12":
          return pad(fields.hour % 12 || 12, segment.width);
        case "minute":
          return pad(fields.minute, segment.width);
        case "second":
          return pad(fields.second, segment.width);
        case "millisecond":
          return pad(fields.millisecond, 3);
        default:
          return "";
      }
    })
    .join("");
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Names of a text field in every form `Intl` gives it, each with its number. */
function namesOf(locale: string, segment: Extract<Segment, { kind: "field" }>): [string, number][] {
  const options = segment.text ?? {};
  if (segment.field === "month") {
    return Array.from({ length: 12 }, (_, idx) => [
      fieldText(locale, "UTC", options, "month", Date.UTC(2024, idx, 15, 12)),
      idx + 1,
    ]);
  }
  if (segment.field === "dayPeriod") {
    return [
      [fieldText(locale, "UTC", options, "dayPeriod", Date.UTC(2024, 0, 1, 9)), 0],
      [fieldText(locale, "UTC", options, "dayPeriod", Date.UTC(2024, 0, 1, 21)), 12],
    ];
  }
  // 1 January 2024 is a Monday
  return Array.from({ length: 7 }, (_, idx) => [
    fieldText(locale, "UTC", options, "weekday", Date.UTC(2024, 0, 1 + idx, 12)),
    idx + 1,
  ]);
}

/**
 * Reads the fields of `text` written in `pattern`, or `null` when it does not match.
 * Fields the pattern leaves out are not returned.
 */
export function parsePattern(locale: string, pattern: TemporalFormat, text: string): Partial<DateFields> | null {
  const segments = compile(locale, pattern);
  const readers: ((value: string, fields: Partial<DateFields> & { pm?: boolean; hour12?: number }) => boolean)[] = [];
  let source = "^";

  for (const segment of segments) {
    if (segment.kind === "literal") {
      // spaces are interchangeable: Intl writes narrow no-break spaces before "PM"
      source += segment.text.split(/\s+/).map(escape).join("\\s+");
      continue;
    }
    if (segment.text) {
      const names = namesOf(locale, segment).sort(([left], [right]) => right.length - left.length);
      source += `(${names.map(([name]) => escape(name)).join("|")})`;
      readers.push((value, fields) => {
        const number = names.find(([name]) => name.toLowerCase() === value.toLowerCase())?.[1];
        if (number === undefined) return false;
        if (segment.field === "month") fields.month = number;
        if (segment.field === "dayPeriod") fields.pm = number === 12;
        return true;
      });
      continue;
    }
    source += segment.width ? `(\\d{${segment.width}})` : segment.field === "year" ? "(\\d{1,4})" : "(\\d{1,2})";
    readers.push((value, fields) => {
      const number = Number(value);
      switch (segment.field) {
        case "year":
          fields.year = segment.short ? 2000 + number : number;
          break;
        case "hour12":
          fields.hour12 = number;
          break;
        default:
          fields[segment.field as keyof DateFields] = number;
      }
      return true;
    });
  }

  const match = new RegExp(`${source}$`, "i").exec(latinDigits(locale, text).trim());
  if (!match) return null;

  const fields: Partial<DateFields> & { pm?: boolean; hour12?: number } = {};
  for (const [idx, read] of readers.entries()) {
    if (!read(match[idx + 1] ?? "", fields)) return null;
  }
  const { pm, hour12, ...result } = fields;
  if (hour12 !== undefined) result.hour = (hour12 % 12) + (pm ? 12 : 0);
  return result;
}
