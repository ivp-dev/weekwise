import { useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";

import { TemporalAdapter } from "@weekwise/adapter-temporal";

import Calendar from "./Calendar";
import { DateLocalizationProvider } from "./date-localization";

type ZonedDateTime = Temporal.ZonedDateTime;

type Meeting = { id: string; title: string; start: ZonedDateTime; end: ZonedDateTime };

/** Where each meeting is organized: they are fixed moments, shown in whichever zone is picked. */
const zoned = (timeZone: string, day: number, hour: number, minute = 0) =>
  Temporal.ZonedDateTime.from({ year: 2024, month: 5, day, hour, minute, timeZone });

const MEETINGS: Meeting[] = [
  { id: "1", title: "Standup (Berlin 09:00)", start: zoned("Europe/Berlin", 13, 9), end: zoned("Europe/Berlin", 13, 9, 30) },
  { id: "2", title: "Planning (New York 10:00)", start: zoned("America/New_York", 14, 10), end: zoned("America/New_York", 14, 11) },
  { id: "3", title: "Sync (Tokyo 17:00)", start: zoned("Asia/Tokyo", 15, 17), end: zoned("Asia/Tokyo", 15, 18) },
  { id: "4", title: "Release night (Berlin 22:00–02:00)", start: zoned("Europe/Berlin", 16, 22), end: zoned("Europe/Berlin", 17, 2) },
];

const TIME_ZONES = ["Europe/Berlin", "America/New_York", "Asia/Tokyo", "Australia/Sydney", "Asia/Kolkata"];

const eventStyle: CSSProperties = {
  boxSizing: "border-box",
  height: "100%",
  padding: "4px 8px",
  borderRadius: 8,
  border: "1px solid #dadffb",
  background: "#eef0ff",
  color: "#3730a3",
  fontSize: 12,
  lineHeight: "16px",
  overflow: "hidden",
};

/**
 * Temporal dates in any time zone: the calendar takes and gives `Temporal.ZonedDateTime`s,
 * and days start at the chosen zone's midnight. Meetings are fixed moments, so switching
 * the zone moves them; drag one and its new start is logged in the zone shown.
 */
export const TimeZones = () => {
  const [timeZone, setTimeZone] = useState(TIME_ZONES[0] ?? "UTC");
  const adapter = useMemo(() => new TemporalAdapter({ timeZone }), [timeZone]);
  const [items, setItems] = useState(MEETINGS);
  const [log, setLog] = useState<{ id: number; text: string }[]>([]);
  const nextLogId = useRef(0);
  const nextId = useRef(MEETINGS.length + 1);

  const note = (text: string) => setLog((prev) => [{ id: nextLogId.current++, text }, ...prev].slice(0, 5));

  return (
    <div style={{ fontFamily: "Inter, system-ui, -apple-system, sans-serif" }}>
      <label style={{ display: "inline-flex", gap: 8, marginBottom: 12 }}>
        Time zone
        <select value={timeZone} onChange={(e) => setTimeZone(e.target.value)}>
          {TIME_ZONES.map((zone) => (
            <option key={zone}>{zone}</option>
          ))}
        </select>
      </label>
      <DateLocalizationProvider adapter={adapter}>
        <Calendar
          defaultViewValue={zoned(timeZone, 15, 12)}
          items={items}
          eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
          eventKeyResolver={(item) => item.id}
          onEventChange={(item, start, end) => {
            note(`${item.title}: ${start.toString()} → ${end.toPlainTime().toString()}`);
            setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, start, end } : e)));
          }}
          onEventCreate={(start, end) => {
            const id = String(nextId.current++);
            note(`New event ${id}: ${start.toString()}`);
            setItems((prev) => [...prev, { id, title: `New event ${id}`, start, end }]);
          }}
        >
          {(item, view) =>
            view === "month" ? (
              item.title
            ) : (
              <div style={eventStyle}>
                <b>{item.title}</b>
                <div>
                  {adapter.format(item.start, "timeShort")} – {adapter.format(item.end, "timeShort")} ({timeZone})
                </div>
              </div>
            )
          }
        </Calendar>
      </DateLocalizationProvider>
      <ul style={{ fontSize: 12, color: "#555" }}>
        {log.map((line) => (
          <li key={line.id}>{line.text}</li>
        ))}
      </ul>
    </div>
  );
};
