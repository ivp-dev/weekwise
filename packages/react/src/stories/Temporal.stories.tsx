import { useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

import { TemporalAdapter, type TemporalAdapterOptions } from "@weekwise/adapter-temporal";

import Calendar from "../Calendar";
import type { CalendarProps, CalendarView, EventPart } from "../Calendar.types";
import { DateLocalizationProvider } from "../date-localization";

/*
 * Stories of the Temporal adapter: the calendar takes and gives `Temporal.ZonedDateTime`s and
 * shows the adapter's time zone. Meetings are fixed moments, organized in different zones.
 */

type ZonedDateTime = Temporal.ZonedDateTime;

type Meeting = { id: string; title: string; start: ZonedDateTime; end: ZonedDateTime };

/** Story with Ladle controls (typed locally, as in Calendar.stories). */
type Story<TArgs> = ((args: TArgs) => ReactNode) & {
  args?: Partial<TArgs>;
  argTypes?: Partial<Record<keyof TArgs, { options?: unknown[]; control?: { type: string; [key: string]: unknown } }>>;
};

/** A wall-clock time in a zone, in May 2024 unless `month` says otherwise. */
function zoned(timeZone: string, day: number, hour: number, minute = 0, month = 5) {
  return Temporal.ZonedDateTime.from({ year: 2024, month, day, hour, minute, timeZone });
}

function meeting(id: string, title: string, start: ZonedDateTime, end: ZonedDateTime): Meeting {
  return { id, title, start, end };
}

const MEETINGS: Meeting[] = [
  meeting("1", "Standup (Berlin 09:00)", zoned("Europe/Berlin", 13, 9), zoned("Europe/Berlin", 13, 9, 30)),
  meeting("2", "Planning (New York 10:00)", zoned("America/New_York", 14, 10), zoned("America/New_York", 14, 11)),
  meeting("3", "Sync (Tokyo 17:00)", zoned("Asia/Tokyo", 15, 17), zoned("Asia/Tokyo", 15, 18)),
  meeting("4", "Release night (Berlin 22:00–02:00)", zoned("Europe/Berlin", 16, 22), zoned("Europe/Berlin", 17, 2)),
  meeting("5", "Offsite (Lisbon, 3 days)", zoned("Europe/Lisbon", 20, 9), zoned("Europe/Lisbon", 22, 17)),
];

const TIME_ZONES = ["Europe/Berlin", "America/New_York", "Asia/Tokyo", "Australia/Sydney", "Asia/Kolkata", "UTC"];

const MAY_15_BERLIN = zoned("Europe/Berlin", 15, 12);

const pageStyle: CSSProperties = { fontFamily: "Inter, system-ui, -apple-system, sans-serif" };

const eventStyle: CSSProperties = {
  boxSizing: "border-box",
  height: "100%",
  padding: "4px 8px",
  border: "1px solid #dadffb",
  background: "#eef0ff",
  color: "#3730a3",
  fontSize: 12,
  lineHeight: "16px",
  overflow: "hidden",
};

/** Edges of a card: rounded where the event starts and ends, flat and dashed at midnight. */
function cardEdges({ isStart, isEnd }: Pick<EventPart, "isStart" | "isEnd">, radius = 8): CSSProperties {
  return {
    borderRadius: `${isStart ? radius : 0}px ${isStart ? radius : 0}px ${isEnd ? radius : 0}px ${isEnd ? radius : 0}px`,
    borderTopStyle: isStart ? "solid" : "dashed",
    borderBottomStyle: isEnd ? "solid" : "dashed",
  };
}

const monthEventStyle: CSSProperties = {
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  fontSize: 12,
};

const logStyle: CSSProperties = { fontSize: 12, color: "#555", fontFamily: "ui-monospace, monospace" };

/** A labelled `<select>` over a list of options. */
function Picker<T extends string>(props: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
}) {
  return (
    <label style={{ display: "inline-flex", gap: 8, marginRight: 16, marginBottom: 12 }}>
      {props.label}
      <select value={props.value} onChange={(e) => props.onChange(e.target.value as T)}>
        {props.options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}

type TemporalCalendarProps = Omit<
  CalendarProps<Meeting, ZonedDateTime>,
  "items" | "renderEvent" | "eventTimeFrameResolver" | "eventKeyResolver"
> & {
  /** Adapter settings; a new value makes a new adapter. */
  adapter: TemporalAdapterOptions;
  initialMeetings?: Meeting[];
  /** Shows what the calendar reports: the `ZonedDateTime`s of every change. */
  showLog?: boolean;
};

/**
 * A calendar of meetings with local state, on a Temporal adapter:
 * draw on the timeline to add a meeting, drag or resize one to move it,
 * double click it to rename it, Delete to remove it.
 */
function TemporalCalendar({
  adapter: options,
  initialMeetings = MEETINGS,
  showLog = true,
  ...props
}: TemporalCalendarProps) {
  const { locale, timeZone, formats } = options;
  const adapter = useMemo(() => new TemporalAdapter({ locale, timeZone, formats }), [locale, timeZone, formats]);
  const [items, setItems] = useState(initialMeetings);
  const [log, setLog] = useState<{ id: number; text: string }[]>([]);
  const nextLogId = useRef(0);
  const nextId = useRef(initialMeetings.length + 1);

  const note = (text: string) => setLog((prev) => [{ id: nextLogId.current++, text }, ...prev].slice(0, 5));
  const range = (start: ZonedDateTime, end: ZonedDateTime) => `${start.toString()} → ${end.toString()}`;

  return (
    <DateLocalizationProvider adapter={adapter}>
      <Calendar
        defaultViewValue={MAY_15_BERLIN}
        {...props}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        onEventChange={(item, start, end) => {
          note(`change "${item.title}": ${range(start, end)}`);
          setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, start, end } : e)));
        }}
        onEventCreate={(start, end) => {
          const id = String(nextId.current++);
          note(`create: ${range(start, end)}`);
          setItems((prev) => [...prev, meeting(id, `New meeting ${id}`, start, end)]);
        }}
        onEventEdit={(item) => {
          const title = window.prompt("Meeting title", item.title);
          if (title) setItems((prev) => prev.map((e) => (e.id === item.id ? { ...e, title } : e)));
        }}
        onEventDelete={(item) => setItems((prev) => prev.filter((e) => e.id !== item.id))}
        renderEvent={(item, view, part) =>
          view === "month" ? (
            <div style={monthEventStyle}>
              {adapter.format(item.start, "timeShort")} {item.title}
            </div>
          ) : (
            <div style={{ ...eventStyle, ...cardEdges(part) }}>
              <b>{item.title}</b>
              <div>
                {adapter.format(item.start, "timeShort")} – {adapter.format(item.end, "timeShort")}
              </div>
            </div>
          )
        }
      />
      {showLog && (
        <ul style={logStyle}>
          {log.map((line) => (
            <li key={line.id}>{line.text}</li>
          ))}
        </ul>
      )}
    </DateLocalizationProvider>
  );
}

/**
 * The same meetings in any time zone: days start at the chosen zone's midnight, and the
 * meetings, fixed moments, move with it. The view stays on the same days when the zone changes.
 * Drag a meeting: the log shows the `ZonedDateTime`s the calendar reports.
 */
export const TimeZones = () => {
  const [timeZone, setTimeZone] = useState(TIME_ZONES[0] ?? "UTC");
  return (
    <div style={pageStyle}>
      <Picker label="Time zone" value={timeZone} options={TIME_ZONES} onChange={setTimeZone} />
      <TemporalCalendar adapter={{ timeZone }} />
    </div>
  );
};

/** The month grid of a zone: the Lisbon offsite is one bar across its three days. */
export const Month = () => {
  const [timeZone, setTimeZone] = useState("Asia/Tokyo");
  return (
    <div style={pageStyle}>
      <Picker label="Time zone" value={timeZone} options={TIME_ZONES} onChange={setTimeZone} />
      <TemporalCalendar adapter={{ timeZone }} defaultView="month" />
    </div>
  );
};

/** Two zones side by side: one moment, two wall clocks. The now line is each zone's time. */
export const SideBySide = () => (
  <div style={{ ...pageStyle, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
    {["Europe/Berlin", "America/Los_Angeles"].map((timeZone) => (
      <div key={timeZone}>
        <h3 style={{ margin: "0 0 8px" }}>{timeZone}</h3>
        <TemporalCalendar
          adapter={{ timeZone }}
          defaultView="day"
          defaultViewValue={Temporal.Now.zonedDateTimeISO(timeZone)}
          initialMeetings={[
            meeting(
              "now",
              "Right now (an hour from now)",
              Temporal.Now.zonedDateTimeISO("UTC").round({ smallestUnit: "minute", roundingMode: "floor" }),
              Temporal.Now.zonedDateTimeISO("UTC")
                .round({ smallestUnit: "minute", roundingMode: "floor" })
                .add({ hours: 1 })
            ),
          ]}
          scrollable
          style={{ height: 480 }}
          showLog={false}
        />
      </div>
    ))}
  </div>
);

const DST_CHANGES = {
  "Spring forward (31 Mar)": { month: 3, day: 31 },
  "Fall back (27 Oct)": { month: 10, day: 27 },
} as const;

type DstChange = keyof typeof DST_CHANGES;

/**
 * Daylight saving days in Berlin. On 31 March the clocks skip 02:00–03:00, on 27 October they
 * repeat it; a day is still 24 wall-clock rows, and meetings start at their wall-clock times.
 * The "2 hours" meeting crosses the change: its block is 2 hours of real time, while its
 * label reads 01:00–04:00 in spring and 01:00–02:00 in autumn.
 */
export const DaylightSaving = () => {
  const [change, setChange] = useState<DstChange>("Spring forward (31 Mar)");
  const { month, day } = DST_CHANGES[change];
  const tz = "Europe/Berlin";
  const at = (hour: number, minute = 0) => zoned(tz, day, hour, minute, month);
  const meetings = [
    meeting("1", "Before the change", at(0, 30), at(1, 30)),
    meeting("2", "2 hours across the change", at(1, 0), at(1, 0).add({ hours: 2 })),
    meeting("3", "After the change", at(4), at(5)),
  ];
  return (
    <div style={pageStyle}>
      <Picker label="Change" value={change} options={Object.keys(DST_CHANGES) as DstChange[]} onChange={setChange} />
      <TemporalCalendar
        key={change}
        adapter={{ timeZone: tz }}
        defaultView="day"
        defaultViewValue={at(12)}
        initialMeetings={meetings}
      />
    </div>
  );
};

const LOCALES = ["en-US", "en-GB", "ru", "de", "fr", "es", "ja", "zh-CN", "ko", "fi", "hi-IN", "pt-BR"];

/**
 * Any locale, with no locale files: names, formats, the 12/24-hour clock, the first day of
 * the week and the interface words come from `Intl`.
 */
export const Localization = () => {
  const [locale, setLocale] = useState("ru");
  return (
    <div style={pageStyle}>
      <Picker label="Locale" value={locale} options={LOCALES} onChange={setLocale} />
      <TemporalCalendar adapter={{ locale, timeZone: "Europe/Berlin" }} />
    </div>
  );
};

/**
 * Patterns as tokens or as `Intl` options: a 12-hour clock with "a.m."/"p.m." day periods from
 * the locale, narrow weekday names, and a custom drag preview.
 */
const CUSTOM_FORMATS = {
  timeShort: { hour: "numeric", minute: "2-digit", hour12: true },
  weekdayShort: { weekday: "narrow" },
  date: "EEE d MMM",
} as const;

export const CustomFormats = () => (
  <div style={pageStyle}>
    <TemporalCalendar
      adapter={{ locale: "en-GB", timeZone: "Europe/Berlin", formats: CUSTOM_FORMATS }}
      pointerPreviewFormat={(from, to) =>
        `${from.toPlainTime().toString({ smallestUnit: "minute" })}–${to.toPlainTime().toString({ smallestUnit: "minute" })} · ${from.until(to).total({ unit: "minutes" })} min`
      }
    />
  </div>
);

type PlaygroundArgs = {
  timeZone: string;
  locale: string;
  view: CalendarView;
  timeStep: number;
  hourMin: number;
  hourMax: number;
  hideMinMaxTime: boolean;
};

/** Zone, locale and view as controls. */
export const Playground: Story<PlaygroundArgs> = ({ timeZone, locale, view, hourMin, hourMax, ...args }) => (
  <div style={pageStyle}>
    <TemporalCalendar
      key={view}
      adapter={{ timeZone, locale }}
      defaultView={view}
      timeFrame={{ hourMin, hourMax }}
      {...args}
    />
  </div>
);

Playground.args = {
  timeZone: "Europe/Berlin",
  locale: "en-GB",
  view: "week",
  timeStep: 15,
  hourMin: 0,
  hourMax: 24,
  hideMinMaxTime: false,
};

Playground.argTypes = {
  timeZone: { options: TIME_ZONES, control: { type: "select" } },
  locale: { options: LOCALES, control: { type: "select" } },
  view: { options: ["day", "week", "month"], control: { type: "radio" } },
  timeStep: { options: [5, 10, 15, 30, 60], control: { type: "select" } },
  hourMin: { control: { type: "range", min: 0, max: 23, step: 1 } },
  hourMax: { control: { type: "range", min: 1, max: 24, step: 1 } },
};
