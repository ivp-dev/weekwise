import { DROP_OPERATION } from "./const";
import { DragAndDropContext } from "./context";
import { registerDropTarget } from "./dropTarget";
import type { DragInput } from "./input";
import { createNativeInput } from "./nativeInput";
import { createPointerInput } from "./pointerInput";
import { registerRootElement } from "./rootElement";
import { createStore } from "./store";
import type { DragAndDropApi, DragAndDropOptions, DragAndDropState, Transform } from "./types";

/**
 * Creates a drag and drop store. Register one root element with `registerRootElement`,
 * then the drag sources and drop targets inside it. See `DragAndDropOptions` for pointer drags.
 */
export const createDragAndDropApi = ({
  input = "native",
  pointerThreshold = 4,
  touchDelay = 0,
}: DragAndDropOptions = {}): DragAndDropApi =>
  createStore<DragAndDropState>((getState, setState) => {
    const context = new DragAndDropContext(getState, setState);
    const dragInput: DragInput =
      input === "pointer"
        ? createPointerInput(context, { threshold: pointerThreshold, touchDelay })
        : createNativeInput(context);

    return {
      registerRootElement: (element) => registerRootElement(context, dragInput, element),
      registerDropTarget: (element, options) => registerDropTarget(context, element, options),
      registerDragSource: (element, options) => dragInput.registerDragSource(element, options),
      canDrop: () => context.canDrop(),
      getTransform: () => getState().overlay.transform,
      isActive: (element) => context.isActive(element),
      isDragging: () => context.isDragging(),
      isOver: (element) => context.isOver(element),
      cancelDrag: () => context.abortPointerDrag?.(),
      setTransform(transform: Partial<Transform>) {
        setState(({ overlay }) => ({
          overlay: { ...overlay, transform: { ...overlay.transform, ...transform } },
        }));
      },
      droppable: {
        allowedOperations: DROP_OPERATION.none,
        dropOperation: "cancel",
        dropTargets: new Map(),
        x: 0,
        y: 0,
      },
      draggable: {
        attributes: { draggable: dragInput.draggable, "data-drag-source": "" },
        dragTargets: new Map(),
        isDragging: false,
        x: 0,
        y: 0,
      },
      overlay: {
        transform: { height: 0, width: 0, left: 0, top: 0, x: 0, y: 0 },
      },
    };
  });
