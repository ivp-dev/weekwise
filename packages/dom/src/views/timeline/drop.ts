import {
  getColumnEventResources,
  getRangePreview,
  isMultiDayRange,
  moveEventResource,
  placeEventRange,
  placeExternalDrop,
  shallowEqual,
  type ResourceKey,
} from "@weekwise/core";
import type { Coordinates, DropItem, IDragTypes } from "@weekwise/dnd";

import type { ExternalDrag } from "../../types";
import { clamp, DAY_MINUTES, type EventData, type ViewContext } from "../context";
import { createExternalCards, draggedFromElsewhere } from "../eventDrags";
import { createEventGhosts, createGhosts, createSpotlights, type Ghosts } from "./ghosts";
import type { MinuteRange, TimelineModel } from "./model";
import type { TimelineSurface } from "./surface";

/** An event of the timeline being dragged. */
export interface MovingEvent {
  event: EventData;
  original: MinuteRange;
  /** Minutes from the event's start to the point it was grabbed at: kept while it moves. */
  grabOffset: number;
}

/**
 * What the timeline shows of a drag over it, and what a drop there does. Each `show…` draws the
 * drag at the pointer, blocked where it cannot land, and returns whether it can.
 */
export function createTimelineDrop(ctx: ViewContext, model: TimelineModel, surface: TimelineSurface) {
  const spotlights = createSpotlights(model, surface);
  let ghosts: Ghosts | null = null;
  let apply: ((items: DropItem[]) => void) | null = null;

  const showTime = ({ x, y }: Coordinates, range: MinuteRange, valid: boolean) => {
    if (valid) surface.showTimeOf(x, y, range);
    else surface.preview.hide();
  };

  /** Draws the calendar's own event as if it were at `range`. */
  const drawEvent = (
    event: EventData,
    point: Coordinates,
    range: MinuteRange,
    resources: readonly ResourceKey[] | undefined,
    valid: boolean
  ) => {
    ghosts ??= createEventGhosts(ctx, model, surface, event, "ww-event--ghost");
    ghosts.draw(range, resources ?? event.resources, !valid);
    showTime(point, range, valid);
  };

  /** Ghosts of a drag from elsewhere, first at `range`; null where `renderExternalDrop` draws nothing. */
  const createExternalGhosts = (drag: ExternalDrag, range: MinuteRange) => {
    const whole = { allDay: false, preview: getRangePreview(ctx.dateUtils, model.days[0], range) };
    const renderCard = createExternalCards(ctx, drag, whole);
    return (
      renderCard &&
      createGhosts(ctx, model, surface, "ww-event--ghost", ({ isStart, isEnd }, preview) =>
        renderCard({ isStart, isEnd, allDay: false, preview })
      )
    );
  };

  return {
    /** An event of the timeline, moved. */
    showMove({ event, original, grabOffset }: MovingEvent, point: Coordinates) {
      const { dayIndex, resource } = surface.columnAt(point.x);
      // a one-day event stays in the pointer's day, one across midnight keeps its days
      const { range, valid } = placeEventRange(
        event.duration,
        grabOffset,
        isMultiDayRange(original),
        dayIndex,
        surface.minuteAt(point.y),
        model.placement,
        true
      );
      const resources = moveEventResource(event.resources, ctx.grabbedResource, resource);
      drawEvent(event, point, range, resources, valid);

      const isResourceMoved = resources !== undefined && !shallowEqual(resources, event.resources);
      const isMoved = range[0] !== original[0] || isResourceMoved;
      const { date, info } = model.changeOf(range);
      apply =
        valid && isMoved ? () => ctx.changeEvent(event.key, date, { ...info, ...(resources && { resources }) }) : null;
      return valid;
    },

    /** An all-day event, which becomes an hour, all of it inside the timeline. */
    showHour(event: EventData, point: Coordinates) {
      const { bounds, timeStep } = ctx;
      const { dayIndex, date, resource } = surface.columnAt(point.x);
      const [frameTop, frameBottom] = model.frameOf(date);
      const duration = Math.max(60, timeStep);
      const timelineMinutes = (bounds.hideMinMaxTime ? bounds.hourMax - bounds.hourMin : 24) * 60;
      const top = clamp(model.snapDown(surface.minuteAt(point.y)), 0, timelineMinutes - duration);
      const valid = model.canEditDay(date) && top >= frameTop && top + duration <= frameBottom;
      const from = model.offset + top;
      const start = dayIndex * DAY_MINUTES + from;
      const resources = moveEventResource(event.resources, ctx.grabbedResource, resource);
      drawEvent(event, point, [start, start + duration], resources, valid);

      const info = { from, duration, allDay: false, ...(resources && { resources }) };
      apply = valid ? () => ctx.changeEvent(event.key, date, info) : null;
      return valid;
    },

    /**
     * A drag from elsewhere, as an event moved there would be: an event of another calendar as long
     * as it is, with the point it was grabbed at under the pointer, across midnight in every day it
     * reaches; anything else from the step under the pointer, `externalDropDuration` long.
     */
    showExternal(types: IDragTypes, point: Coordinates) {
      const data = draggedFromElsewhere(ctx);
      const { dayIndex, resource } = surface.columnAt(point.x);
      const { range, valid } = placeExternalDrop(
        ctx.dateUtils,
        data,
        ctx.externalDropDuration,
        dayIndex,
        surface.minuteAt(point.y),
        model.placement
      );
      const resources = getColumnEventResources(resource);
      // Drawn by `renderExternalDrop`, as a moved event is; else the place is highlighted. Whether
      // it draws is asked as the drag comes over the timeline.
      if (!ghosts && !spotlights.isShown()) ghosts = createExternalGhosts({ types, event: data }, range);
      ghosts?.draw(range, resources, !valid);
      // highlighted only where it can land: elsewhere the cursor tells it cannot
      spotlights.draw(ghosts || !valid ? [] : surface.placesOf(range, resources));
      showTime(point, range, valid);

      const { date, info } = model.changeOf(range);
      apply = valid ? (items) => ctx.dropExternal(date, { ...info, ...(resources && { resources }) }, items) : null;
      return valid;
    },

    /** The drag left the timeline: what it showed goes. */
    hide() {
      ghosts?.remove();
      ghosts = null;
      spotlights.remove();
      apply = null;
      surface.preview.hide();
    },

    /** Drops where it was last shown: nothing where it could not land or has not moved. */
    apply: (items: DropItem[]) => apply?.(items),
  };
}
