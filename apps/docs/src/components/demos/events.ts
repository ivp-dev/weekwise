/** Demo data shared by the React and DOM examples. */
import type { Recurrence, ResourceKey } from "@weekwise/react";

/** A colour for the light theme and one for the dark, chosen by the page's color-scheme. */
const ld = (light: string, dark: string) => `light-dark(${light}, ${dark})`;

export const COLORS = {
  blue: {
    background: ld("#eef0ff", "#27284a"),
    border: ld("#dadffb", "#3b3c70"),
    dot: "#6366f1",
    text: ld("#3730a3", "#c7d2fe"),
  },
  green: {
    background: ld("#e3f5f1", "#12302b"),
    border: ld("#c9eae2", "#1f4a42"),
    dot: "#14b8a6",
    text: ld("#115e59", "#99f6e4"),
  },
  amber: {
    background: ld("#fff3df", "#34260f"),
    border: ld("#f8e2bc", "#55401c"),
    dot: "#f59e0b",
    text: ld("#8a3b0b", "#fde68a"),
  },
  rose: {
    background: ld("#fdebee", "#3a1820"),
    border: ld("#f8d3da", "#5c2733"),
    dot: "#f43f5e",
    text: ld("#9f1239", "#fecdd3"),
  },
  violet: {
    background: ld("#f3eeff", "#2b2147"),
    border: ld("#e4dafb", "#433470"),
    dot: "#8b5cf6",
    text: ld("#5b21b6", "#ddd6fe"),
  },
};

export type EventColor = keyof typeof COLORS;

export type DemoEvent = {
  id: string;
  title: string;
  start: Date;
  end: Date;
  color: EventColor;
  allDay?: boolean;
  /** How it repeats, if it does. */
  rule?: Recurrence;
  /** What it belongs to, in a demo with resources. */
  resources?: ResourceKey[];
};

/** Midnight `dayOffset` days from today: all-day events start and end there. */
export function day(dayOffset: number): Date {
  return at(dayOffset, 0);
}

/** A date `dayOffset` days from today, at a wall-clock time of the browser's zone. */
export function at(dayOffset: number, hour: number, minute = 0): Date {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hour, minute, 0, 0);
  return date;
}

/** A week of events around today, so every demo opens on something to drag. */
export function sampleEvents(): DemoEvent[] {
  return [
    { id: "1", title: "Standup", start: at(0, 9), end: at(0, 9, 30), color: "blue" },
    { id: "2", title: "Design review", start: at(1, 10, 30), end: at(1, 12), color: "violet" },
    { id: "3", title: "Lunch", start: at(1, 12, 30), end: at(1, 13, 30), color: "green" },
    { id: "4", title: "Focus time", start: at(-1, 14), end: at(-1, 16), color: "amber" },
    { id: "5", title: "Interview", start: at(2, 11), end: at(2, 12), color: "rose" },
    { id: "6", title: "Release night", start: at(-2, 21), end: at(-1, 1), color: "violet" },
  ];
}

/** Scrolls the timeline of a calendar under `root` to `hour`: demos open on the working day, not on midnight. */
export function scrollToHour(root: HTMLElement, hour = 8): void {
  requestAnimationFrame(() => {
    for (const element of root.querySelectorAll<HTMLElement>("*")) {
      const { overflowY } = getComputedStyle(element);
      if ((overflowY === "auto" || overflowY === "scroll") && element.scrollHeight > element.clientHeight) {
        element.scrollTop = (element.scrollHeight * hour) / 24;
        return;
      }
    }
  });
}

const YEAR_TITLES: [string, EventColor][] = [
  ["Planning", "blue"],
  ["Workshop", "violet"],
  ["Offsite", "green"],
  ["Deadline", "rose"],
  ["Review", "amber"],
];

/** Events over the current year, a few a week and some busy days, so the year view has something to mark. */
export function yearEvents(): DemoEvent[] {
  const events: DemoEvent[] = [];
  const year = new Date().getFullYear();
  const day = new Date(year, 0, 1);
  let id = 1;
  while (day.getFullYear() === year) {
    const index = Math.floor((day.getTime() - new Date(year, 0, 1).getTime()) / 86_400_000);
    // a fixed pattern, not random: the demo looks the same on every load
    const count = index % 11 === 0 ? 3 : index % 3 === 0 ? 1 : index % 7 === 2 ? 2 : 0;
    for (let n = 0; n < count; n++) {
      const [title, color] = YEAR_TITLES[(index + n) % YEAR_TITLES.length] ?? ["Event", "blue"];
      const start = new Date(day);
      start.setHours(9 + n * 2, 0, 0, 0);
      const end = new Date(start);
      end.setHours(start.getHours() + 1);
      events.push({ id: String(id++), title, start, end, color });
    }
    day.setDate(day.getDate() + 1);
  }
  return events;
}
