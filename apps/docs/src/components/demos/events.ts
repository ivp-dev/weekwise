/** Demo data shared by the React and DOM examples. */
export const COLORS = {
  blue: { background: "#eef0ff", border: "#dadffb", dot: "#6366f1", text: "#3730a3" },
  green: { background: "#e3f5f1", border: "#c9eae2", dot: "#14b8a6", text: "#115e59" },
  amber: { background: "#fff3df", border: "#f8e2bc", dot: "#f59e0b", text: "#8a3b0b" },
  rose: { background: "#fdebee", border: "#f8d3da", dot: "#f43f5e", text: "#9f1239" },
  violet: { background: "#f3eeff", border: "#e4dafb", dot: "#8b5cf6", text: "#5b21b6" },
};

export type EventColor = keyof typeof COLORS;

export type DemoEvent = { id: string; title: string; start: Date; end: Date; color: EventColor };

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
