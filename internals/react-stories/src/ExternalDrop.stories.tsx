import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

import { DIRECTORY_DRAG_TYPE, type DropItem } from "@weekwise/dnd";

import {
  Calendar,
  createDragAndDropApi,
  WEEKWISE_EVENT_TYPE,
  type ExternalDrop,
  type WeekwiseEventDragData,
} from "@weekwise/react";
import { action, Demo, events, NO_EVENTS, useEditableEvents, type Event } from "./shared";

const TASK_TYPE = "application/x-story-task";
const START = new Date(2024, 4, 15);

type Store = ReturnType<typeof createDragAndDropApi>;

/** The text of the first item that has `type`. */
async function textOf(items: DropItem[], type: string) {
  const item = items.find((item) => item.kind === "text" && item.types.has(type));
  return item?.kind === "text" ? item.getText(type) : undefined;
}

const panelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  width: 200,
  flex: "none",
  fontSize: 13,
};

const taskStyle: CSSProperties = {
  padding: "8px 10px",
  border: "1px solid #e4e4e7",
  borderRadius: 8,
  background: "#fff",
  cursor: "grab",
  userSelect: "none",
  touchAction: "none",
};

/** A task of the list: a drag source of the page's store, carrying its id. */
function Task({ store, id, title }: { store: Store; id: string; title: string }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    return store.getState().registerDragSource(element, {
      getItems: () => [{ [TASK_TYPE]: id, "text/plain": title }],
      getAllowedDropOperations: () => ["copy"],
    });
  }, [store, id, title]);

  return (
    <div ref={ref} style={taskStyle}>
      {title}
    </div>
  );
}

/** A drop target of the page that takes the calendar's events: it deletes them. */
function Trash({ store, onEvent }: { store: Store; onEvent: (event: WeekwiseEventDragData) => void }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [over, setOver] = useState(false);
  // the latest handler, without registering the target again
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    return store.getState().registerDropTarget(element, {
      data: {},
      getDropOperation: (types) => (types.has(WEEKWISE_EVENT_TYPE) ? "move" : "cancel"),
      onDropEnter: () => setOver(true),
      onDropExit: () => setOver(false),
      onDrop: async ({ items }) => {
        setOver(false);
        const json = await textOf(items, WEEKWISE_EVENT_TYPE);
        if (json) onEventRef.current(JSON.parse(json) as WeekwiseEventDragData);
      },
    });
  }, [store]);

  return (
    <div
      ref={ref}
      style={{
        padding: 16,
        border: `2px dashed ${over ? "#f43f5e" : "#d4d4d8"}`,
        borderRadius: 8,
        background: over ? "#fdebee" : "transparent",
        color: over ? "#9f1239" : "#71717a",
        textAlign: "center",
      }}
    >
      Drop an event here to delete it
    </div>
  );
}

const INITIAL_TASKS = [
  { id: "t1", title: "Write the release notes" },
  { id: "t2", title: "Review the drag and drop PR" },
  { id: "t3", title: "Call the venue" },
  { id: "t4", title: "Plan the sprint" },
];

/**
 * Drops from elsewhere and events dragged out. Tasks of the list share the calendar's
 * `dragAndDrop` store: drop one on the timeline for an hour from the step under the pointer, or
 * on a day of the month or of the all-day row for the whole day. Text dragged from another app
 * (`text/plain`) makes an event too. Drag an event onto the bin to delete it.
 */
export const DropsFromElsewhere = () => {
  const [store] = useState(() => createDragAndDropApi({ input: "pointer" }));
  const [tasks, setTasks] = useState(INITIAL_TASKS);
  const editable = useEditableEvents(events);

  const handleDrop = async ({ start, end, allDay, items }: ExternalDrop) => {
    action("onExternalDrop")({ start, end, allDay, items });
    const taskId = await textOf(items, TASK_TYPE);
    const task = tasks.find((task) => task.id === taskId);
    const title = task?.title ?? (await textOf(items, "text/plain"))?.trim();
    if (!title) return;
    editable.onEventCreate(start, end, { allDay }, title);
    if (task) setTasks((prev) => prev.filter((t) => t.id !== task.id));
  };

  const deleteEvent = ({ key }: WeekwiseEventDragData) => {
    const item = editable.items.find((item) => item.id === key);
    if (item) editable.onEventDelete(item);
  };

  return (
    <Demo>
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
        <div style={panelStyle}>
          <strong>Tasks</strong>
          {tasks.map((task) => (
            <Task key={task.id} store={store} id={task.id} title={task.title} />
          ))}
          {tasks.length === 0 && <span style={{ color: "#71717a" }}>All planned</span>}
          <Trash store={store} onEvent={deleteEvent} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Calendar
            defaultViewValue={START}
            eventAllDayResolver={(event) => event.allDay ?? false}
            dragAndDrop={store}
            acceptExternalDrop={(types) => types.has(TASK_TYPE) || types.has("text/plain")}
            onExternalDrop={(drop) => void handleDrop(drop)}
            {...editable}
          />
        </div>
      </div>
    </Demo>
  );
};

/** `date` moved by whole weeks into the current week, on the same day of the week and time. */
function inThisWeek(date: Date) {
  const weeks = Math.round((Date.now() - START.getTime()) / (7 * 24 * 60 * 60_000));
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + weeks * 7, date.getHours(), date.getMinutes());
}

// the events of Work, two across midnight: a night shift that starts and ends in the working
// hours, and a deploy outside them, which only Home takes
const TWO_CALENDARS_WORK = (
  [
    ...events.slice(0, 4),
    {
      id: "shift",
      title: "Night shift",
      start: new Date(2024, 4, 14, 18),
      end: new Date(2024, 4, 15, 9),
      color: "violet",
    },
    {
      id: "night",
      title: "Night deploy",
      start: new Date(2024, 4, 16, 22),
      end: new Date(2024, 4, 17, 2),
      color: "amber",
    },
  ] satisfies Event[]
).map((event): Event => ({ ...event, start: inThisWeek(event.start), end: inThisWeek(event.end) }));

/** The working hours of Work: past days, the past of today and the time outside 8:00–19:00 take no event. */
const WORK_HOURS = { hourMin: 8, hourMax: 19 };

/**
 * Two calendars on one store: each moves only its own events, and takes the other's as drops from
 * elsewhere, by `WEEKWISE_EVENT_TYPE`. An event dropped on the other calendar moves there. They
 * open on the current week. Work takes events only in its working hours, 8:00–19:00 from now on:
 * an event across midnight starts and ends in them, whatever hours lie between. An event dragged
 * where it cannot land is drawn blocked, and stays where it was. Home takes them at any time.
 */
export const TwoCalendars = () => {
  const [store] = useState(() => createDragAndDropApi({ input: "pointer" }));
  const work = useEditableEvents(TWO_CALENDARS_WORK);
  const home = useEditableEvents(NO_EVENTS);

  /** Moves an event dropped on `to` from `from`. */
  const move =
    (from: ReturnType<typeof useEditableEvents>, to: ReturnType<typeof useEditableEvents>) =>
    async ({ start, end, allDay, items }: ExternalDrop) => {
      const json = await textOf(items, WEEKWISE_EVENT_TYPE);
      if (!json) return;
      const { key } = JSON.parse(json) as WeekwiseEventDragData;
      const item = from.items.find((item) => item.id === key);
      if (!item) return;
      to.onEventCreate(start, end, { allDay }, item.title);
      from.onEventDelete(item);
    };

  const calendar = (title: string, own: typeof work, other: typeof work, timeFrame: typeof WORK_HOURS) => (
    <div style={{ flex: 1, minWidth: 0 }}>
      <strong style={{ display: "block", marginBottom: 8, fontSize: 14 }}>{title}</strong>
      <Calendar
        dragAndDrop={store}
        timeFrame={timeFrame}
        acceptExternalDrop={(types) => types.has(WEEKWISE_EVENT_TYPE)}
        onExternalDrop={(drop) => void move(other, own)(drop)}
        // an event of the other calendar looks as itself where it would land
        renderExternalDrop={(drag, view, part) => {
          const item = drag.event && other.items.find((item) => item.id === drag.event?.key);
          return item ? own.renderEvent(item, view, part) : null;
        }}
        {...own}
      />
    </div>
  );

  return (
    <Demo>
      <div style={{ display: "flex", gap: 16 }}>
        {calendar("Work · 8:00–19:00", work, home, WORK_HOURS)}
        {calendar("Home", home, work, WORK_HOURS)}
      </div>
    </Demo>
  );
};

/** An event of an iCalendar file: its title and its length in minutes, `null` for a whole day. */
type IcsEvent = { title: string; minutes: number | null };

/** A DATE or DATE-TIME value of iCalendar (`20240515`, `20240515T090000`, `20240515T090000Z`). */
function parseIcsDate(value: string) {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value);
  if (!match) return null;
  const [, y, mo, d, h = "0", mi = "0", sec = "0", utc] = match;
  const parts = [Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(sec)] as const;
  return utc ? new Date(Date.UTC(...parts)) : new Date(...parts);
}

/**
 * The events of an iCalendar file, just enough for the story: SUMMARY, DTSTART and DTEND of each
 * VEVENT. Time zones (TZID) are read as local time; an event with no DTEND lasts an hour.
 */
function parseIcs(text: string): IcsEvent[] {
  // a line that starts with a space or a tab continues the one before
  const lines = text.replaceAll(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const events: IcsEvent[] = [];
  let fields: Map<string, string> | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") fields = new Map();
    else if (line === "END:VEVENT" && fields) {
      const start = parseIcsDate(fields.get("DTSTART") ?? "");
      const end = parseIcsDate(fields.get("DTEND") ?? "");
      const allDay = (fields.get("DTSTART") ?? "").length === 8;
      const title = (fields.get("SUMMARY") ?? "Imported event").replaceAll(/\\([,;\\])/g, "$1").replaceAll("\\n", " ");
      if (start) {
        const minutes = end ? Math.max(1, Math.round((end.getTime() - start.getTime()) / 60_000)) : 60;
        events.push({ title, minutes: allDay ? null : minutes });
      }
      fields = null;
    } else if (fields) {
      const colon = line.indexOf(":");
      // the name before its parameters: DTSTART;TZID=Europe/Berlin:20240515T090000
      if (colon > 0) fields.set(line.slice(0, colon).split(";")[0] ?? "", line.slice(colon + 1));
    }
  }
  return events;
}

/** Whether a dropped file is an iCalendar file. */
const isIcs = (file: { type: string; name: string }) => file.type === "text/calendar" || /\.ics$/i.test(file.name);

/** The events of the iCalendar files dropped, those inside dropped folders too. */
async function icsEventsOf(items: Iterable<DropItem> | AsyncIterable<DropItem>): Promise<IcsEvent[]> {
  const events: IcsEvent[] = [];
  for await (const item of items) {
    if (item.kind === "file" && isIcs(item)) events.push(...parseIcs(await item.getText()));
    else if (item.kind === "directory") events.push(...(await icsEventsOf(item.getEntries())));
  }
  return events;
}

/**
 * Files from another app: drop an iCalendar file (`.ics`) from Finder or Explorer, or a folder of
 * them, and each of its events lands one after another from where it was dropped, as long as it
 * is. On a day of the month or of the all-day row they are all-day. While the files are dragged
 * the browser keeps their content hidden: the highlight lasts `externalDropDuration` until the
 * drop reads them. `items` gives a file as `getText()` or `getFile()`, a folder as `getEntries()`.
 */
export const DropFiles = () => {
  const [store] = useState(() => createDragAndDropApi({ input: "pointer" }));
  const editable = useEditableEvents(NO_EVENTS);
  const [note, setNote] = useState("Drop an .ics file, or a folder of them, on the calendar");

  const handleDrop = async ({ start, allDay, items }: ExternalDrop) => {
    action("onExternalDrop")({ start, allDay, items });
    const imported = await icsEventsOf(items);
    let from = start;
    for (const { title, minutes } of imported) {
      if (allDay || minutes === null) {
        const end = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
        editable.onEventCreate(from, end, { allDay: true }, title);
        if (!allDay) continue;
        from = end;
      } else {
        const end = new Date(from.getTime() + minutes * 60_000);
        editable.onEventCreate(from, end, { allDay: false }, title);
        from = end;
      }
    }
    setNote(imported.length > 0 ? `Imported ${imported.length} event(s)` : "No events in what was dropped");
  };

  return (
    <Demo>
      <p style={{ margin: "0 0 8px", fontSize: 13, color: "#71717a" }}>{note}</p>
      <Calendar
        defaultViewValue={START}
        eventAllDayResolver={(event) => event.allDay ?? false}
        dragAndDrop={store}
        acceptExternalDrop={(types) => types.has("text/calendar") || types.has(DIRECTORY_DRAG_TYPE)}
        onExternalDrop={(drop) => void handleDrop(drop)}
        {...editable}
      />
    </Demo>
  );
};
