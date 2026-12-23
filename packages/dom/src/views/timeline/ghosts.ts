import {
  getRangePreview,
  type CalendarDate,
  type ColumnSegment,
  type EventPreview,
  type EventSegment,
  type ResourceKey,
} from "@weekwise/core";

import { h } from "../../dom";
import type { EventData, ViewContext } from "../context";
import { eventClasses } from "./drawers";
import type { MinuteRange, TimelineModel } from "./model";
import type { TimelineSurface } from "./surface";

/** Draws the card of a ghost, with where the range would be; null for an empty one. */
type RenderGhost = (segment: EventSegment, preview: EventPreview<CalendarDate>) => Node | null;

/**
 * Stand-ins of an event while it is moved or resized, or of a drag from elsewhere: one per column
 * the range covers (see `placesOf`), across the full width of each.
 */
export function createGhosts(
  ctx: ViewContext,
  model: TimelineModel,
  surface: TimelineSurface,
  className: string,
  render: RenderGhost
) {
  const toPercent = (minutes: number) => `${(minutes / model.totalMinutes) * 100}%`;
  let elements: HTMLElement[] = [];
  /** The range the content shows the time of. */
  let shown = "";

  const remove = () => {
    elements.forEach((element) => element.remove());
    elements = [];
    shown = "";
  };

  return {
    draw(range: MinuteRange, resources: readonly ResourceKey[] | undefined, blocked = false) {
      const places = surface.placesOf(range, resources);
      // Re-create only when the days change; otherwise move the existing ones.
      if (places.length !== elements.length) {
        remove();
        elements = places.map(() => h("div", { "aria-hidden": "true" }, h("div", { class: "ww-event__content" })));
      }
      // the content shows where the event would be: re-drawn when that changes
      const key = range.join(":");
      const changed = key !== shown;
      shown = key;
      const where = getRangePreview(ctx.dateUtils, model.days[0], range);
      places.forEach((segment, idx) => {
        const element = elements[idx];
        element.className = eventClasses(`ww-event ${className}`, segment);
        element.classList.toggle("ww-event--blocked", blocked);
        Object.assign(element.style, {
          top: toPercent(segment.start),
          height: toPercent(segment.duration),
          left: "0%",
          width: "100%",
        });
        if (changed) element.firstElementChild?.replaceChildren(render(segment, where) ?? "");
        const container = surface.drawers[segment.column].querySelector<HTMLElement>(".ww-dayweek__events");
        if (container && element.parentElement !== container) container.append(element);
      });
    },
    remove,
  };
}

export type Ghosts = ReturnType<typeof createGhosts>;

/** Ghosts of the calendar's own `event`, its content showing where it would be. */
export const createEventGhosts = (
  ctx: ViewContext,
  model: TimelineModel,
  surface: TimelineSurface,
  event: EventData,
  className: string
) =>
  createGhosts(ctx, model, surface, className, ({ isStart, isEnd }, preview) =>
    ctx.renderEventContent(event, { isStart, isEnd, allDay: false, preview })
  );

/** Highlighted places in the columns: of a new event being drawn, or of a drag that nothing draws. */
export function createSpotlights({ pxPerMinute }: TimelineModel, { drawers }: TimelineSurface) {
  let elements: HTMLElement[] = [];

  const remove = () => {
    elements.forEach((element) => element.remove());
    elements = [];
  };

  return {
    draw(places: readonly Pick<ColumnSegment, "column" | "start" | "duration">[]) {
      // re-created only when their number changes
      if (places.length !== elements.length) {
        remove();
        elements = places.map(() => h("div", { class: "ww-dayweek__spotlight" }));
      }
      places.forEach(({ column, start, duration }, idx) => {
        const element = elements[idx];
        element.style.top = `${start * pxPerMinute}px`;
        element.style.height = `${duration * pxPerMinute}px`;
        if (element.parentElement !== drawers[column]) drawers[column].append(element);
      });
    },
    remove,
    isShown: () => elements.length > 0,
  };
}
