/**
 * Resources: people, rooms, machines whose events the day and week views show side by side, a
 * column each. The time of an event is worked out by days, as without them; here is which columns
 * the days make, which of them an event is in, and what it belongs to once it is moved to another.
 */
import type { DateAdapter } from "./DateAdapter";
import type { CalendarView, EventData, EventMap } from "./calendar";
import { toDayMinutes } from "./dates";
import { DAY_MINUTES } from "./internal";
import { ALL_DAYS, isDayShown, type ShownDays } from "./shownDays";

export type ResourceKey = string | number;

/** What events belong to: a person, a room, a machine. */
export interface CalendarResource {
  id: ResourceKey;
  /** Its name, above its column. */
  title: string;
}

/**
 * How the columns of the week go: `"byDay"`, each day split into the resources, to compare them on
 * a day; `"byResource"`, each resource with its whole week.
 */
export type ResourceOrder = "byDay" | "byResource";

/**
 * The resource of a column: its id, `null` for the events of none, `undefined` in a view without
 * columns of resources.
 */
export type ColumnResource = ResourceKey | null | undefined;

/** A column of the timeline: a day or, with resources, a resource's day. */
export interface TimelineColumn<TDate = Date> {
  key: string;
  date: TDate;
  /** Index of its day among the days shown. */
  dayIndex: number;
  resource: ColumnResource;
}

/** Columns in a row under one heading: a day over its resources, or a resource over its days. */
export interface TimelineColumnGroup<TDate = Date> extends TimelineColumn<TDate> {
  /** Index of its first column. */
  column: number;
  /** Number of its columns. */
  span: number;
}

/** The order of a view's columns of resources; `undefined` for one column a day. */
export function getResourceOrder(
  view: CalendarView,
  views: { day?: { resources?: boolean }; week?: { resources?: ResourceOrder } },
  resources: readonly CalendarResource[] | undefined
): ResourceOrder | undefined {
  if (!resources?.length) return undefined;
  if (view === "day") return views.day?.resources ? "byDay" : undefined;
  return view === "week" ? views.week?.resources : undefined;
}

/**
 * The columns of the timeline of `days`: a day each or, with an `order`, a resource's day each.
 * Events in these days that belong to none of the resources get a column of their own, the last.
 * A hidden day has none: `days` have it, for an event across it to keep its place.
 */
export function getTimelineColumns<TDate>(
  dateUtils: DateAdapter<TDate>,
  days: readonly TDate[],
  order?: ResourceOrder,
  resources: readonly CalendarResource[] = [],
  eventMap?: EventMap<unknown, TDate>,
  shown: ShownDays = ALL_DAYS
): TimelineColumn<TDate>[] {
  const toColumn = (dayIndex: number, resource: ColumnResource): TimelineColumn<TDate> => ({
    // by its place, not its date: a column stays the same one as the period changes
    key: `${dateUtils.getWeekDay(days[dayIndex])}${dayIndex < 7 ? "" : `+${Math.floor(dayIndex / 7)}`}${resource === undefined ? "" : resource === null ? "/" : `/${typeof resource}:${resource}`}`,
    date: days[dayIndex],
    dayIndex,
    resource,
  });
  // a day alone is shown, though hidden among others: the user has opened it
  const indexes = days
    .map((_, idx) => idx)
    .filter((idx) => days.length === 1 || isDayShown(dateUtils, days[idx], shown));
  if (!order || resources.length === 0) return indexes.map((idx) => toColumn(idx, undefined));

  const ids: (ResourceKey | null)[] = resources.map(({ id }) => id);
  const known = new Set(ids);
  const isShownOfNone = (event: EventData<unknown, TDate>) => {
    if (event.resources?.some((id) => known.has(id))) return false;
    const start = toDayMinutes(dateUtils, days[0], event.date);
    const end = start + Math.max(event.duration, 1);
    return indexes.some((idx) => start < (idx + 1) * DAY_MINUTES && end > idx * DAY_MINUTES);
  };
  if (eventMap && days.length > 0 && [...eventMap.values()].some(isShownOfNone)) ids.push(null);

  return order === "byDay"
    ? indexes.flatMap((idx) => ids.map((id) => toColumn(idx, id)))
    : ids.flatMap((id) => indexes.map((idx) => toColumn(idx, id)));
}

/** The headings over the columns of resources: a day over its resources, or a resource over its days. */
export function getTimelineColumnGroups<TDate>(
  columns: readonly TimelineColumn<TDate>[],
  order: ResourceOrder
): TimelineColumnGroup<TDate>[] {
  const groups: TimelineColumnGroup<TDate>[] = [];
  columns.forEach((column, idx) => {
    const last = groups.at(-1);
    const isSame = order === "byDay" ? last?.dayIndex === column.dayIndex : last?.resource === column.resource;
    if (last && isSame) last.span++;
    else groups.push({ ...column, column: idx, span: 1 });
  });
  return groups;
}

/** The resources of the columns, each once, in their order. */
export function getColumnResources(columns: readonly TimelineColumn<unknown>[]): ColumnResource[] {
  return [...new Set(columns.map(({ resource }) => resource))];
}

/**
 * The resources whose columns an event of `resources` is drawn in: one of none of them is in the
 * column of those (`null`).
 */
export function getEventColumnResources(
  resources: readonly ResourceKey[] | undefined,
  columns: readonly TimelineColumn<unknown>[]
): ColumnResource[] {
  const shown = getColumnResources(columns);
  if (shown.includes(undefined)) return [undefined];
  const own = shown.filter((id) => id !== null && id !== undefined && resources?.includes(id));
  return own.length > 0 ? own : [null];
}

/**
 * The columns of `resource` over the days from `firstDay` to `lastDay`, each run of columns side by
 * side as its first column and their number: a bar for each.
 */
export function getColumnRuns(
  columns: readonly TimelineColumn<unknown>[],
  resource: ColumnResource,
  firstDay: number,
  lastDay: number
): { column: number; span: number }[] {
  const runs: { column: number; span: number }[] = [];
  columns.forEach(({ dayIndex, resource: own }, idx) => {
    if (own !== resource || dayIndex < firstDay || dayIndex > lastDay) return;
    const last = runs.at(-1);
    if (last && last.column + last.span === idx) last.span++;
    else runs.push({ column: idx, span: 1 });
  });
  return runs;
}

/** The resource of a column as an attribute of the cards in it; none without columns of resources. */
export function getResourceAttribute(resource: ColumnResource): string | undefined {
  return resource === undefined ? undefined : String(resource ?? "");
}

/** The resource of a card from its attribute (see {@link getResourceAttribute}). */
export function parseResourceAttribute(
  value: string | null | undefined,
  columns: readonly TimelineColumn<unknown>[]
): ColumnResource {
  return getColumnResources(columns).find((resource) => getResourceAttribute(resource) === (value ?? undefined));
}

/** Whether an event of `resources` is drawn in more than one column of a day. */
export function isInSeveralColumns(
  resources: readonly ResourceKey[] | undefined,
  columns: readonly TimelineColumn<unknown>[]
): boolean {
  return getEventColumnResources(resources, columns).length > 1;
}

/**
 * What an event belongs to once it is moved from the column of `from` to that of `to`: `to` takes
 * the place of `from`, the other resources stay. `undefined` when it stays as it is.
 */
export function moveEventResource(
  resources: readonly ResourceKey[] = [],
  from: ColumnResource,
  to: ColumnResource
): ResourceKey[] | undefined {
  if (from === to || from === undefined || to === undefined) return undefined;
  if (to === null) return resources.filter((id) => id !== from);
  // out of the column of events of no resource: what it had is not among the calendar's
  if (from === null) return [to];
  return [...new Set(resources.map((id) => (id === from ? to : id)))];
}

/** What a new event or a drop from elsewhere belongs to in a column; `undefined` without resources. */
export function getColumnEventResources(resource: ColumnResource): ResourceKey[] | undefined {
  return resource === undefined ? undefined : resource === null ? [] : [resource];
}

/** The names of an event's resources, to announce where it is; empty in a view without them. */
export function formatEventResources(
  resources: readonly ResourceKey[] | undefined,
  columns: readonly TimelineColumn<unknown>[],
  titles: readonly CalendarResource[] = [],
  noResource = ""
): string {
  return getEventColumnResources(resources, columns)
    .filter((id) => id !== undefined)
    .map((id) => (id === null ? noResource : titles.find((resource) => resource.id === id)?.title))
    .filter(Boolean)
    .join(", ");
}
