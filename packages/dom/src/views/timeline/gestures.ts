import { getColumnEventResources, resizeEventRange, timelineToChangeInfo, TOUCH_HOLD_DELAY } from "@weekwise/core";

import { blockTouchScroll, setDragCursor } from "../../dom";
import { parseKey, partsOf, type ViewContext } from "../context";
import { createGestureSession } from "../pointer";
import { EVENT_SELECTOR } from "./drawers";
import { createEventGhosts, createSpotlights } from "./ghosts";
import type { TimelineModel } from "./model";
import type { TimelineSurface } from "./surface";

/**
 * The timeline's own gestures: a new event drawn on an empty part of a day, and an event resized by
 * its top or bottom edge. Moving an event is the store's drag (see `bindTimelineDragging`).
 */
export function bindTimelineGestures(ctx: ViewContext, model: TimelineModel, surface: TimelineSurface) {
  const { root, viewport, preview } = surface;
  const { timeStep } = ctx;

  const session = createGestureSession(ctx);
  const scroller = surface.createScroller(session.refresh);

  const finish = () => {
    setDragCursor(null);
    preview.hide();
    scroller?.stop();
  };

  /** What is drawn from the step `anchor` to `minute`: whole steps, in the day's editable range. */
  const drawnRange = (anchor: number, minute: number, [frameTop, frameBottom]: [number, number]) => {
    const isDown = minute >= anchor;
    const top = Math.max(isDown ? anchor : model.snapDown(minute), frameTop);
    const end = Math.min(isDown ? Math.max(model.snapUp(minute), anchor + timeStep) : anchor + timeStep, frameBottom);
    return { top: end - top < timeStep ? Math.max(end - timeStep, frameTop) : top, end };
  };

  const startCreate = (down: PointerEvent, column: number) => {
    const { date, resource } = model.columns[column];
    if (!model.canEditDay(date)) return;
    const frame = model.frameOf(date);
    const startMinute = surface.minuteAt(down.clientY);
    if (startMinute < frame[0] || startMinute > frame[1]) return;

    const anchor = model.snapDown(startMinute);
    const spotlights = createSpotlights(model, surface);
    let drawn = { top: anchor, end: anchor + timeStep };

    session.start(
      down,
      Math.max(Math.min(5, timeStep), 1),
      {
        onMove: ({ clientX: x, clientY: y }) => {
          drawn = drawnRange(anchor, surface.minuteAt(y), frame);
          const { top, end } = drawn;
          spotlights.draw([{ column, start: top, duration: end - top }]);
          preview.show(x, y, ctx.previewText(date, top, end - top));
          scroller?.update(x, y);
        },
        onEnd: () => {
          spotlights.remove();
          finish();
          const { top, end } = drawn;
          if (end <= top) return;
          const resources = getColumnEventResources(resource);
          ctx.createEvent(date, {
            ...timelineToChangeInfo(top, end - top, ctx.bounds),
            ...(resources && { resources }),
          });
        },
        onCancel: () => {
          spotlights.remove();
          finish();
        },
      },
      TOUCH_HOLD_DELAY
    );
  };

  // Into other days too (like macOS Calendar): past midnight the first day fills to its end and the
  // pointer's day takes the rest.
  const startResize = (down: PointerEvent, element: HTMLElement, edge: "top" | "bottom") => {
    const event = ctx.eventMap.get(parseKey(element, ctx));
    if (!event) return;
    const original = model.rangeOf(event);
    const [start, end] = original;
    const parts = partsOf(viewport, EVENT_SELECTOR, element.dataset.key);
    const ghosts = createEventGhosts(ctx, model, surface, event, "ww-event--ghost ww-event--resizing");
    let range = original;

    const stop = () => {
      ghosts.remove();
      finish();
      root.classList.remove("ww-dayweek--resizing");
    };

    session.start(down, 1, {
      onStart: () => {
        parts.forEach((part) => part.classList.add("ww-event--hidden"));
        root.classList.add("ww-dayweek--resizing");
        setDragCursor("ns-resize");
      },
      onMove: ({ clientX: x, clientY: y }) => {
        const { dayIndex } = surface.columnAt(x);
        const minute = model.snap(surface.minuteAt(y));
        const next = resizeEventRange({ start, end }, edge, dayIndex, minute, model.placement);
        // Where the edge cannot go, the last valid range stays.
        if (next) range = next;
        ghosts.draw(range, event.resources);
        setDragCursor(next ? "ns-resize" : "not-allowed");
        surface.showTimeOf(x, y, range);
        scroller?.update(x, y);
      },
      onEnd: () => {
        stop();
        if (range[0] !== start || range[1] !== end) {
          const { date, info } = model.changeOf(range);
          ctx.changeEvent(event.key, date, info);
        }
        ctx.refresh();
      },
      onCancel: () => {
        stop();
        ctx.refresh();
      },
    });
  };

  // a swipe scrolls the calendar; a long press creates or moves an event
  blockTouchScroll(viewport);
  viewport.addEventListener("pointerdown", (e) => {
    if (!session.accepts(e)) return;
    const target = e.target as Element;

    const handle = target.closest<HTMLElement>(".ww-event__resize");
    if (handle) {
      e.preventDefault();
      const part = handle.closest<HTMLElement>(".ww-event");
      if (part) startResize(e, part, handle.dataset.edge as "top" | "bottom");
      return;
    }

    // an event is moved by the store's drag
    if (target.closest(".ww-event")) return;

    const drawer = target.closest<HTMLElement>(".ww-dayweek__drawer");
    if (drawer) {
      e.preventDefault();
      startCreate(e, Number(drawer.dataset.index));
    }
  });
}
