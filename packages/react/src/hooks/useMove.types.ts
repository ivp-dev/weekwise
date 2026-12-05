export type PointerType = "mouse" | "pen" | "touch" | "keyboard" | "virtual";

export interface EventBase {
  /** Whether the shift keyboard modifier was held during the move event. */
  shiftKey: boolean;
  /** Whether the ctrl keyboard modifier was held during the move event. */
  ctrlKey: boolean;
  /** Whether the meta keyboard modifier was held during the move event. */
  metaKey: boolean;
  /** Whether the alt keyboard modifier was held during the move event. */
  altKey: boolean;
}

export interface PointerCoordinates {
  clientX: number;
  clientY: number;
}

export interface MoveData extends PointerCoordinates {
  activePointId: number | null;
  initialClientX: number;
  initialClientY: number;
  isDistanceReached: boolean;
  /** Pending start of a touch that holds for `touchDelay`. */
  holdTimer: ReturnType<typeof setTimeout> | null;
  /** A touch gesture is under way: the page must not scroll under it. */
  isTouchActive: boolean;
}

export interface UseMoveParams {
  /** The minimum distance in pixels that a move event should be considered. */
  distance?: number;
  /**
   * Milliseconds a touch holds still before the move starts. Moving earlier scrolls the page
   * instead, as a long press does in mobile calendars. `0` (default) starts at once.
   */
  touchDelay?: number;
  /** Handler that is called when a move interaction starts. */
  onMoveStart: (e: MoveStartEvent) => boolean | void;
  /** Handler that is called when the element is moved. */
  onMove: (e: MoveEvent) => void;
  /** Handler that is called when a move interaction ends. */
  onMoveEnd: (e: MoveEndEvent) => void;
}

interface BaseMoveEvent extends EventBase {
  /** The pointer type that triggered the move event. */
  pointerType: PointerType;
}

interface MoveStartEvent extends BaseMoveEvent, PointerCoordinates {
  /** The type of move event being fired. */
  type: "movestart";
}

interface MoveEvent extends BaseMoveEvent, PointerCoordinates {
  /** The type of move event being fired. */
  type: "move";
  /** The amount moved in the X direction since the last event. */
  deltaX: number;
  /** The amount moved in the Y direction since the last event. */
  deltaY: number;
  /** The amount moved in the X direction since the initial event. */
  initialDeltaX: number;
  /** The amount moved in the Y direction since the initial event. */
  initialDeltaY: number;
}

export interface MoveEndEvent extends BaseMoveEvent, PointerCoordinates {
  /** The type of move event being fired. */
  type: "moveend";
}
