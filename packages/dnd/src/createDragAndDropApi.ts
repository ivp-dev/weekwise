import { DragSourceWatcher, DragTypes, EnterLeaveCounter } from "./classes";
import { BITS_TO_EFFECT_ALLOWED, DROP_OPERATION, DROP_OPERATION_TO_DROP_EFFECT } from "./const";
import type {
  DragAndDropApi,
  DragAndDropListener,
  DragAndDropState,
  DraggableState,
  DragItem,
  DroppableState,
  DropOperation,
  DropTargetData,
  GetDragAndDropState,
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
  const allowed = allowedOperationsToArray(allowedBits);
  let dropOperation = current ?? allowed[0] ?? "cancel";

  if (!e.dataTransfer) {
    return dropOperation;
  }

  const types = new DragTypes(e.dataTransfer);

  if (current === null && options.getDropOperation) {
    dropOperation = getDropOperation(allowedBits, options.getDropOperation(types, allowed));
  }

  if (options.getDropOperationForPoint) {
    dropOperation = getDropOperation(
      allowedBits,
      options.getDropOperationForPoint(types, allowed, pointOf(e))
    );
  }

  return dropOperation;
}

const createDragAndDropState = (
  getState: GetDragAndDropState,
  setState: SetDragAndDropState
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

  return {
    registerRootElement(element) {
      if (dragSourceWatcher) {
        throw new Error(
          "This drag and drop store already has a root element: unregister it first or create another store"
        );
      }

      const view = element.ownerDocument.defaultView;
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

            e.dataTransfer?.setDragImage(getFallbackImage(), -20, -20);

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
        unlisten();
      };
    },
    registerDragSource(element, options) {
      return listen(element, {
        dragstart(e) {
          if (e.defaultPrevented) {
            return;
          }

          if (!dragSourceWatcher) {
            throw new Error(
              "A drag source must be inside the element registered with registerRootElement"
            );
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
      attributes: { draggable: true },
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
 * then the drag sources and drop targets inside it.
 */
export const createDragAndDropApi = (): DragAndDropApi => {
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

  state = createDragAndDropState(getState, setState);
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
