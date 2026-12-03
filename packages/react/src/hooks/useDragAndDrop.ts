import { useSyncExternalStoreWithSelector } from "use-sync-external-store/shim/with-selector";

import { useDragAndDropContext } from "../contexts/DragAndDropContext";
import { shallowEqual } from "@weekwise/core";

import { DragSourceWatcher, DragTypes, EnterLeaveCounter } from "./useDragAndDrop.classes";
import {
  DROP_OPERATION,
  DROP_OPERATION_TO_DROP_EFFECT,
  EFFECT_ALLOWED,
} from "./useDragAndDrop.const";
import type {
  DragAndDropApi,
  DragAndDropListener,
  DragAndDropSelector,
  DragAndDropState,
  DragItem,
  DropTargetData,
  GetDragAndDropState,
  RegisterDragSourceOptions,
  SetDragAndDropState,
  Transform,
} from "./useDragAndDrop.types";
import {
  allowedOperationsToArray,
  getAllowedOperations,
  getDropOperation,
  getFallbackImage,
  readFromDataTransfer,
  stopEvent,
  writeToDataTransfer,
} from "./useDragAndDrop.utils";

const createDragAndDropState = (
  getState: GetDragAndDropState,
  setState: SetDragAndDropState
): DragAndDropState => {
  // tracks whether the drag is over any drop target
  const enterLeaveCounter = new EnterLeaveCounter();
  // per drop target enter/leave state, reset at the start and end of every drag session
  const dropTargetResets = new Set<() => void>();

  function resetEnterLeave() {
    enterLeaveCounter.reset();
    dropTargetResets.forEach((reset) => reset());
  }

  const dragTargets: [HTMLElement, DragItem[]][] = [];
  const overTargets: [HTMLElement, DropTargetData][] = [];
  const inlyTargets: [HTMLElement, DropTargetData][] = [];

  let dropRefId: number | null = null;
  function scheduleDrop() {
    if (dropRefId === null) {
      dropRefId = requestAnimationFrame(() => {
        if (isDragging()) {
          setState(({ draggable }) => ({
            draggable: {
              ...draggable,
              isDragging: false,
              dragTargets: new Map(),
            },
          }));
        }

        dropRefId = null;
      });
    }
  }

  function cancelDrop() {
    if (dropRefId !== null) {
      cancelAnimationFrame(dropRefId);
      dropRefId = null;
    }
  }

  let dragSourceWatcher: DragSourceWatcher | null = null;

  function dragStart(e: DragEvent, options: RegisterDragSourceOptions) {
    if (!dragSourceWatcher) {
      throw new Error("dragSourceWatcher is null");
    }

    dragSourceWatcher.dragStart(e, options);
  }

  function dragOver(e: DragEvent) {
    if (dragSourceWatcher) {
      dragSourceWatcher.dragOver(e);
    }
  }

  function dragEnd(e: DragEvent) {
    if (dragSourceWatcher) {
      dragSourceWatcher.dragEnd(e);
    }
  }

  function isDragging() {
    return getState().draggable.isDragging;
  }

  function isOver(element: HTMLElement | null) {
    if (!element) {
      return false;
    }

    return getState().droppable.dropTargets.has(element);
  }

  function isActive(element: HTMLElement | null) {
    if (!element) {
      return false;
    }

    return getState().draggable.dragTargets.has(element);
  }

  function canDrop() {
    return getState().draggable.isDragging && getState().droppable.dropOperation !== "cancel";
  }

  function setDropEffect(e: DragEvent) {
    const dataTransfer = e.dataTransfer as DataTransfer;
    dataTransfer.dropEffect =
      DROP_OPERATION_TO_DROP_EFFECT[getState().droppable.dropOperation] || "none";
  }

  function getTransform() {
    return getState().overlay.transform;
  }

  function setTransform(transform: Partial<Transform>) {
    setState(({ overlay }) => ({
      overlay: {
        ...overlay,
        transform: {
          ...overlay.transform,
          ...transform,
        },
      },
    }));
  }

  return {
    registerRouteElement(element) {
      function onDragStartCapture() {
        dragTargets.length = 0;
      }

      function onDragStart(e: DragEvent) {
        if (e.defaultPrevented) {
          return;
        }

        const targets = dragTargets.slice();
        dragTargets.length = 0;

        resetEnterLeave();

        setState(({ draggable }) => ({
          draggable: {
            ...draggable,
            isDragging: true,
            dragTargets: new Map(targets),
          },
        }));

        const dataTransfer = e.dataTransfer as DataTransfer;
        dataTransfer.setDragImage(getFallbackImage(), -20, -20);

        // Enforce that drops are handled by useDrop.
        window.addEventListener("drop", stopEvent, { once: true });
      }

      // handled in the capture phase so the drag ends even if a descendant stops propagation
      function onDragEndCapture() {
        cancelDrop();
        resetEnterLeave();
        window.removeEventListener("drop", stopEvent);

        setState(({ draggable }) => ({
          draggable: {
            ...draggable,
            dragTargets: new Map(),
            isDragging: false,
          },
        }));
      }

      function onDragEnterCapture() {
        inlyTargets.length = 0;
      }

      function onDragEnter(e: DragEvent) {
        const targets = inlyTargets.slice();
        inlyTargets.length = 0;

        if (targets.length > 0) {
          setState(({ droppable }) => ({
            droppable: {
              ...droppable,
              dropTargets: new Map(targets),
            },
          }));
        }

        if (canDrop()) {
          setDropEffect(e);
          e.preventDefault();
        }
      }

      function onDragOverCapture(_: DragEvent) {
        overTargets.length = 0;
      }

      function onDragOver(e: DragEvent) {
        e.preventDefault();

        const targets = overTargets.slice();
        overTargets.length = 0;

        if (!isDragging()) {
          if (e.dataTransfer) {
            e.dataTransfer.dropEffect = "none";
          }

          return;
        }

        setState(({ droppable }) => ({
          droppable: {
            ...droppable,
            dropTargets: new Map(targets),
          },
        }));

        if (canDrop()) {
          setDropEffect(e);
        } else if (e.dataTransfer) {
          e.dataTransfer.dropEffect = "none";
        }
      }

      function onDropCapture(e: DragEvent) {
        e.preventDefault();

        enterLeaveCounter.reset();
      }

      function onDrop(e: DragEvent) {
        // dragend is not dispatched if the source node was moved or removed during the drag session
        // lets end drag when drop, otherwise it will be handled in DragSourceWatcher on mousemove
        // https://bugzilla.mozilla.org/show_bug.cgi?id=460801
        // must run before the drop operation is reset so onDragEnd receives the actual operation
        dragEnd(e);

        setState(({ droppable }) => ({
          droppable: {
            ...droppable,
            dropOperation: "cancel",
            dropTargets: new Map(),
          },
        }));

        scheduleDrop();
      }

      function onDragCapture() {
        dragTargets.length = 0;
      }

      function onDrag() {
        const targets = dragTargets.slice();
        dragTargets.length = 0;

        setState(({ draggable }) => ({
          draggable: {
            ...draggable,
            dragTargets: new Map(targets),
          },
        }));
      }

      dragSourceWatcher = new DragSourceWatcher(
        element,
        getState,
        setState,
        onDragEndCapture
      );

      element.addEventListener("dragstart", onDragStartCapture, true);
      element.addEventListener("dragstart", onDragStart);
      element.addEventListener("drag", onDragCapture, true);
      element.addEventListener("drag", onDrag);
      element.addEventListener("dragend", onDragEndCapture, true);
      element.addEventListener("dragenter", onDragEnterCapture, true);
      element.addEventListener("dragenter", onDragEnter);
      element.addEventListener("dragover", onDragOverCapture, true);
      element.addEventListener("dragover", onDragOver);
      element.addEventListener("drop", onDropCapture, true);
      element.addEventListener("drop", onDrop);

      return () => {
        if (dragSourceWatcher) {
          dragSourceWatcher.teardown();
          dragSourceWatcher = null;
        }

        dragTargets.length = 0;
        inlyTargets.length = 0;
        overTargets.length = 0;

        element.removeEventListener("dragstart", onDragStartCapture, true);
        element.removeEventListener("dragstart", onDragStart);
        element.removeEventListener("drag", onDragCapture, true);
        element.removeEventListener("drag", onDrag);
        element.removeEventListener("dragend", onDragEndCapture, true);
        element.removeEventListener("dragenter", onDragEnterCapture, true);
        element.removeEventListener("dragenter", onDragEnter);
        element.removeEventListener("dragover", onDragOverCapture, true);
        element.removeEventListener("dragover", onDragOver);
        element.removeEventListener("drop", onDropCapture, true);
        element.removeEventListener("drop", onDrop);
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

      function onDragEnter(e: DragEvent) {
        inlyTargets.unshift([element, options.data]);

        enterLeaveCounter.enter(e.target);

        // moving between descendants of this target is not a new enter
        if (!targetEnterLeaveCounter.enter(e.target) || !isDragging()) {
          return;
        }

        isEntered = true;

        const dataTransfer = e.dataTransfer as DataTransfer;

        const allowedOperationsBits = getAllowedOperations(e);
        const allowedOperations = allowedOperationsToArray(allowedOperationsBits);
        let dropOperation = allowedOperations[0];
        if (typeof options.getDropOperation === "function") {
          const types = new DragTypes(dataTransfer);
          dropOperation = getDropOperation(
            allowedOperationsBits,
            options.getDropOperation(types, allowedOperations)
          );
        }

        if (typeof options.getDropOperationForPoint === "function") {
          const types = new DragTypes(dataTransfer);
          dropOperation = getDropOperation(
            allowedOperationsBits,
            options.getDropOperationForPoint(types, allowedOperations, {
              x: e.clientX,
              y: e.clientY,
            })
          );
        }

        setState(({ droppable }) => ({
          droppable: {
            ...droppable,
            allowedOperations: allowedOperationsBits,
            dropOperation,
            x: e.clientX,
            y: e.clientY,
          },
        }));

        if (typeof options.onDropEnter === "function") {
          options.onDropEnter({
            type: "dropenter",
            x: e.clientX,
            y: e.clientY,
          });
        }
      }
      function onDragLeave(e: DragEvent) {
        e.preventDefault();

        if (targetEnterLeaveCounter.leave(e.target) && isEntered) {
          isEntered = false;

          if (typeof options.onDropExit === "function") {
            options.onDropExit({
              type: "dropexit",
              x: e.clientX,
              y: e.clientY,
            });
          }
        }

        // the drag left every drop target
        if (enterLeaveCounter.leave(e.target)) {
          setState(({ droppable }) => ({
            droppable: {
              ...droppable,
              allowedOperations: 0,
              dropTargets: new Map(),
              dropOperation: "cancel",
              x: e.clientX,
              y: e.clientY,
            },
          }));
        }
      }
      function onDragOver(e: DragEvent) {
        overTargets.unshift([element, options.data]);

        const { droppable } = getState();
        const allowedOperations = getAllowedOperations(e);
        if (
          e.clientX === droppable.x &&
          e.clientY === droppable.y &&
          allowedOperations === droppable.allowedOperations
        ) {
          return;
        }

        const dataTransfer = e.dataTransfer as DataTransfer;
        let dropOperation = droppable.dropOperation;
        if (allowedOperations !== droppable.allowedOperations) {
          const allowedOps = allowedOperationsToArray(allowedOperations);
          dropOperation = allowedOps[0];
          if (typeof options.getDropOperation === "function") {
            const types = new DragTypes(dataTransfer);
            dropOperation = getDropOperation(
              allowedOperations,
              options.getDropOperation(types, allowedOps)
            );
          }
        }

        if (typeof options.getDropOperationForPoint === "function") {
          const types = new DragTypes(dataTransfer);
          dropOperation = getDropOperation(
            allowedOperations,
            options.getDropOperationForPoint(types, allowedOperationsToArray(allowedOperations), {
              x: e.clientX,
              y: e.clientY,
            })
          );
        }

        setState({
          droppable: {
            ...droppable,
            allowedOperations,
            dropOperation,
            x: e.clientX,
            y: e.clientY,
          },
        });

        dragOver(e);

        if (typeof options.onDropMove === "function" && dropOperation !== "cancel") {
          options.onDropMove({ type: "dropmove", x: e.clientX, y: e.clientY });
        }
      }
      function onDrop(e: DragEvent) {
        const dataTransfer = e.dataTransfer as DataTransfer;

        if (typeof options.onDrop === "function") {
          const dropOperation = getState().droppable.dropOperation;
          const items = readFromDataTransfer(dataTransfer);

          options.onDrop({
            type: "drop",
            x: e.clientX,
            y: e.clientY,
            items,
            dropOperation,
          });
        }

        if (isEntered && typeof options.onDropExit === "function") {
          options.onDropExit({
            type: "dropexit",
            x: e.clientX,
            y: e.clientY,
          });
        }

        reset();
      }

      element.addEventListener("dragenter", onDragEnter);
      element.addEventListener("dragover", onDragOver);
      element.addEventListener("drop", onDrop);
      element.addEventListener("dragleave", onDragLeave);

      return () => {
        dropTargetResets.delete(reset);

        element.removeEventListener("dragenter", onDragEnter);
        element.removeEventListener("dragover", onDragOver);
        element.removeEventListener("drop", onDrop);
        element.removeEventListener("dragleave", onDragLeave);
      };
    },
    registerDragSource(element, options) {
      function onDragStart(e: DragEvent) {
        if (e.defaultPrevented) {
          return;
        }

        const items = options.getItems();
        dragTargets.unshift([element, items]);

        const dataTransfer = e.dataTransfer as DataTransfer;

        writeToDataTransfer(dataTransfer, items);

        let allowedOperations = DROP_OPERATION.all;
        if (typeof options.getAllowedDropOperations === "function") {
          allowedOperations = DROP_OPERATION.none;
          for (const operation of options.getAllowedDropOperations()) {
            allowedOperations |= DROP_OPERATION[operation] || DROP_OPERATION.none;
          }
        }

        dataTransfer.effectAllowed = EFFECT_ALLOWED[allowedOperations] || "none";

        dragStart(e, options);

        setState(({ draggable, droppable }) => ({
          droppable: {
            ...droppable,
            allowedOperations,
          },
          draggable: {
            ...draggable,
            x: e.clientX,
            y: e.clientY,
          },
        }));
      }
      function onDrag() {
        dragTargets.unshift([element, options.getItems()]);
      }
      function onDragEnd(e: DragEvent) {
        // options.onDragEnd is invoked by DragSourceWatcher
        dragEnd(e);
      }

      element.addEventListener("dragstart", onDragStart);
      element.addEventListener("drag", onDrag);
      element.addEventListener("dragend", onDragEnd);

      return () => {
        element.removeEventListener("dragstart", onDragStart);
        element.removeEventListener("drag", onDrag);
        element.removeEventListener("dragend", onDragEnd);
      };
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

  const initialState = (state = createDragAndDropState(getState, setState));

  const getInitialState = () => initialState;

  const subscribe = (listener: DragAndDropListener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const api: DragAndDropApi = { setState, getState, getInitialState, subscribe };

  return api;
};

export default function useDragAndDrop<DragAndDropSelection>(
  selector: DragAndDropSelector<DragAndDropSelection>,
  equalityFn = shallowEqual
) {
  const api = useDragAndDropContext();

  const slice = useSyncExternalStoreWithSelector<DragAndDropState, DragAndDropSelection>(
    api.subscribe,
    api.getState,
    api.getInitialState,
    selector,
    equalityFn
  );

  return slice;
}
