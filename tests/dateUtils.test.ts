import { describe, expect, it } from "vitest";

import {
  fromISODateString,
  fromISOTimeString,
  isValidISODateString,
  toISODateString,
  toISODateTimeString,
  toISOTimeString,
  toISOWeekNumber,
} from "../src/date-localization/dateUtils";

describe("dateUtils", () => {
  it("toISODateTimeString formats a date using UTC components", () => {
    expect(toISODateTimeString(new Date(Date.UTC(2024, 4, 15, 14, 30, 45)))).toBe(
      "2024-05-15 14:30:45"
    );
  });

  it("toISODateString formats a date as YYYY-MM-DD", () => {
    expect(toISODateString(new Date(2024, 4, 15))).toBe("2024-05-15");
  });

  it("toISOTimeString formats a date as HH:mm:ss", () => {
    expect(toISOTimeString(new Date(2024, 4, 15, 14, 30, 45))).toBe("14:30:45");
  });

  it("toISOWeekNumber returns the ISO week", () => {
    expect(toISOWeekNumber(new Date(2024, 4, 15))).toBe(20);
    expect(toISOWeekNumber("2024-05-15")).toBe(20);
  });

  it("fromISODateString parses an ISO date string to local midnight", () => {
    expect(fromISODateString("2024-05-15")).toEqual(new Date(2024, 4, 15));
  });

  it("fromISOTimeString parses a time string into the current day", () => {
    const date = fromISOTimeString("14:30:45");
    expect(date.getHours()).toBe(14);
    expect(date.getMinutes()).toBe(30);
    expect(date.getSeconds()).toBe(45);
  });

  it("isValidISODateString validates ISO date strings", () => {
    expect(isValidISODateString("2024-05-15")).toBe(true);
    expect(isValidISODateString("not-a-date")).toBe(false);
  });
});