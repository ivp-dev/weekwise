import type { CalendarDate } from "@weekwise/core";
import { useCallback, useMemo, useRef } from "react";
import type { HTMLAttributes } from "react";

import { useCalendarDateUtils, useMessages } from "../../date-localization";
import { useLinkedScroll, useMergedRefs, useRefList, useScrollBarSize, useToday } from "../../hooks";
import useEventResize from "../../hooks/useEventResize";
import useTimelineDrop from "../../hooks/useTimelineDrop";
import useOpenDay from "../../hooks/useOpenDay";

import type { EventData, ExternalDrag } from "../../Calendar.types";
import { useCalendarContext } from "../../contexts/CalendarContext";
import CalendarViewportContext from "../../contexts/CalendarViewportContext";
import DayWeekViewContext from "../../contexts/DayWeekViewContext";
import {
  arrangeEventsByDay,
  buildTimeRows,
  cx,
  getDayLabel,
  getTimeFrame as getDayTimeFrame,
  getRangePreview,
  getTimelineColumnGroups,
  resolveEventChange,
  splitIntoColumns,
  type ColumnResource,
  type ColumnSegment,
  type MeasuredEventData as CoreMeasuredEventData,
  type TimeRowData,
} from "@weekwise/core";

import DayWeekDrawer from "../day-week-drawer";
import DayWeekEvent from "../day-week-event";
import DragOverlay from "../drag-overlay";
import PointerPopover from "../pointer-popover";
import { DayWeekEventPreview } from "../day-week-event";
import type { CSSVarStyle } from "../../utils/css";
import { hasContent } from "../../utils/content";

import AllDayRow from "./AllDayRow";
import HiddenEvents from "./HiddenEvents";
import useTimeColumnWidth from "./useTimeColumnWidth";

import styles from "./DayWeekView.module.css";

export type DayWeekViewProps = HTMLAttributes<HTMLDivElement>;

export interface DayWeekHeaderCellData {
  day: number;
  weekDayName: string;
  weekDayNumber: number;
  isToday: boolean;
  attributes?: Record<string, string | number | boolean>;
  targetDate: CalendarDate;
}

/** A laid-out event in a day column; its dates are the adapter's, only the adapter reads them. */
export type MeasuredEventData = CoreMeasuredEventData<unknown, CalendarDate>;

/**
 * What a day/week event carries while dragged. Dragged items travel as JSON, so the date
 * is a timestamp: not every date type survives JSON.
 */
export type DayWeekDragItem = Omit<MeasuredEventData, "rect" | "date"> & {
  date: number;
  /** The resource of the column it was taken from, in a view with them. */
  resource?: ColumnResource;
};

export type { TimeRowData };

export interface EventGroup {
  date: CalendarDate;
  events: EventData[];
}

export interface EventArrangedGroup {
  date: CalendarDate;
  events: MeasuredEventData[];
}

export interface DayWeekViewDropTargetData {
  date: CalendarDate;
  /** A day of the row of all-day events (`true`), or of the timeline: what a dropped event becomes. */
  allDay: boolean;
  /** Index of its column in the timeline. */
  column: number;
}

const NO_PARTS: ColumnSegment[] = [];

/** Width of the time column when `--ww-time-column` is not set, per calendar size. */
const TIME_COLUMN_WIDTH = { regular: 64, compact: 44, narrow: 40 } as const;

export default function DayWeekView(props: DayWeekViewProps) {
  const {
    hourMin,
    hourMax,
    view,
    eventMap,
    allDayRow,
    preventOutBoundsChanges,
    allowAcrossMidnight,
    eventRenderer,
    hourHeight,
    timeStep,
    scrollable,
    size,
    hideMinMaxTime,
    disabled,
    getIsDayDisabled,
    onEventChange,
    pointerPreviewRenderer,
    externalDropDuration,
    getDraggedFromElsewhere,
    externalDropRenderer,
    getDraggedPayload,
    onExternalDrop,
    resources,
    resourceOrder,
    days,
    columns: timeline,
  } = useCalendarContext();

  const dateUtils = useCalendarDateUtils();
  const messages = useMessages();
  const { getMonthDay, getWeekDay, isToday, weekDayShortName } = dateUtils;
  const today = useToday();
  const openDay = useOpenDay(view);

  const rootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const allDayRef = useRef<HTMLDivElement>(null);
  // the columns of many resources scroll sideways, their headings with them
  useLinkedScroll(resourceOrder !== undefined, bodyRef, headRef, allDayRow ? allDayRef : undefined);
  // the columns by index: resizing an event picks its day among them
  const columns = useRefList<HTMLDivElement>();

  const timeRows = useMemo(
    () => buildTimeRows(dateUtils, timeStep, { hourMin, hourMax, hideMinMaxTime }, preventOutBoundsChanges),
    [dateUtils, timeStep, hourMin, hourMax, hideMinMaxTime, preventOutBoundsChanges]
  );

  const timeLabels = useMemo(() => timeRows.map(({ time }) => time), [timeRows]);
  // the time labels by row: the time column is as wide as the longest of them needs
  const timeLabelElements = useRefList<HTMLTimeElement>();
  const timeColumnWidth = useTimeColumnWidth(rootRef, timeLabelElements.elements, timeLabels, TIME_COLUMN_WIDTH[size]);

  const bounds = useMemo(() => ({ hourMin, hourMax, hideMinMaxTime }), [hourMin, hourMax, hideMinMaxTime]);

  // Laid out in minutes (rects are percentages of the timeline).
  const eventGroups = useMemo<EventArrangedGroup[]>(
    () => arrangeEventsByDay(eventMap, dateUtils, timeRows.length * 60, days, bounds, timeline),
    [eventMap, dateUtils, timeRows.length, days, bounds, timeline]
  );

  const eventColumns = useMemo(() => eventGroups.map(({ events }) => events), [eventGroups]);

  const {
    state: resizing,
    actions: resize,
    previewOf,
  } = useEventResize({
    days,
    viewportRef,
    columns: timeline,
    columnsRef: columns.elements,
    dateUtils,
    bounds,
    timeStep,
    preventOutBoundsChanges,
    allowAcrossMidnight,
    disabled,
    getIsDayDisabled,
    eventMap: eventMap,
    onEventChange,
  });

  // The resized event, one part per column its new range covers.
  const resizingResources = resizing ? eventMap.get(resizing.key)?.resources : undefined;
  const resizeParts = useMemo(
    () => (resizing ? splitIntoColumns(resizing.range, days.length, bounds, timeline, resizingResources) : []),
    [resizing, days.length, bounds, timeline, resizingResources]
  );
  // A drag from elsewhere, or an event moved across midnight or in several columns, over the
  // timeline: where it would land, one part per column it reaches.
  const {
    state: dropping,
    actions: timelineDrop,
    previewOf: dropPreviewOf,
  } = useTimelineDrop({
    days,
    dateUtils,
    bounds,
    timeStep,
    preventOutBoundsChanges,
    allowAcrossMidnight,
    disabled,
    getIsDayDisabled,
    columns: timeline,
    eventMap,
    externalDropDuration,
    getDraggedFromElsewhere,
    getDraggedPayload,
    onEventChange,
    onExternalDrop,
  });
  const dropParts = useMemo(
    () => (dropping ? splitIntoColumns(dropping.range, days.length, bounds, timeline, dropping.resources) : []),
    [dropping, days.length, bounds, timeline]
  );
  const movingEvent = dropping?.key !== undefined ? eventMap.get(dropping.key) : undefined;

  // where the resized or moved event would be: its content shows that time
  const resizePreview = useMemo(
    () => (resizing && days[0] ? getRangePreview(dateUtils, days[0], resizing.range) : undefined),
    [dateUtils, days, resizing]
  );
  const dropPreview = useMemo(
    () => (dropping && days[0] ? getRangePreview(dateUtils, days[0], dropping.range) : undefined),
    [dateUtils, days, dropping]
  );
  // A drag from elsewhere is drawn by `renderExternalDrop`, as a moved event is; where it draws
  // nothing, the place it would land is highlighted.
  const draggedTypes = dropping?.key === undefined ? dropping?.types : undefined;
  const externalDrag = useMemo<ExternalDrag | null>(
    () => (draggedTypes ? { types: draggedTypes, event: getDraggedFromElsewhere() } : null),
    [draggedTypes, getDraggedFromElsewhere]
  );
  const renderExternal = (part: { isStart: boolean; isEnd: boolean }) =>
    externalDrag
      ? externalDropRenderer.current?.(externalDrag, view, {
          isStart: part.isStart,
          isEnd: part.isEnd,
          allDay: false,
          preview: dropPreview,
        })
      : undefined;
  const externalContent = renderExternal({ isStart: true, isEnd: true });
  const drawsExternal = hasContent(externalContent);
  // only where it can land: elsewhere the cursor tells it cannot
  const externalParts = draggedTypes && !drawsExternal && dropping?.valid ? dropParts : NO_PARTS;
  // a single-day event moved: the drag overlay shows the time at the step it is over
  const getOverlayPreview = useCallback(
    (target: DayWeekViewDropTargetData, transform: { top: number; height: number }) => {
      const minutes = (px: number) => Math.round(px / (hourHeight / 60) / timeStep) * timeStep;
      const offset = hideMinMaxTime ? hourMin * 60 : 0;
      return resolveEventChange(dateUtils, target.date, {
        from: offset + minutes(transform.top),
        duration: minutes(transform.height),
        allDay: false,
      });
    },
    [dateUtils, hideMinMaxTime, hourMin, hourHeight, timeStep]
  );

  const resizingEvent = resizing ? eventMap.get(resizing.key) : undefined;
  const resizingValue = resizingEvent?.value;

  const getTimeFrame = useCallback<(date: CalendarDate) => [number, number]>(
    (targetDate: CalendarDate) => getDayTimeFrame(dateUtils, targetDate, { hourMin, hourMax, hideMinMaxTime }),
    [dateUtils, hideMinMaxTime, hourMax, hourMin]
  );

  const weekDays = useMemo(
    () =>
      days.map<DayWeekHeaderCellData>((date) => {
        const weekDayNumber = getWeekDay(date);
        const dayIsToday = isToday(date);
        return {
          attributes: dayIsToday ? { ["data-is-today"]: true } : undefined,
          day: getMonthDay(date),
          isToday: dayIsToday,
          targetDate: date,
          weekDayName: weekDayShortName(weekDayNumber),
          weekDayNumber,
        };
      }),
    // `today` marks another day when the date rolls over at midnight
    // oxlint-disable-next-line react/memo-dependencies, react-hooks/exhaustive-deps
    [today, days, getMonthDay, getWeekDay, isToday, weekDayShortName]
  );

  const scrollbarSize = useScrollBarSize();

  const rootProps = props;

  const headClassName = styles.root__head;
  const hasEvents = eventColumns.some((events) => events.length > 0);
  const bodyClassName = styles.root__body;
  const viewportClassName = styles.root__viewport;
  const columnClassName = styles.root__column;
  const headerCellClassName = styles.root__headerCell;
  const headerCellDayClassName = styles.root__headerCellDay;
  const rowClassName = styles.root__row;
  const timeClassName = styles.root__rowHeadTime;
  const timeStepClassName = styles.root__timeStep;

  const handleViewportRef = useMergedRefs(viewportRef);

  const contextValue = useMemo(
    () => ({
      viewportRef,
      getTimeFrame,
      pxPerMinute: hourHeight / 60,
      resize,
      resizing,
      timelineDrop,
      externalParts,
    }),
    [viewportRef, getTimeFrame, hourHeight, resize, resizing, timelineDrop, externalParts]
  );

  const viewportContextValue = useMemo(() => ({ viewportRef }), [viewportRef]);

  const renderEvent = (eventData: MeasuredEventData, idx: number, column: number) => {
    return (
      <DayWeekEvent key={eventData.key} data-idx={idx} eventData={eventData} column={column}>
        {eventRenderer.current?.(eventData.value, view, {
          isStart: eventData.isStart,
          isEnd: eventData.isEnd,
          allDay: false,
          occurrence: eventData.occurrence,
        })}
      </DayWeekEvent>
    );
  };

  const titleOf = (resource: ColumnResource) =>
    resources.find(({ id }) => id === resource)?.title ?? messages.noResource;

  /** The heading of a day; over its resources, it stays in sight while they scroll. */
  const renderDayHeading = (dayIndex: number, key: string, place?: { column: number; span: number }) => {
    const weekDay = weekDays[dayIndex];
    if (!weekDay) return null;
    const label = (
      <>
        <span className={headerCellDayClassName}>{weekDay.day}</span>{" "}
        <span className={styles.root__headerCellLabel}>
          <span className={styles.root__headerCellName}>{weekDay.weekDayName}</span>{" "}
          {weekDay.isToday && <span className={styles.root__headerCellToday}>{messages.today}</span>}
        </span>
      </>
    );
    const content = place ? <span className={styles.root__groupLabel}>{label}</span> : label;
    const cellProps = {
      ...weekDay.attributes,
      style: place && { gridColumn: `${place.column + 2} / span ${place.span}` },
    };
    const className = cx(headerCellClassName, { [styles.root__headerCell_isGroup]: place !== undefined });
    // a day of the week opens in the day view
    return openDay ? (
      <button
        key={key}
        type="button"
        className={cx(className, styles.root__headerCell_isButton)}
        aria-label={getDayLabel(dateUtils, weekDay.targetDate, [
          weekDay.weekDayName,
          weekDay.isToday && messages.today,
        ])}
        aria-current={weekDay.isToday ? "date" : undefined}
        onClick={() => openDay(weekDay.targetDate)}
        {...cellProps}
      >
        {content}
      </button>
    ) : (
      <div key={key} className={className} {...cellProps}>
        {content}
      </div>
    );
  };

  const renderResourceHeading = (key: string, column: number, span: number) => {
    const { resource, dayIndex } = timeline[column];
    const isGroup = resourceOrder === "byResource";
    return (
      <div
        key={key}
        className={cx(styles.root__resource, { [styles.root__resource_isGroup]: isGroup })}
        title={titleOf(resource)}
        style={{ gridColumn: `${column + 2} / span ${span}` }}
        {...(isGroup ? undefined : weekDays[dayIndex]?.attributes)}
      >
        <span className={styles.root__resourceTitle}>{titleOf(resource)}</span>
      </div>
    );
  };

  // with resources, two rows: the days over their resources, or the resources over their days
  const columnGroups = resourceOrder ? getTimelineColumnGroups(timeline, resourceOrder) : [];
  const isGroupEnd = (idx: number) => columnGroups.some(({ column }) => column === idx + 1);

  return (
    <DayWeekViewContext.Provider value={contextValue}>
      <CalendarViewportContext.Provider value={viewportContextValue}>
        <>
          <div
            {...rootProps}
            ref={rootRef}
            className={cx(rootProps.className, styles.root, {
              [styles.root_scrollable]: scrollable,
              [styles.root_hasResources]: resourceOrder !== undefined,
            })}
            style={
              {
                ...rootProps.style,
                ["--calendar-column-count"]: timeline.length,
                ["--scrollbar-width"]: scrollbarSize.width,
                ["--scrollbar-height"]: scrollbarSize.height,
                ...(timeColumnWidth !== undefined && { ["--ww-time-column"]: `${timeColumnWidth}px` }),
              } as CSSVarStyle
            }
          >
            <div ref={headRef} className={headClassName}>
              <div className={cx(headerCellClassName, styles.root__corner)} />
              {resourceOrder === "byDay"
                ? columnGroups.map((group) => renderDayHeading(group.dayIndex, `day/${group.key}`, group))
                : columnGroups.map(({ key, column, span }) => renderResourceHeading(`of/${key}`, column, span))}
              {timeline.map(({ key, dayIndex }, column) =>
                resourceOrder === "byDay" ? renderResourceHeading(key, column, 1) : renderDayHeading(dayIndex, key)
              )}
            </div>
            {allDayRow && <AllDayRow days={days} elementRef={allDayRef} />}
            <div className={styles.root__main}>
              <div
                ref={bodyRef}
                className={bodyClassName}
                data-ww-scroll
                // without events in it to go to, the keys scroll the timeline itself
                tabIndex={scrollable && !hasEvents ? 0 : undefined}
              >
                <div
                  ref={handleViewportRef}
                  className={viewportClassName}
                  data-ww-resources={resourceOrder}
                  style={{ height: timeRows.length * hourHeight }}
                >
                  <div className={columnClassName}>
                    {timeRows.map(({ value, steps }, idx) => (
                      <div
                        key={value}
                        className={rowClassName}
                        style={
                          {
                            height: hourHeight,
                            ["--translateY"]: idx * hourHeight,
                            ["--calendar-rows-count"]: steps.length,
                          } as CSSVarStyle
                        }
                      >
                        {steps.map(([step, , overTime], stepIdx) => (
                          <div
                            key={step}
                            className={cx(timeStepClassName, {
                              [styles.root__timeStep_overTime]: overTime,
                            })}
                            style={
                              overTime
                                ? ({
                                    "--ww-y": `${idx * hourHeight + (stepIdx * hourHeight) / steps.length}px`,
                                  } as CSSVarStyle)
                                : undefined
                            }
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                  {timeline.map(({ key, date, dayIndex, resource }, column) => (
                    <div
                      key={key}
                      ref={columns.refAt(column)}
                      className={cx(columnClassName, { [styles.root__column_isGroupEnd]: isGroupEnd(column) })}
                      data-day-index={dayIndex}
                      {...weekDays[dayIndex]?.attributes}
                    >
                      <DayWeekDrawer
                        id={key}
                        targetDate={date}
                        column={column}
                        // the headings do not tell a screen reader whose column an event is in
                        {...(resource !== undefined && {
                          role: "group",
                          "aria-label": `${titleOf(resource)}, ${dateUtils.format(date, "dateLong")}`,
                        })}
                      >
                        {eventColumns[column]?.map((eventData, idx) => renderEvent(eventData, idx, column))}
                        {resizeParts
                          .filter((part) => part.column === column)
                          .map((part) => (
                            <DayWeekEventPreview key="resize" part={part} timelineMinutes={timeRows.length * 60}>
                              {resizingValue !== undefined
                                ? eventRenderer.current?.(resizingValue, view, {
                                    isStart: part.isStart,
                                    isEnd: part.isEnd,
                                    allDay: false,
                                    occurrence: resizingEvent?.occurrence,
                                    preview: resizePreview,
                                  })
                                : null}
                            </DayWeekEventPreview>
                          ))}
                        {(movingEvent || drawsExternal) &&
                          dropParts
                            .filter((part) => part.column === column)
                            .map((part) => (
                              <DayWeekEventPreview
                                key="move"
                                part={part}
                                timelineMinutes={timeRows.length * 60}
                                blocked={!dropping?.valid}
                              >
                                {movingEvent
                                  ? eventRenderer.current?.(movingEvent.value, view, {
                                      isStart: part.isStart,
                                      isEnd: part.isEnd,
                                      allDay: false,
                                      occurrence: movingEvent.occurrence,
                                      preview: dropPreview,
                                    })
                                  : part.isStart && part.isEnd
                                    ? externalContent
                                    : renderExternal(part)}
                              </DayWeekEventPreview>
                            ))}
                      </DayWeekDrawer>
                    </div>
                  ))}
                  {/* beside the columns that scroll sideways, over them */}
                  <div className={styles.root__times}>
                    {timeRows.map(({ time, value }, idx) => (
                      <time
                        key={value}
                        ref={timeLabelElements.refAt(idx)}
                        className={timeClassName}
                        style={{ height: hourHeight }}
                      >
                        {time}
                      </time>
                    ))}
                  </div>
                </div>
              </div>
              {scrollable && <HiddenEvents scrollerRef={bodyRef} columns={eventColumns} hourHeight={hourHeight} />}
            </div>
          </div>

          <DragOverlay pxPerMinute={hourHeight / 60} drawsEvents="severalColumns" getPreview={getOverlayPreview} />
          {dropping?.valid && (
            <PointerPopover coordinates={{ x: dropping.x, y: dropping.y }}>
              {(() => {
                const { date, top, duration } = dropPreviewOf(dropping.range);
                return pointerPreviewRenderer.current?.(date, top, duration);
              })()}
            </PointerPopover>
          )}
          {resizing && !resizing.blocked && (
            <PointerPopover coordinates={{ x: resizing.x, y: resizing.y }}>
              {(() => {
                const { date, top, duration } = previewOf(resizing.range);
                return pointerPreviewRenderer.current?.(date, top, duration);
              })()}
            </PointerPopover>
          )}
        </>
      </CalendarViewportContext.Provider>
    </DayWeekViewContext.Provider>
  );
}
