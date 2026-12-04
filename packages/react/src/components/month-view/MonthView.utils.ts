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

/** Index (`data-day-index`) of the day cell in `container` under the point, or of the nearest one; -1 without cells. */
export function getNearestDayIndex(container: HTMLElement | null, x: number, y: number): number {
  const cells = container?.querySelectorAll<HTMLElement>("[data-day-index]") ?? [];
  let best = -1;
  let bestDistance = Infinity;
  for (const cell of cells) {
    const rect = cell.getBoundingClientRect();
    const dx = x < rect.left ? rect.left - x : x >= rect.right ? x - rect.right : 0;
    const dy = y < rect.top ? rect.top - y : y >= rect.bottom ? y - rect.bottom : 0;
    const distance = Math.hypot(dx, dy);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = Number(cell.dataset.dayIndex);
    }
  }
  return best;
}
