import { DragSourceWatcher, DragTypes, EnterLeaveCounter, ItemDragTypes } from "./classes";
import { BITS_TO_EFFECT_ALLOWED, DROP_OPERATION, DROP_OPERATION_TO_DROP_EFFECT, TOUCH_HOLD_TOLERANCE } from "./const";
import type {
  Coordinates,
  DragAndDropApi,
  DragAndDropListener,
  DragAndDropOptions,
  DragAndDropState,
  DraggableState,
  DragItem,
  DroppableState,
  DropOperation,
  DropTargetData,
  GetDragAndDropState,
  IDragTypes,
  RegisterDragSourceOptions,
  RegisterDropTargetOptions,
  SetDragAndDropState,
  Transform,
} from "./types";
import {
  allowedOperationsToArray,
  getAllowedOperations,
  getDropOperation,
  getFallbackImage,
  operationsToBits,
  pointOf,
  readFromDataTransfer,
  stopEvent,
  toTextDropItem,
  writeToDataTransfer,
} from "./utils";

type Listeners = { [K in keyof HTMLElementEventMap]?: (e: HTMLElementEventMap[K]) => void };

/**
 * Adds the listeners to the element and returns a function that removes them all.
 * Listeners whose name ends with `Capture` are added in the capture phase.
 */
function listen(element: HTMLElement, bubble: Listeners, capture: Listeners = {}) {
  const controller = new AbortController();
  const { signal } = controller;

  for (const [listeners, useCapture] of [
    [capture, true],
    [bubble, false],
  ] as const) {
    for (const [type, listener] of Object.entries(listeners)) {
      element.addEventListener(type, listener as EventListener, { capture: useCapture, signal });
    }
  }

  return () => controller.abort();
}

/**
 * The drop operation a target accepts: `current` when the allowed operations did not change
 * (`null` to compute it again), then narrowed by the target's `getDropOperation*` callbacks.
 */
function resolveDropOperation(
  options: RegisterDropTargetOptions,
  e: DragEvent,
  allowedBits: number,
  current: DropOperation | null
): DropOperation {
  if (!e.dataTransfer) {
    return current ?? allowedOperationsToArray(allowedBits)[0] ?? "cancel";
  }

  return resolveDropOperationForTypes(options, new DragTypes(e.dataTransfer), allowedBits, current, pointOf(e));
}

function resolveDropOperationForTypes(
  options: RegisterDropTargetOptions,
  types: IDragTypes,
  allowedBits: number,
  current: DropOperation | null,
  point: Coordinates
): DropOperation {
  const allowed = allowedOperationsToArray(allowedBits);
  let dropOperation = current ?? allowed[0] ?? "cancel";

  if (current === null && options.getDropOperation) {
    dropOperation = getDropOperation(allowedBits, options.getDropOperation(types, allowed));
  }

  if (options.getDropOperationForPoint) {
    dropOperation = getDropOperation(allowedBits, options.getDropOperationForPoint(types, allowed, point));
  }

  return dropOperation;
}

const createDragAndDropState = (
  getState: GetDragAndDropState,
  setState: SetDragAndDropState,
  { input = "native", pointerThreshold = 4, touchDelay = 0 }: DragAndDropOptions
): DragAndDropState => {
  function setDraggable(patch: Partial<DraggableState>) {
    setState(({ draggable }) => ({ draggable: { ...draggable, ...patch } }));
  }

  function setDroppable(patch: Partial<DroppableState>) {
    setState(({ droppable }) => ({ droppable: { ...droppable, ...patch } }));
  }

  // tracks whether the drag is over any drop target
  const enterLeaveCounter = new EnterLeaveCounter();
  // per drop target enter/leave state, reset at the start and end of every drag session
  const dropTargetResets = new Set<() => void>();

  function resetEnterLeave() {
    enterLeaveCounter.reset();
    dropTargetResets.forEach((reset) => reset());
  }

  // Each event is first seen by the drag sources and drop targets it passes through (bubble
  // listeners on them), which collect themselves here, innermost first. The root element then
  // publishes the collected elements in one state update. Capture listeners on the root clear
  // what was left over from the previous event.
  const dragTargets: [HTMLElement, DragItem[]][] = [];
  const overTargets: [HTMLElement, DropTargetData][] = [];
  const enteredTargets: [HTMLElement, DropTargetData][] = [];

  /** Empties the collected elements into a map. */
  function take<K, V>(collected: [K, V][]): Map<K, V> {
    return new Map(collected.splice(0));
  }

  // dragend is not dispatched if the source node was moved or removed during the drag session,
  // so after a drop the drag is ended on the next frame unless dragend comes first
  let dropFrameId: number | null = null;
  function scheduleDragEndAfterDrop() {
    if (dropFrameId === null) {
      dropFrameId = requestAnimationFrame(() => {
        dropFrameId = null;

        if (isDragging()) {
          setDraggable({ isDragging: false, dragTargets: new Map() });
        }
      });
    }
  }

  function cancelDragEndAfterDrop() {
    if (dropFrameId !== null) {
      cancelAnimationFrame(dropFrameId);
      dropFrameId = null;
    }
  }

  let dragSourceWatcher: DragSourceWatcher | null = null;

  function isDragging() {
    return getState().draggable.isDragging;
  }

  function isOver(element: HTMLElement | null) {
    return element !== null && getState().droppable.dropTargets.has(element);
  }

  function isActive(element: HTMLElement | null) {
    return element !== null && getState().draggable.dragTargets.has(element);
  }

  function canDrop() {
    return isDragging() && getState().droppable.dropOperation !== "cancel";
  }

  function setDropEffect(e: DragEvent) {
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = canDrop()
        ? DROP_OPERATION_TO_DROP_EFFECT[getState().droppable.dropOperation]
        : "none";
    }
  }

  function getTransform() {
    return getState().overlay.transform;
  }

  function setTransform(transform: Partial<Transform>) {
    setState(({ overlay }) => ({
      overlay: { ...overlay, transform: { ...overlay.transform, ...transform } },
    }));
  }

  // Pointer drags find drop targets by the element under the pointer, not by native events.
  const dropTargetOptions = new Map<HTMLElement, RegisterDropTargetOptions>();
  // Ends the pointer drag in progress, as a cancellation: at most one at a time.
  let abortPointerDrag: (() => void) | null = null;
  // a touch has held and drags: the page must not scroll or open a menu
  let touchHeld = false;

  /**
   * The drop targets under the point, innermost first, as a native event path. The topmost element
   * in a drop target is taken: an element drawn over the targets but outside them (a button, a bar
   * spanning several targets) does not hide the target under it.
   */
  function dropTargetsAt(doc: Document, point: Coordinates, fallback: EventTarget | null) {
    // from the point, as a touch pointer stays captured by the element it pressed
    const hits =
      typeof doc.elementsFromPoint === "function"
        ? doc.elementsFromPoint(point.x, point.y)
        : fallback instanceof Element
          ? [fallback]
          : [];

    for (const hit of hits) {
      const targets: HTMLElement[] = [];

      for (let node: Element | null = hit; node; node = node.parentElement) {
        if (node instanceof HTMLElement && dropTargetOptions.has(node)) {
          targets.push(node);
        }
      }

      if (targets.length) {
        return targets;
      }
    }

    return [];
  }

  /**
   * Follows a press on a drag source: the drag starts once the pointer has moved `pointerThreshold`
   * pixels, ends on release with a drop on the targets under the pointer, and is cancelled by
   * Escape or a cancelled pointer. A press another gesture took (its pointerdown default was
   * prevented, e.g. a resize handle inside the source) never starts a drag. With `touchDelay`, a
   * touch starts the drag only after it holds still that long: moving earlier scrolls the page.
   */
  function trackPointerDrag(element: HTMLElement, options: RegisterDragSourceOptions, down: PointerEvent) {
    const doc = element.ownerDocument;
    let started = false;
    let point = pointOf(down);
    let pointerTarget: EventTarget | null = down.target;
    let items: DragItem[] = [];
    let types: IDragTypes = new ItemDragTypes([]);
    let allowedBits: number = DROP_OPERATION.none;
    // the drop targets under the pointer, innermost first
    let targets: HTMLElement[] = [];
    let holdTimer = down.pointerType === "touch" && touchDelay > 0 ? setTimeout(handleHold, touchDelay) : null;

    function update() {
      const next = dropTargetsAt(doc, point, pointerTarget);

      for (const target of targets) {
        if (!next.includes(target)) {
          dropTargetOptions.get(target)?.onDropExit?.({ type: "dropexit", ...point });
        }
      }

      // as native events bubble, every target resolves the operation and the outermost has the last word
      let dropOperation: DropOperation = "cancel";
      const operations = new Map<HTMLElement, DropOperation>();
      for (const target of next) {
        const targetOptions = dropTargetOptions.get(target);
        if (!targetOptions) continue;

        if (!targets.includes(target)) {
          targetOptions.onDropEnter?.({ type: "dropenter", ...point });
        }

        dropOperation = resolveDropOperationForTypes(targetOptions, types, allowedBits, null, point);
        operations.set(target, dropOperation);
      }

      targets = next;

      const dropTargets = new Map<HTMLElement, DropTargetData>();
      for (const target of [...next].reverse()) {
        const targetOptions = dropTargetOptions.get(target);
        if (targetOptions) dropTargets.set(target, targetOptions.data);
      }

      setDroppable({
        allowedOperations: next.length ? allowedBits : DROP_OPERATION.none,
        dropOperation,
        dropTargets,
        ...point,
      });

      for (const [target, operation] of operations) {
        if (operation !== "cancel") {
          dropTargetOptions.get(target)?.onDropMove?.({ type: "dropmove", ...point });
        }
      }
    }

    function begin() {
      items = options.getItems();
      types = new ItemDragTypes(items);
      allowedBits = operationsToBits(options.getAllowedDropOperations?.());
      cancelDragEndAfterDrop();
      resetEnterLeave();
      doc.getSelection()?.removeAllRanges();

      const start = pointOf(down);
      setDroppable({ allowedOperations: allowedBits });
      setDraggable({ isDragging: true, dragTargets: new Map([[element, items]]), ...start });
      options.onDragStart?.({ type: "dragstart", ...start });

      // the content scrolls under a still pointer (e.g. auto-scroll): it may be over another target
      doc.addEventListener("scroll", update, true);
    }

    function finish(drop: boolean) {
      const dropOperation = drop ? getState().droppable.dropOperation : "cancel";

      if (dropOperation !== "cancel") {
        const dropItems = items.map(toTextDropItem);
        for (const target of targets) {
          dropTargetOptions.get(target)?.onDrop?.({ type: "drop", ...point, items: dropItems, dropOperation });
        }
      }

      for (const target of targets) {
        dropTargetOptions.get(target)?.onDropExit?.({ type: "dropexit", ...point });
      }

      options.onDragEnd?.({ type: "dragend", ...point, dropOperation });

      setDroppable({
        allowedOperations: DROP_OPERATION.none,
        dropOperation: "cancel",
        dropTargets: new Map(),
        ...point,
      });
      setDraggable({ isDragging: false, dragTargets: new Map() });
    }

    function stop() {
      if (holdTimer !== null) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      touchHeld = false;
      doc.removeEventListener("selectstart", preventSelection, true);
      doc.removeEventListener("pointermove", handleMove);
      doc.removeEventListener("pointerup", handleUp);
      doc.removeEventListener("pointercancel", handleCancel);
      doc.removeEventListener("keydown", handleKey, true);
      doc.removeEventListener("scroll", update, true);

      if (abortPointerDrag === handleCancel) {
        abortPointerDrag = null;
      }
    }

    function handleMove(e: PointerEvent) {
      if (e.pointerId !== down.pointerId) return;

      point = pointOf(e);
      pointerTarget = e.target;

      if (holdTimer !== null) {
        // moved before the hold: a scroll, not a drag
        if (Math.hypot(point.x - down.clientX, point.y - down.clientY) > TOUCH_HOLD_TOLERANCE) stop();
        return;
      }

      if (!started) {
        if (Math.hypot(point.x - down.clientX, point.y - down.clientY) < pointerThreshold) return;
        if (!start()) return;
      }

      // no text selection while dragging (touch scrolling is stopped by the source's touchmove)
      e.preventDefault();
      follow();
    }

    function start() {
      if (down.defaultPrevented) {
        stop();
        return false;
      }

      started = true;
      begin();
      return true;
    }

    function follow() {
      update();
      setDraggable(point);
      options.onDragMove?.({ type: "dragmove", ...point });
    }

    // the touch held still: the drag starts under the finger, before it moves
    function handleHold() {
      holdTimer = null;
      if (!start()) return;

      touchHeld = true;
      follow();
    }

    function handleUp(e: PointerEvent) {
      if (e.pointerId !== down.pointerId) return;

      stop();
      if (started) {
        point = pointOf(e);
        finish(true);
      }
    }

    function handleCancel() {
      stop();
      if (started) finish(false);
    }

    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape" && started) {
        e.stopPropagation();
        handleCancel();
      }
    }

    abortPointerDrag = handleCancel;
    // the press may become a drag: it must not select text meanwhile (Safari ignores
    // an unprefixed user-select: none)
    doc.addEventListener("selectstart", preventSelection, true);
    doc.addEventListener("pointermove", handleMove);
    doc.addEventListener("pointerup", handleUp);
    doc.addEventListener("pointercancel", handleCancel);
    doc.addEventListener("keydown", handleKey, true);
  }

  function preventSelection(e: Event) {
    e.preventDefault();
  }

  function registerPointerDragSource(element: HTMLElement, options: RegisterDragSourceOptions) {
    return listen(element, {
      pointerdown(e) {
        if (e.button !== 0 || !e.isPrimary || abortPointerDrag) return;

        if (!dragSourceWatcher) {
          throw new Error("A drag source must be inside the element registered with registerRootElement");
        }

        trackPointerDrag(element, options, e);
      },
      // an image or a link in the source would start a native drag and cancel the pointer
      dragstart(e) {
        e.preventDefault();
      },
      // A touch on the source scrolls the page until it has held for `touchDelay`. The listener is
      // on the source before the touch starts, else iOS sends its moves as not cancelable.
      touchmove(e) {
        if (touchHeld && e.cancelable) e.preventDefault();
      },
      // a long press opens the context menu on Android
      contextmenu(e) {
        if (touchHeld) e.preventDefault();
      },
    });
  }

  return {
    registerRootElement(element) {
      if (dragSourceWatcher) {
        throw new Error(
          "This drag and drop store already has a root element: unregister it first or create another store"
        );
      }

      const view = element.ownerDocument.defaultView;
      // load the drag image before the first drag: Safari cancels a drag whose image is not loaded yet
      if (input === "native") {
        getFallbackImage();
      }
      const watcher = new DragSourceWatcher(element, getState, setState, endDrag);
      dragSourceWatcher = watcher;

      // handled in the capture phase so the drag ends even if a descendant stops propagation
      function endDrag() {
        cancelDragEndAfterDrop();
        resetEnterLeave();
        view?.removeEventListener("drop", stopEvent);

        setDraggable({ dragTargets: new Map(), isDragging: false });
      }

      const unlisten = listen(
        element,
        {
          dragstart(e) {
            if (e.defaultPrevented) {
              return;
            }

            resetEnterLeave();
            setDraggable({ isDragging: true, dragTargets: take(dragTargets) });

            const image = getFallbackImage();
            if (image.complete) {
              e.dataTransfer?.setDragImage(image, -20, -20);
            }

            // a drop outside every drop target must not reach the page (e.g. open a dropped link)
            view?.addEventListener("drop", stopEvent, { once: true });
          },
          drag() {
            setDraggable({ dragTargets: take(dragTargets) });
          },
          dragenter(e) {
            const targets = take(enteredTargets);

            if (targets.size > 0) {
              setDroppable({ dropTargets: targets });
            }

            if (canDrop()) {
              setDropEffect(e);
              e.preventDefault();
            }
          },
          dragover(e) {
            e.preventDefault();

            const targets = take(overTargets);

            if (isDragging()) {
              setDroppable({ dropTargets: targets });
            }

            setDropEffect(e);
          },
          drop(e) {
            // dragend is not dispatched if the source node was moved or removed during the drag
            // session: end the drag on drop, otherwise DragSourceWatcher ends it on mousemove
            // https://bugzilla.mozilla.org/show_bug.cgi?id=460801
            // must run before the drop operation is reset so onDragEnd receives the actual operation
            watcher.dragEnd(e);

            setDroppable({ dropOperation: "cancel", dropTargets: new Map() });

            scheduleDragEndAfterDrop();
          },
        },
        {
          dragstart: () => void (dragTargets.length = 0),
          drag: () => void (dragTargets.length = 0),
          dragend: endDrag,
          dragenter: () => void (enteredTargets.length = 0),
          dragover: () => void (overTargets.length = 0),
          drop(e) {
            e.preventDefault();
            enterLeaveCounter.reset();
          },
        }
      );

      return () => {
        abortPointerDrag?.();
        unlisten();
        watcher.teardown();
        cancelDragEndAfterDrop();

        if (dragSourceWatcher === watcher) {
          dragSourceWatcher = null;
        }

        dragTargets.length = 0;
        enteredTargets.length = 0;
        overTargets.length = 0;
      };
    },
    registerDropTarget(element, options) {
      const targetEnterLeaveCounter = new EnterLeaveCounter();
      let isEntered = false;

      function reset() {
        targetEnterLeaveCounter.reset();
        isEntered = false;
      }

      dropTargetResets.add(reset);
      dropTargetOptions.set(element, options);

      const unlisten = listen(element, {
        dragenter(e) {
          enteredTargets.unshift([element, options.data]);

          enterLeaveCounter.enter(e.target);

          // moving between descendants of this target is not a new enter
          if (!targetEnterLeaveCounter.enter(e.target) || !isDragging()) {
            return;
          }

          isEntered = true;

          const allowedOperations = getAllowedOperations(e);

          setDroppable({
            allowedOperations,
            dropOperation: resolveDropOperation(options, e, allowedOperations, null),
            ...pointOf(e),
          });

          options.onDropEnter?.({ type: "dropenter", ...pointOf(e) });
        },
        dragleave(e) {
          e.preventDefault();

          if (targetEnterLeaveCounter.leave(e.target) && isEntered) {
            isEntered = false;
            options.onDropExit?.({ type: "dropexit", ...pointOf(e) });
          }

          // the drag left every drop target
          if (enterLeaveCounter.leave(e.target)) {
            setDroppable({
              allowedOperations: DROP_OPERATION.none,
              dropTargets: new Map(),
              dropOperation: "cancel",
              ...pointOf(e),
            });
          }
        },
        dragover(e) {
          overTargets.unshift([element, options.data]);

          const { droppable } = getState();
          const allowedOperations = getAllowedOperations(e);
          const isSameOperations = allowedOperations === droppable.allowedOperations;

          if (isSameOperations && e.clientX === droppable.x && e.clientY === droppable.y) {
            return;
          }

          const dropOperation = resolveDropOperation(
            options,
            e,
            allowedOperations,
            isSameOperations ? droppable.dropOperation : null
          );

          setDroppable({ allowedOperations, dropOperation, ...pointOf(e) });

          dragSourceWatcher?.dragOver(e);

          if (dropOperation !== "cancel") {
            options.onDropMove?.({ type: "dropmove", ...pointOf(e) });
          }
        },
        drop(e) {
          if (options.onDrop && e.dataTransfer) {
            options.onDrop({
              type: "drop",
              ...pointOf(e),
              items: readFromDataTransfer(e.dataTransfer),
              dropOperation: getState().droppable.dropOperation,
            });
          }

          if (isEntered) {
            options.onDropExit?.({ type: "dropexit", ...pointOf(e) });
          }

          reset();
        },
      });

      return () => {
        dropTargetResets.delete(reset);
        if (dropTargetOptions.get(element) === options) {
          dropTargetOptions.delete(element);
        }
        unlisten();
      };
    },
    registerDragSource(element, options) {
      if (input === "pointer") {
        return registerPointerDragSource(element, options);
      }

      return listen(element, {
        dragstart(e) {
          if (e.defaultPrevented) {
            return;
          }

          if (!dragSourceWatcher) {
            throw new Error("A drag source must be inside the element registered with registerRootElement");
          }

          const items = options.getItems();
          dragTargets.unshift([element, items]);

          const allowedOperations = operationsToBits(options.getAllowedDropOperations?.());

          if (e.dataTransfer) {
            writeToDataTransfer(e.dataTransfer, items);
            e.dataTransfer.effectAllowed = BITS_TO_EFFECT_ALLOWED[allowedOperations] ?? "none";
          }

          dragSourceWatcher.dragStart(e, options);

          setDroppable({ allowedOperations });
          setDraggable(pointOf(e));
        },
        drag() {
          dragTargets.unshift([element, options.getItems()]);
        },
        dragend(e) {
          // options.onDragEnd is invoked by DragSourceWatcher
          dragSourceWatcher?.dragEnd(e);
        },
      });
    },
    canDrop,
    getTransform,
    isActive,
    isDragging,
    isOver,
    setTransform,
    droppable: {
      allowedOperations: DROP_OPERATION.none,
      dropOperation: "cancel",
      dropTargets: new Map(),
      x: 0,
      y: 0,
    },
    draggable: {
      // a pointer drag source must not start a native drag too
      attributes: { draggable: input === "native", "data-drag-source": "" },
      dragTargets: new Map(),
      isDragging: false,
      x: 0,
      y: 0,
    },
    overlay: {
      transform: { height: 0, width: 0, left: 0, top: 0, x: 0, y: 0 },
    },
  };
};

/**
 * Creates a drag and drop store. Register one root element with `registerRootElement`,
 * then the drag sources and drop targets inside it. See `DragAndDropOptions` for pointer drags.
 */
export const createDragAndDropApi = (options: DragAndDropOptions = {}): DragAndDropApi => {
  let state: DragAndDropState;
  const listeners = new Set<DragAndDropListener>();

  const getState = () => state;

  const setState: SetDragAndDropState = (newState) => {
    const nextState = typeof newState === "function" ? newState(state) : newState;

    if (!Object.is(nextState, state)) {
      const prevState = state;
      state = Object.assign({}, state, nextState);
      listeners.forEach((listener) => listener(state, prevState));
    }
  };

  state = createDragAndDropState(getState, setState, options);
  const initialState = state;

  return {
    setState,
    getState,
    getInitialState: () => initialState,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};
