import {
  getClientRect,
  getScrollDirectionAndSpeed,
  getWindow,
  Rect,
  type ClientRect,
  type Coordinates,
} from "@weekwise/core";

/** What is held near a container's edge: the pointer, or the whole rect of the moved element. */
export type AutoScrollActivator = "pointer" | "draggableRect";

/**
 * The order the containers are tried in: `"treeOrder"` from the outermost (the document) in,
 * `"reversedTreeOrder"` from the innermost out.
 */
export type AutoScrollOrder = "treeOrder" | "reversedTreeOrder";

export type AutoScrollerOptions = {
  /** Pixels scrolled per tick at the very edge. Default `10`. */
  acceleration?: number;
  /** What has to be near an edge. Default `"pointer"`. */
  activator?: AutoScrollActivator;
  /** Whether a container may scroll; the next one is tried if not. */
  canScroll?: (element: Element) => boolean;
  /** Milliseconds between ticks. Default `5`. */
  interval?: number;
  /** Default `"treeOrder"`. */
  order?: AutoScrollOrder;
  /** The edge zone, as a fraction of the container's size on each axis. Default `0.05`. */
  threshold?: { x: number; y: number };
  /** A container scrolled: the content moved under a pointer that may be still. */
  onScroll?: () => void;
};

/** Where things are as a move goes on: see `AutoScroller.update`. */
export type AutoScrollState = {
  /** The pointer, for the `"pointer"` activator. */
  pointer: Coordinates | null;
  /** The moved element's rect, for the `"draggableRect"` activator. */
  activeRect?: ClientRect | null;
  /** The moved element's scrollable ancestors, innermost first (`getScrollableAncestors` of core). */
  containers: readonly Element[];
};

/** Scrolls containers while a move is held near their edges: see `createAutoScroller`. */
export type AutoScroller = {
  /**
   * The move is at `state`. The first container, in `order`, that the activator is near the edge
   * of, toward a side the move has gone since it started, scrolls until the next call.
   */
  update: (state: AutoScrollState) => void;
  /** Stops scrolling and forgets the move: the next update starts a new one. */
  stop: () => void;
};

type Axis = "x" | "y";

const AXES: readonly Axis[] = ["x", "y"];

/** A container's rect; the document's is the viewport. It follows the scroll of the container's own ancestors. */
function measure(container: Element): ClientRect {
  if (container === container.ownerDocument.scrollingElement) {
    const view = getWindow(container);
    const width = view.innerWidth;
    const height = view.innerHeight;
    return { top: 0, left: 0, right: width, bottom: height, width, height };
  }
  return new Rect(getClientRect(container), container);
}

type Insets = Record<"top" | "right" | "bottom" | "left", number>;

/** A container's `scroll-padding`, in pixels: what its sticky header, say, covers of it. */
function scrollPaddingOf(container: Element): Insets {
  const style = getWindow(container).getComputedStyle(container);
  // `auto` and percentages count as none
  const pixels = (value: string) => (value.endsWith("px") ? parseFloat(value) : 0);
  return {
    top: pixels(style.scrollPaddingTop),
    right: pixels(style.scrollPaddingRight),
    bottom: pixels(style.scrollPaddingBottom),
    left: pixels(style.scrollPaddingLeft),
  };
}

/** The part of a container where its content is seen: where its edges are for a move. */
function inset(rect: ClientRect, padding: Insets): ClientRect {
  const top = rect.top + padding.top;
  const left = rect.left + padding.left;
  const right = rect.right - padding.right;
  const bottom = rect.bottom - padding.bottom;
  return { top, left, right, bottom, width: right - left, height: bottom - top };
}

const sameElements = (a: readonly Element[], b: readonly Element[]) =>
  a.length === b.length && a.every((element, index) => element === b[index]);

/**
 * Scrolls the containers of a moved element while the move is held near their edges, faster
 * closer to them, in the manner of dnd-kit. A container scrolls only toward a side the move has
 * gone since it started: a press that starts near an edge does not scroll away under it. The
 * containers are measured once and again when they resize. A container's edges are inside its
 * `scroll-padding`: under a sticky header, not above it.
 */
export function createAutoScroller(options: AutoScrollerOptions = {}): AutoScroller {
  const { acceleration, activator = "pointer", canScroll, interval = 5, order = "treeOrder", threshold } = options;

  // the sides the move has gone toward on each axis since it started: where it intends to scroll
  const intent: Record<Axis, Set<number>> = { x: new Set(), y: new Set() };
  let origin: Coordinates | null = null;
  let last: Coordinates | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  // the containers in `order`, and their rects
  let measured: {
    containers: readonly Element[];
    ordered: Element[];
    rects: ClientRect[];
    paddings: Insets[];
  } | null = null;
  let resizeObserver: ResizeObserver | null = null;

  const halt = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
  };

  const measureContainers = (containers: readonly Element[]) => {
    if (measured && sameElements(measured.containers, containers)) return measured;
    resizeObserver?.disconnect();
    const ordered = order === "treeOrder" ? [...containers].reverse() : [...containers];
    const next = { containers, ordered, rects: ordered.map(measure), paddings: ordered.map(scrollPaddingOf) };
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        next.rects = next.ordered.map(measure);
        next.paddings = next.ordered.map(scrollPaddingOf);
      });
      ordered.forEach((container) => resizeObserver?.observe(container));
    }
    measured = next;
    return next;
  };

  /** Adds the side moved toward since the last update; the move is its offset from where it started. */
  const track = (at: Coordinates) => {
    origin ??= at;
    const delta = { x: at.x - origin.x, y: at.y - origin.y };
    if (last) {
      for (const axis of AXES) {
        const side = Math.sign(delta[axis] - last[axis]);
        if (side !== 0) intent[axis].add(side);
      }
    }
    last = delta;
  };

  return {
    update({ pointer, activeRect = null, containers }) {
      halt();
      const rect =
        activator === "pointer"
          ? pointer && { top: pointer.y, bottom: pointer.y, left: pointer.x, right: pointer.x }
          : activeRect;
      const at = pointer ?? (activeRect && { x: activeRect.left, y: activeRect.top });
      if (!rect || !at || !containers.length) return;
      track(at);

      const { ordered, rects, paddings } = measureContainers(containers);
      for (const [index, container] of ordered.entries()) {
        const containerRect = rects[index];
        const padding = paddings[index];
        if (!containerRect || !padding || canScroll?.(container) === false) continue;

        const { direction, speed } = getScrollDirectionAndSpeed(
          container,
          inset(containerRect, padding),
          rect,
          acceleration,
          threshold
        );
        for (const axis of AXES) {
          if (!intent[axis].has(direction[axis])) {
            speed[axis] = 0;
            direction[axis] = 0;
          }
        }
        if (speed.x <= 0 && speed.y <= 0) continue;

        const step = { x: speed.x * direction.x, y: speed.y * direction.y };
        timer = setInterval(() => {
          const { scrollLeft, scrollTop } = container;
          container.scrollBy(step.x, step.y);
          if (container.scrollLeft !== scrollLeft || container.scrollTop !== scrollTop) options.onScroll?.();
        }, interval);
        return;
      }
    },
    stop() {
      halt();
      resizeObserver?.disconnect();
      resizeObserver = null;
      measured = null;
      origin = null;
      last = null;
      intent.x.clear();
      intent.y.clear();
    },
  };
}
