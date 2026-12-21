import type { CalendarDate } from "@weekwise/core";
import type { CSSProperties } from "react";

/** Lanes of events under the day numbers; more events collapse into "+N more". */
export const MAX_LANES = 3;

type CSSVariables = Record<`--${string}`, number>;

/** Inline style of CSS custom properties, which place cells and bars in the week grid. */
export function cssVariables(variables: CSSVariables, style?: CSSProperties): CSSProperties {
  return { ...style, ...variables };
}

/** Splits the month grid's days into weeks of 7. */
export function splitIntoWeeks(days: CalendarDate[]): CalendarDate[][] {
  return Array.from({ length: Math.ceil(days.length / 7) }, (_, week) => days.slice(week * 7, week * 7 + 7));
}

/**
 * React keys of the bars of a row, in the order drawn: an event's first bar is keyed by the
 * event, so it stays mounted as the row changes; a further part of it (drawn around a day with
 * no room) by the event and its column.
 */
export function createBarKeys() {
  const seen = new Set<string>();
  return (key: string | number, column: number) => {
    const base = String(key);
    if (!seen.has(base)) {
      seen.add(base);
      return base;
    }
    return `${base}@${column}`;
  };
}
