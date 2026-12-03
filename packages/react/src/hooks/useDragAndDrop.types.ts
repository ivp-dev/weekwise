import type { HTMLAttributes } from "react";

import type { Coordinates, Position, Size } from "@weekwise/core";

import type { DROP_OPERATION } from "./useDragAndDrop.const";

export type DropOperation = "copy" | "link" | "move" | "cancel";

interface DropEnterEvent extends DragDropEvent {
  /** The event type. */
  type: "dropenter";
}

interface DropMoveEvent extends DragDropEvent {
  /** The event type. */
  type: "dropmove";
}

interface DropActivateEvent extends DragDropEvent {
  /** The event type. */
  type: "dropactivate";
}

interface DropExitEvent extends DragDropEvent {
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

interface DropEvent extends DragDropEvent {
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

interface DragDropEvent {
  /** The x coordinate of the event, relative to the target element. */
  x: number;
  /** The y coordinate of the event, relative to the target element. */
  y: number;
}

export type DragItem = Record<string, string>;

interface DragStartEvent extends DragDropEvent {
  /** The event type. */
  type: "dragstart";
}

interface DragMoveEvent extends DragDropEvent {
  /** The event type. */
  type: "dragmove";
}

export interface DragEndEvent extends DragDropEvent {
  /** The event type. */
  type: "dragend";
  /** The drop operation that occurred. */
  dropOperation: DropOperation;
}

export type RegisterDragSourceOptions = {
  /** Handler that is called when a drag operation is started. */
  onDragStart?: (e: DragStartEvent) => void;
  /** Handler that is called when the drag is moved. */
  onDragMove?: (e: DragMoveEvent) => void;
  /** Handler that is called when the drag operation is ended, either as a result of a drop or a cancellation. */
  onDragEnd?: (e: DragEndEvent) => void;
  /** A function that returns the items being dragged. */
  getItems: () => DragItem[];
  /** Function that returns the drop operations that are allowed for the dragged items. If not provided, all drop operations are allowed. */
  getAllowedDropOperations?: () => DropOperation[];
};

export type Transform = Position & Size & Coordinates;

type DropListenersOptions = {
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
  /**
   * Handler that is called after a valid drag is held over the drop target for a period of time.
   * This typically opens the item so that the user can drop within it.
   * @private
   */
  onDropActivate?: (e: DropActivateEvent) => void;
  /** Handler that is called when a valid drag exits the drop target. */
  onDropExit?: (e: DropExitEvent) => void;
  /** Handler that is called when a valid drag is dropped on the drop target. */
  onDrop?: (e: DropEvent) => void;
};

type RegisterDropTargetOptions = DropListenersOptions & {
  data: DropTargetData;
};

type DroppableState = {
  allowedOperations: DROP_OPERATION;
  dropOperation: DropOperation;
  dropTargets: Map<HTMLElement, DropTargetData>;
  x: number;
  y: number;
};

type DraggableState = {
  dragTargets: Map<HTMLElement, DragItem[]>;
  attributes: Pick<HTMLAttributes<HTMLElement>, "draggable">;
  isDragging: boolean;
  x: number;
  y: number;
};

type OverlayState = {
  transform: Transform;
};

export type DragAndDropState = {
  registerRouteElement: (element: HTMLElement) => () => void;
  registerDropTarget: (element: HTMLElement, options: RegisterDropTargetOptions) => () => void;
  registerDragSource: (element: HTMLElement, options: RegisterDragSourceOptions) => () => void;
  getTransform(): Transform;
  setTransform(transform: Partial<Transform>): void;
  canDrop(): boolean;
  isDragging(): boolean;
  isOver(element: HTMLElement | null): boolean;
  isActive(element: HTMLElement | null): boolean;
  droppable: DroppableState;
  draggable: DraggableState;
  overlay: OverlayState;
};

type AnyData = Record<string, any>;

export type DropTargetData<T = AnyData> = T & AnyData;

export type DragAndDropSelector<DragAndDropSelection> = (
  snapshot: DragAndDropState
) => DragAndDropSelection;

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

export type DragAndDropApi = {
  setState: SetDragAndDropState;
  getState: GetDragAndDropState;
  getInitialState: GetDragAndDropState;
  subscribe: (listener: DragAndDropListener) => () => void;
};
