import { EnterLeaveCounter } from "./classes";
import type { DragAndDropContext } from "./context";
import { listen } from "./dom";
import { resolveDropOperation } from "./dropOperation";
import type { RegisterDropTargetOptions } from "./types";
import { getAllowedOperations, pointOf, readFromDataTransfer } from "./utils";

/**
 * A drop target under native drag events: a drag of the store, or a drag from elsewhere that the
 * target takes by its `getDropOperation*`. Pointer drags reach it through `dropTargetsAt` instead.
 */
class DropTarget {
  private readonly _context: DragAndDropContext;
  private readonly _element: HTMLElement;
  private readonly _options: RegisterDropTargetOptions;
  // moving between descendants of the target is not a new enter
  private readonly _enterLeave = new EnterLeaveCounter();
  private _isEntered = false;
  // asked about the drag, and maybe showing it as refused: told when it leaves, entered or not
  private _isAsked = false;

  constructor(context: DragAndDropContext, element: HTMLElement, options: RegisterDropTargetOptions) {
    this._context = context;
    this._element = element;
    this._options = options;
  }

  reset = () => {
    this._enterLeave.reset();
    this._isEntered = false;
    this._isAsked = false;
  };

  /** A drag from elsewhere, which the store did not start. */
  private get _isForeign() {
    return !this._context.isDragging();
  }

  private _acceptForeign(e: DragEvent) {
    this._context.acceptForeignDrag(e, this._element, this._options.data);
  }

  dragenter = (e: DragEvent) => {
    const context = this._context;
    // collected for the root element to publish, when there is one
    if (context.watcher) context.entered.add(this._element, this._options.data);
    context.enterLeave.enter(e.target);

    if (!this._enterLeave.enter(e.target)) {
      return;
    }

    this._isAsked = true;
    const allowedOperations = getAllowedOperations(e);
    const dropOperation = resolveDropOperation(this._options, e, allowedOperations, null);
    const foreign = this._isForeign;
    // from elsewhere: only a drag this target takes
    if (foreign && (!e.dataTransfer || dropOperation === "cancel")) {
      return;
    }

    this._isEntered = true;
    if (foreign) context.startForeignDrag();
    context.setDroppable({ allowedOperations, dropOperation, ...pointOf(e) });
    if (foreign) this._acceptForeign(e);

    this._options.onDropEnter?.({ type: "dropenter", ...pointOf(e) });
  };

  dragleave = (e: DragEvent) => {
    e.preventDefault();

    if (this._enterLeave.leave(e.target) && this._isAsked) {
      this._isEntered = false;
      this._isAsked = false;
      this._options.onDropExit?.({ type: "dropexit", ...pointOf(e) });
    }

    if (this._context.enterLeave.leave(e.target)) {
      this._context.leaveAllTargets(pointOf(e));
    }
  };

  dragover = (e: DragEvent) => {
    const context = this._context;
    if (context.watcher) context.over.add(this._element, this._options.data);

    // a drag from elsewhere no target took
    if (this._isForeign && !context.isForeignDrag) {
      return;
    }

    const { droppable } = context.getState();
    const allowedOperations = getAllowedOperations(e);
    const isSameOperations = allowedOperations === droppable.allowedOperations;

    if (isSameOperations && e.clientX === droppable.x && e.clientY === droppable.y) {
      // nothing changed, but every dragover must accept a drag from elsewhere again
      if (this._isForeign) this._acceptForeign(e);
      return;
    }

    const dropOperation = resolveDropOperation(
      this._options,
      e,
      allowedOperations,
      isSameOperations ? droppable.dropOperation : null
    );
    context.setDroppable({ allowedOperations, dropOperation, ...pointOf(e) });

    if (this._isForeign) this._acceptForeign(e);
    else context.watcher?.dragOver(e);

    if (dropOperation !== "cancel") {
      this._options.onDropMove?.({ type: "dropmove", ...pointOf(e) });
    }
  };

  drop = (e: DragEvent) => {
    const context = this._context;

    if (this._isForeign) {
      // a drag from elsewhere drops only where it was taken: the page must not get it then
      if (!this._isEntered || !context.canDrop()) {
        this.reset();
        return;
      }
      e.preventDefault();
      context.endForeignDragAfterDrop();
    }

    if (this._options.onDrop && e.dataTransfer) {
      this._options.onDrop({
        type: "drop",
        ...pointOf(e),
        items: readFromDataTransfer(e.dataTransfer),
        dropOperation: context.getState().droppable.dropOperation,
      });
    }

    if (this._isEntered) {
      this._options.onDropExit?.({ type: "dropexit", ...pointOf(e) });
    }

    this.reset();
  };
}

/** Registers `element` as a drop target of the store; returns a function that unregisters it. */
export function registerDropTarget(
  context: DragAndDropContext,
  element: HTMLElement,
  options: RegisterDropTargetOptions
): () => void {
  const target = new DropTarget(context, element, options);
  const removeReset = context.addTargetReset(target.reset);
  context.dropTargets.set(element, options);

  const unlisten = listen(element, {
    dragenter: target.dragenter,
    dragleave: target.dragleave,
    dragover: target.dragover,
    drop: target.drop,
  });

  return () => {
    removeReset();
    if (context.dropTargets.get(element) === options) {
      context.dropTargets.delete(element);
    }
    unlisten();
  };
}
