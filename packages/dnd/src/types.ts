import type { Coordinates, Position, Size } from "@weekwise/core";

export type { Coordinates, Position, Size };

export type DropOperation = "copy" | "link" | "move" | "cancel";

export interface DropEnterEvent extends DragDropEvent {
  /** The event type. */
  type: "dropenter";
}

export interface DropMoveEvent extends DragDropEvent {
  /** The event type. */
  type: "dropmove";
}

export interface DropExitEvent extends DragDropEvent {
  /** The event type. */
  type: "dropexit";
}

export interface TextDropItem {
  /** The item kind. */
  kind: "text";
  /**
   * The drag types available for this item.
   * These are often mime types, but may be custom app-specific types.
   */
  types: Set<string>;
  /** Returns the data for the given type as a string. */
  getText(type: string): Promise<string>;
}

export interface FileDropItem {
  /** The item kind. */
  kind: "file";
  /** The file type (usually a mime type). */
  type: string;
  /** The file name. */
  name: string;
  /** Returns the contents of the file as a blob. */
  getFile(): Promise<File>;
  /** Returns the contents of the file as a string. */
  getText(): Promise<string>;
}

export interface DirectoryDropItem {
  /** The item kind. */
  kind: "directory";
  /** The directory name. */
  name: string;
  /** Returns the entries contained within the directory. */
  getEntries(): AsyncIterable<FileDropItem | DirectoryDropItem>;
}

export type DropItem = TextDropItem | FileDropItem | DirectoryDropItem;

export interface DropEvent extends DragDropEvent {
  /** The event type. */
  type: "drop";
  /** The drop operation that should occur. */
  dropOperation: DropOperation;
  /** The dropped items. */
  items: DropItem[];
}

export interface IDragTypes {
  /** Returns whether the drag contains data of the given type. */
  has(type: string | symbol): boolean;
}

export interface DragDropEvent {
  /** The x coordinate of the pointer, in viewport pixels (`clientX`). */
  x: number;
  /** The y coordinate of the pointer, in viewport pixels (`clientY`). */
  y: number;
}

export type DragItem = Record<string, string>;

/** An event of a drag source: the element dragged. */
export interface DragSourceEvent extends DragDropEvent {
  /**
   * The element being dragged: the registered element, or with `selector` the element in it that
   * matched.
   */
  source: HTMLElement;
}

export interface DragStartEvent extends DragSourceEvent {
  /** The event type. */
  type: "dragstart";
}

export interface DragMoveEvent extends DragSourceEvent {
  /** The event type. */
  type: "dragmove";
}

export interface DragEndEvent extends DragSourceEvent {
  /** The event type. */
  type: "dragend";
  /** The drop operation that occurred. */
  dropOperation: DropOperation;
}

export type RegisterDragSourceOptions = {
  /**
   * Makes the registered element a container of sources: a drag starts from the element in it that
   * matches the selector (its closest ancestor that does, inside the container), and a press
   * elsewhere in the container starts nothing. One registration then serves any number of
   * elements, added or removed later. With native input the elements need `draggable` themselves.
   */
  selector?: string;
  /** Handler that is called when a drag operation is started. */
  onDragStart?: (e: DragStartEvent) => void;
  /** Handler that is called when the drag is moved. */
  onDragMove?: (e: DragMoveEvent) => void;
  /** Handler that is called when the drag operation is ended, either as a result of a drop or a cancellation. */
  onDragEnd?: (e: DragEndEvent) => void;
  /**
   * A function that returns the items being dragged from `source`, the element dragged, grabbed at
   * `point` (where the drag started, in client coordinates).
   */
  getItems: (source: HTMLElement, point: Coordinates) => DragItem[];
  /** Function that returns the drop operations that are allowed for the dragged items. If not provided, all drop operations are allowed. */
  getAllowedDropOperations?: (source: HTMLElement) => DropOperation[];
};

export type Transform = Position & Size & Coordinates;

export type DropListenersOptions = {
  /**
   * A function returning the drop operation to be performed when items matching the given types are dropped
   * on the drop target.
   */
  getDropOperation?: (types: IDragTypes, allowedOperations: DropOperation[]) => DropOperation;
  /** A function that returns the drop operation for a specific point within the target. */
  getDropOperationForPoint?: (
    types: IDragTypes,
    allowedOperations: DropOperation[],
    coordinates: {
      x: number;
      y: number;
    }
  ) => DropOperation;
  /** Handler that is called when a valid drag enters the drop target. */
  onDropEnter?: (e: DropEnterEvent) => void;
  /** Handler that is called when a valid drag is moved within the drop target. */
  onDropMove?: (e: DropMoveEvent) => void;
  /** Handler that is called when a valid drag exits the drop target. */
  onDropExit?: (e: DropExitEvent) => void;
  /** Handler that is called when a valid drag is dropped on the drop target. */
  onDrop?: (e: DropEvent) => void;
};

export type RegisterDropTargetOptions = DropListenersOptions & {
  data: DropTargetData;
};

export type DroppableState = {
  /** Bit set of the allowed operations, see `DROP_OPERATION`. */
  allowedOperations: number;
  dropOperation: DropOperation;
  dropTargets: Map<HTMLElement, DropTargetData>;
  x: number;
  y: number;
};

export type DraggableState = {
  dragTargets: Map<HTMLElement, DragItem[]>;
  /** Attributes for every drag source element: `draggable` as the input needs it, and a marker. */
  attributes: { draggable: boolean; "data-drag-source": "" };
  isDragging: boolean;
  x: number;
  y: number;
};

export type OverlayState = {
  transform: Transform;
};

export type DragAndDropState = {
  /**
   * Registers the element that contains every drag source and drop target of this store.
   * A store has one root element at a time.
   */
  registerRootElement: (element: HTMLElement) => () => void;
  registerDropTarget: (element: HTMLElement, options: RegisterDropTargetOptions) => () => void;
  registerDragSource: (element: HTMLElement, options: RegisterDragSourceOptions) => () => void;
  getTransform(): Transform;
  setTransform(transform: Partial<Transform>): void;
  canDrop(): boolean;
  isDragging(): boolean;
  isOver(element: HTMLElement | null): boolean;
  isActive(element: HTMLElement | null): boolean;
  /**
   * Cancels the pointer drag in progress, as Escape does: its targets exit and its source ends
   * with `"cancel"`. A native drag is the browser's and goes on.
   */
  cancelDrag(): void;
  droppable: DroppableState;
  draggable: DraggableState;
  overlay: OverlayState;
};

// any, not unknown: an app reads the data of its own targets, e.g. `dropTargets.get(el).date`
// oxlint-disable-next-line typescript/no-explicit-any
type AnyData = Record<string, any>;

export type DropTargetData<T = AnyData> = T & AnyData;

export type DragAndDropSelector<DragAndDropSelection> = (snapshot: DragAndDropState) => DragAndDropSelection;

export type DragAndDropListener = (state: DragAndDropState, prevState: DragAndDropState) => void;

export type GetDragAndDropState = () => DragAndDropState;

export type SetDragAndDropState = {
  _(
    state:
      | DragAndDropState
      | Partial<DragAndDropState>
      | {
          _(newState: DragAndDropState): DragAndDropState | Partial<DragAndDropState>;
        }["_"]
  ): void;
}["_"];

export type DragAndDropOptions = {
  /**
   * What moves a drag source. `"native"` (the default) is the browser's drag and drop: it can
   * leave the page, but the browser draws its cursor and drag image, and each browser in its own
   * way (Safari does not auto-scroll an element while dragging). `"pointer"` follows pointer
   * events: the page's CSS cursors apply and every browser behaves the same, but the drag stays
   * in the page. Drop targets get the same events and items in both.
   */
  input?: "native" | "pointer";
  /** Pixels the pointer moves before a pointer drag starts, so a click stays a click. Default 4. */
  pointerThreshold?: number;
  /**
   * Milliseconds a touch holds still on a drag source before a pointer drag starts, as a long
   * press in mobile apps; moving earlier scrolls the page. Default `0`: a touch drags at once, so
   * give such sources `touch-action: none`.
   */
  touchDelay?: number;
};

export type DragAndDropApi = {
  setState: SetDragAndDropState;
  getState: GetDragAndDropState;
  getInitialState: GetDragAndDropState;
  subscribe: (listener: DragAndDropListener) => () => void;
};
