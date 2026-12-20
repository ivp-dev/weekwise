import { ItemDragTypes } from "./classes";
import { DROP_OPERATION } from "./const";
import type { DragAndDropContext } from "./context";
import { listen, preventDefault, sourceOf } from "./dom";
import { resolveDropOperationForTypes } from "./dropOperation";
import type { DragInput } from "./input";
import { blockTouchScroll, trackPointer } from "./pointer";
import type {
  Coordinates,
  DragItem,
  DropOperation,
  DropTargetData,
  IDragTypes,
  RegisterDragSourceOptions,
} from "./types";
import { operationsToBits, pointOf, toTextDropItem } from "./utils";

type PointerSettings = { threshold: number; touchDelay: number };

/**
 * Pointer events: the page's cursors apply and every browser behaves the same, but the drag stays
 * in the page. A pointer source needs no root element: it finds its drop targets under the pointer.
 */
export function createPointerInput(context: DragAndDropContext, settings: PointerSettings): DragInput {
  return {
    draggable: false,
    prepareRoot: () => {},
    registerDragSource(element, options) {
      const unlisten = listen(element, {
        pointerdown(e) {
          if (e.button !== 0 || !e.isPrimary || context.abortPointerDrag) return;

          const source = sourceOf(element, options, e.target);
          if (source) new PointerDrag(context, source, options, e).track(settings);
        },
        // an image or a link in the source would start a native drag and cancel the pointer
        dragstart: preventDefault,
      });
      // A touch on the source scrolls the page until it has held for `touchDelay`. The listeners are
      // on the source before the touch starts, else iOS sends its moves as not cancelable.
      const unblock = blockTouchScroll(element);
      return () => {
        unlisten();
        unblock();
      };
    },
  };
}

/**
 * A press on a drag source, followed: the drag starts once the pointer has moved the threshold,
 * ends on release with a drop on the targets under the pointer, and is cancelled by Escape or a
 * cancelled pointer. A press another gesture took (its pointerdown default was prevented, e.g. a
 * resize handle inside the source) never starts a drag. With a touch delay, a touch starts the
 * drag only after it holds still that long: moving earlier scrolls the page.
 */
class PointerDrag {
  private readonly _context: DragAndDropContext;
  private readonly _source: HTMLElement;
  private readonly _options: RegisterDragSourceOptions;
  private readonly _down: PointerEvent;
  private readonly _doc: Document;

  private _point: Coordinates;
  private _pointerTarget: EventTarget | null;
  private _items: DragItem[] = [];
  private _types: IDragTypes = new ItemDragTypes([]);
  private _allowedBits: number = DROP_OPERATION.none;
  // the drop targets under the pointer, innermost first
  private _targets: HTMLElement[] = [];

  constructor(
    context: DragAndDropContext,
    source: HTMLElement,
    options: RegisterDragSourceOptions,
    down: PointerEvent
  ) {
    this._context = context;
    this._source = source;
    this._options = options;
    this._down = down;
    this._doc = source.ownerDocument;
    this._point = pointOf(down);
    this._pointerTarget = down.target;
  }

  /** Follows the pointer from the press; the store's drag in progress until it stops. */
  track(settings: PointerSettings) {
    const context = this._context;
    const { _down: down, _options: options, _source: source } = this;
    // the press may become a drag: it must not select text meanwhile (Safari ignores an
    // unprefixed user-select: none)
    this._doc.addEventListener("selectstart", preventDefault, true);
    const tracking = trackPointer(
      down,
      settings.threshold,
      {
        // a press another gesture took never starts a drag
        onStart: () => {
          if (down.defaultPrevented) return false;
          this._begin();
          return true;
        },
        onMove: (e) => {
          this._point = pointOf(e);
          this._pointerTarget = e.target;
          this._update();
          context.setDraggable(this._point);
          options.onDragMove?.({ type: "dragmove", ...this._point, source });
        },
        onEnd: (e) => {
          this._point = pointOf(e);
          this._finish(true);
        },
        onCancel: () => this._finish(false),
        onStop: () => {
          this._doc.removeEventListener("selectstart", preventDefault, true);
          this._doc.removeEventListener("scroll", this._update, true);
          if (context.abortPointerDrag === tracking.abort) context.abortPointerDrag = null;
        },
      },
      settings.touchDelay
    );
    context.abortPointerDrag = tracking.abort;
  }

  private _begin() {
    const context = this._context;
    const source = this._source;
    const start = pointOf(this._down);
    this._items = this._options.getItems(source, start);
    this._types = new ItemDragTypes(this._items);
    this._allowedBits = operationsToBits(this._options.getAllowedDropOperations?.(source));
    context.cancelDragEndAfterDrop();
    context.resetEnterLeave();
    this._doc.getSelection()?.removeAllRanges();

    context.setDroppable({ allowedOperations: this._allowedBits });
    context.setDraggable({ isDragging: true, dragTargets: new Map([[source, this._items]]), ...start });
    this._options.onDragStart?.({ type: "dragstart", ...start, source });

    // the content scrolls under a still pointer (e.g. auto-scroll): it may be over another target
    this._doc.addEventListener("scroll", this._update, true);
  }

  /** Finds the drop targets under the pointer and tells them it entered, moved or left. */
  private _update = () => {
    const context = this._context;
    const point = this._point;
    const next = context.dropTargetsAt(this._doc, point, this._pointerTarget);

    for (const target of this._targets) {
      if (!next.includes(target)) {
        context.dropTargets.get(target)?.onDropExit?.({ type: "dropexit", ...point });
      }
    }

    // as native events bubble, every target resolves the operation and the outermost has the last word
    let dropOperation: DropOperation = "cancel";
    const operations = new Map<HTMLElement, DropOperation>();
    for (const target of next) {
      const targetOptions = context.dropTargets.get(target);
      if (!targetOptions) continue;

      if (!this._targets.includes(target)) {
        targetOptions.onDropEnter?.({ type: "dropenter", ...point });
      }

      dropOperation = resolveDropOperationForTypes(targetOptions, this._types, this._allowedBits, null, point);
      operations.set(target, dropOperation);
    }

    this._targets = next;

    const dropTargets = new Map<HTMLElement, DropTargetData>();
    for (const target of [...next].reverse()) {
      const targetOptions = context.dropTargets.get(target);
      if (targetOptions) dropTargets.set(target, targetOptions.data);
    }

    context.setDroppable({
      allowedOperations: next.length ? this._allowedBits : DROP_OPERATION.none,
      dropOperation,
      dropTargets,
      ...point,
    });

    for (const [target, operation] of operations) {
      if (operation !== "cancel") {
        context.dropTargets.get(target)?.onDropMove?.({ type: "dropmove", ...point });
      }
    }
  };

  private _finish(drop: boolean) {
    const context = this._context;
    const point = this._point;
    const dropOperation = drop ? context.getState().droppable.dropOperation : "cancel";

    if (dropOperation !== "cancel") {
      const items = this._items.map(toTextDropItem);
      for (const target of this._targets) {
        context.dropTargets.get(target)?.onDrop?.({ type: "drop", ...point, items, dropOperation });
      }
    }

    for (const target of this._targets) {
      context.dropTargets.get(target)?.onDropExit?.({ type: "dropexit", ...point });
    }

    this._options.onDragEnd?.({ type: "dragend", ...point, source: this._source, dropOperation });

    context.clearDroppable(point);
    context.setDraggable({ isDragging: false, dragTargets: new Map() });
  }
}
