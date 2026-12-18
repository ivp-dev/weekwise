import { EnterLeaveCounter, type DragSourceWatcher } from "./classes";
import { DROP_OPERATION, DROP_OPERATION_TO_DROP_EFFECT } from "./const";
import type {
  Coordinates,
  DraggableState,
  DragItem,
  DroppableState,
  DropTargetData,
  GetDragAndDropState,
  RegisterDropTargetOptions,
  SetDragAndDropState,
} from "./types";

/**
 * Elements an event passes through, innermost first. Drag sources and drop targets add
 * themselves as the event bubbles to them; the root element then takes them all in one state
 * update, and clears what was left from the event before.
 */
export class Collector<K, V> {
  private _entries: [K, V][] = [];

  add(key: K, value: V) {
    this._entries.unshift([key, value]);
  }

  /** Empties the collected elements into a map. */
  take(): Map<K, V> {
    return new Map(this._entries.splice(0));
  }

  clear() {
    this._entries.length = 0;
  }
}

/**
 * What the parts of one store share during a drag: its state, the drop targets registered, the
 * root element's watcher, the drag in progress, and a drag from elsewhere that a target took.
 */
export class DragAndDropContext {
  readonly getState: GetDragAndDropState;
  readonly setState: SetDragAndDropState;

  /** Whether the drag is over any drop target. */
  readonly enterLeave = new EnterLeaveCounter();
  readonly sources = new Collector<HTMLElement, DragItem[]>();
  readonly entered = new Collector<HTMLElement, DropTargetData>();
  readonly over = new Collector<HTMLElement, DropTargetData>();
  /** The drop targets registered: pointer drags find them under the pointer. */
  readonly dropTargets = new Map<HTMLElement, RegisterDropTargetOptions>();

  /** The root element's watcher of native drags, while one is registered. */
  watcher: DragSourceWatcher | null = null;
  /** Ends the pointer drag in progress, as a cancellation: at most one at a time. */
  abortPointerDrag: (() => void) | null = null;

  // each drop target's enter/leave state, reset at the start and end of every drag
  private _targetResets = new Set<() => void>();
  // A native drag this store did not start (from another window, an app, or an element that is
  // no source of it) that a drop target took: over the targets until it leaves them all or drops.
  private _foreignDrag = false;
  private _foreignEndTimer: ReturnType<typeof setTimeout> | null = null;
  // a native drag whose source was removed gets no dragend: it ends on the frame after its drop
  private _dropFrameId: number | null = null;

  constructor(getState: GetDragAndDropState, setState: SetDragAndDropState) {
    this.getState = getState;
    this.setState = setState;
  }

  setDraggable(patch: Partial<DraggableState>) {
    this.setState(({ draggable }) => ({ draggable: { ...draggable, ...patch } }));
  }

  setDroppable(patch: Partial<DroppableState>) {
    this.setState(({ droppable }) => ({ droppable: { ...droppable, ...patch } }));
  }

  /** No drop targets and nothing to drop on, at `point` when given. */
  clearDroppable(point?: Coordinates) {
    this.setDroppable({
      allowedOperations: DROP_OPERATION.none,
      dropOperation: "cancel",
      dropTargets: new Map(),
      ...point,
    });
  }

  isDragging() {
    return this.getState().draggable.isDragging;
  }

  /** A drag of this store, or one from elsewhere a target took, would drop now. */
  canDrop() {
    return (this.isDragging() || this._foreignDrag) && this.getState().droppable.dropOperation !== "cancel";
  }

  isOver(element: HTMLElement | null) {
    return element !== null && this.getState().droppable.dropTargets.has(element);
  }

  isActive(element: HTMLElement | null) {
    return element !== null && this.getState().draggable.dragTargets.has(element);
  }

  /** Tells the browser the operation a drop would make now, or `"none"`. */
  setDropEffect(e: DragEvent) {
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = this.canDrop()
        ? DROP_OPERATION_TO_DROP_EFFECT[this.getState().droppable.dropOperation]
        : "none";
    }
  }

  /** Adds a drop target's reset of its enter/leave state; returns a function that removes it. */
  addTargetReset(reset: () => void): () => void {
    this._targetResets.add(reset);
    return () => this._targetResets.delete(reset);
  }

  resetEnterLeave() {
    this.enterLeave.reset();
    this._targetResets.forEach((reset) => reset());
  }

  // --- a drag from elsewhere

  get isForeignDrag() {
    return this._foreignDrag;
  }

  /** A target took a drag from elsewhere. */
  startForeignDrag() {
    this._foreignDrag = true;
  }

  /** The drag left every drop target. */
  leaveAllTargets(point: Coordinates) {
    this._foreignDrag = false;
    this.clearDroppable(point);
  }

  /**
   * Lets a drag from elsewhere drop on `target`, when it accepts it. With no root element to
   * collect the targets on the way, the target publishes itself.
   */
  acceptForeignDrag(e: DragEvent, target: HTMLElement, data: DropTargetData) {
    if (!this.watcher) {
      this.setDroppable({ dropTargets: new Map([[target, data]]) });
    }
    if (this.canDrop()) {
      e.preventDefault();
    }
    this.setDropEffect(e);
  }

  /** Ends a dropped drag from elsewhere once every target on the way has had the drop. */
  endForeignDragAfterDrop() {
    this._foreignEndTimer ??= setTimeout(() => this.endForeignDrag());
  }

  endForeignDrag() {
    if (this._foreignEndTimer !== null) {
      clearTimeout(this._foreignEndTimer);
      this._foreignEndTimer = null;
    }
    if (!this._foreignDrag) return;
    this._foreignDrag = false;
    this.resetEnterLeave();
    this.clearDroppable();
  }

  // --- the end of a native drag of the store

  scheduleDragEndAfterDrop() {
    this._dropFrameId ??= requestAnimationFrame(() => {
      this._dropFrameId = null;
      if (this.isDragging()) {
        this.setDraggable({ isDragging: false, dragTargets: new Map() });
      }
    });
  }

  cancelDragEndAfterDrop() {
    if (this._dropFrameId !== null) {
      cancelAnimationFrame(this._dropFrameId);
      this._dropFrameId = null;
    }
  }

  // --- drop targets under a point

  /**
   * The drop targets under the point, innermost first, as a native event path. The topmost element
   * in a drop target is taken: an element drawn over the targets but outside them (a button, a bar
   * spanning several targets) does not hide the target under it.
   */
  dropTargetsAt(doc: Document, point: Coordinates, fallback: EventTarget | null): HTMLElement[] {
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
        if (node instanceof HTMLElement && this.dropTargets.has(node)) {
          targets.push(node);
        }
      }
      if (targets.length) {
        return targets;
      }
    }

    return [];
  }
}
