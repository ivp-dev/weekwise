import {
  format,
  getISOWeek,
  isValid,
  parse,
  // formatISO,
  parseISO,
} from "date-fns";

import { isString } from "../utils";

const ISO8601_DATE = "yyyy-MM-dd";

/**
 * As a last resort, if the `parseJSON()` is not working properly, use this function
 */
// function parseApiDateTime(value: string) {
//   // Checks for:
//   // - Z (UTC)
//   // - +hh:mm / -hh:mm
//   // - +hhmm / -hhmm
//   const hasTimezone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(value);

//   const normalized = hasTimezone ? value : `${value}Z`;

//   return new Date(normalized);
// }

function formatApiDateTime(date: Date) {
  const year = date.getUTCFullYear();
  const month = (date.getUTCMonth() + 1).toString().padStart(2, "0");
  const day = date.getUTCDate().toString().padStart(2, "0");

  const hours = date.getUTCHours().toString().padStart(2, "0");
  const minutes = date.getUTCMinutes().toString().padStart(2, "0");
  const seconds = date.getUTCSeconds().toString().padStart(2, "0");

  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

export const toISODateTimeString = (date: Date) => {
  /**
   * As a temporary solution in wait for API to properly accept ISO formatted dates.
   * Once we can send ISO dates, just remove this line and uncomment the next one
   */
  // return format(date, "yyyy-MM-dd HH:mm:ss");
  return formatApiDateTime(date);

  // return formatISO(date);
};

export const toISODateString = (date: Date) => {
  return format(date, ISO8601_DATE);
};

export const toISOTimeString = (date: Date) => {
  return format(date, "HH:mm:ss");
};

export const toISOWeekNumber = (date: Date | string) => {
  const dateObj = isString(date) ? parseISO(date) : date;
  return getISOWeek(dateObj);
};

export const fromISODateString = (date: string) => {
  return parseISO(date);
};

export const fromISOTimeString = (date: string) => {
  return parse(date, "HH:mm:ss", new Date());
};

export const isValidISODateString = (date: string) => {
  return isValid(parseISO(date));
};