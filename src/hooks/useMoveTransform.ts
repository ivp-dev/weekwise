import { useMemo, useReducer } from "react";

import type { ClientRect, Coordinates, Position, Size } from "../types";
import { match } from "../utils";

import { add, adjustScrollRect, applyMoveTransformModifiers } from "../utils";
import { useAutoScroller } from "./useAutoScroller";
import useRect from "./useRect";
import { useScrollableAncestors } from "./useScrollableAncestors";
import useScrollableAncestorsRects from "./useScrollableAncestorsRects";
import useScrollOffsets from "./useScrollOffsets";
import { useScrollOffsetsDelta } from "./useScrollOffsetsDelta";

const UseMoveTransformActionTypes = {
  Start: "start",
  Move: "move",
  Stop: "stop",
} as const;

const defaultMoveTransformState: UseMoveTransformState<unknown> = {
  isActive: false,
  initialTranslate: { x: 0, y: 0 },
  translate: { x: 0, y: 0 },
  delta: { x: 0, y: 0 },
  context: null,
};

type UseMoveTransformActionTypes =
  (typeof UseMoveTransformActionTypes)[keyof typeof UseMoveTransformActionTypes];

export default function useMoveTransform<Context = unknown>({
  autoScrollEnabled = true,
  modifiers = [],
  activeNode = null,
  containerNode = null,
}: UseMoveTranformParams<Context>): [
  UseMoveTransformResult<Context>,
  MoveActions<Context>,
  {
    pointerCoordinates: Coordinates;
    scrollAdjustmentActiveNodeRect: ClientRect | null;
    scrollAdjustmentContainerNodeRect: ClientRect | null;
  },
] {
  const [state, dispatch] = useReducer(defaultMoveTransformReducer, defaultMoveTransformState);
  const resolvedActiveNode =
    typeof activeNode === "function" ? activeNode(state.context as Context) : activeNode;
  const resolvedContainerNode =
    typeof containerNode === "function" ? containerNode(state.context as Context) : containerNode;
  // to get valid initial rect pass active node only if moving started
  const activeNodeRect = useRect(state.isActive ? resolvedActiveNode : null);
  const containerNodeRect = useRect(state.isActive ? resolvedContainerNode : null);
  const scrollableAncestors = useScrollableAncestors(state.isActive ? resolvedActiveNode : null);

  const scrollableAncestorsRects = useScrollableAncestorsRects(scrollableAncestors);
  const scrollOffsets = useScrollOffsets(scrollableAncestors);
  // Represents the scroll delta since moving was initiated
  const scrollAdjustment = useScrollOffsetsDelta(scrollOffsets);

  const actions = useMemo(() => {
    const buildAction = <T extends UseMoveTransformActionTypes>(
      type: T
    ): ContextCallback<T, Context> => {
      return (coordinates: Coordinates, context?: Context) => {
        dispatch({ type: type, coordinates, context });
      };
    };

    return {
      start: buildAction(UseMoveTransformActionTypes.Start),
      move: buildAction(UseMoveTransformActionTypes.Move),
      stop: buildAction(UseMoveTransformActionTypes.Stop),
    };
  }, []);

  const pointerCoordinates = add(state.initialTranslate, state.translate);

  useAutoScroller({
    // the delta between initial translate coordinates
    delta: state.translate,
    enabled: autoScrollEnabled && state.isActive,
    activeNodeRect,
    pointerCoordinates,
    scrollableAncestors,
    scrollableAncestorsRects,
  });

  const scrollAdjustmentTranslate = add(state.translate, scrollAdjustment);
  const scrollAdjustmentActiveNodeRect = adjustScrollRect(activeNodeRect, scrollAdjustment);
  const scrollAdjustmentContainerNodeRect = adjustScrollRect(containerNodeRect, scrollAdjustment);

  const transform: MoveTransform = applyMoveTransformModifiers(modifiers, {
    // the delta between previous translate coordinates
    delta: state.delta,
    transform: {
      ...state.translate,
      left: state.translate.x,
      top: state.translate.y,
      height: activeNodeRect?.height || 0,
      width: activeNodeRect?.width || 0,
    },
    context: state.context as Context,
    activeNodeRect,
    containerNodeRect,
    translate: scrollAdjustmentTranslate,
    initialTranslate: state.initialTranslate,
  });

  return [
    {
      context: state.context as Context,
      // activate only on start moving
      isActive: state.currentAction === "move",
      transform,
      translate: state.translate,
      initialTranslate: state.initialTranslate,
      containerNodeRect,
      activeNodeRect,
      delta: state.delta,
    },
    actions,
    { pointerCoordinates, scrollAdjustmentActiveNodeRect, scrollAdjustmentContainerNodeRect },
  ];
}

function defaultMoveTransformReducer(
  state: UseMoveTransformState,
  action: UseMoveTransformActions
) {
  const reducer: UseMoveTranformReducer = {
    [UseMoveTransformActionTypes.Start]: (state, { coordinates, context }) => {
      return {
        ...state,
        isActive: true,
        currentAction: UseMoveTransformActionTypes.Start,
        initialTranslate: { ...coordinates },
        context,
      };
    },
    [UseMoveTransformActionTypes.Move]: (state, { coordinates }) => {
      return {
        ...state,
        currentAction: UseMoveTransformActionTypes.Move,
        translate: {
          x: coordinates.x - state.initialTranslate.x,
          y: coordinates.y - state.initialTranslate.y,
        },
        delta: {
          x: coordinates.x - (state.translate.x + state.initialTranslate.x),
          y: coordinates.y - (state.translate.y + state.initialTranslate.y),
        },
      };
    },
    [UseMoveTransformActionTypes.Stop]: () => {
      return { ...defaultMoveTransformState, currentAction: UseMoveTransformActionTypes.Stop };
    },
  };

  return match(action.type, reducer, state, action);
}

type ContextCallback<
  Type extends UseMoveTransformActionTypes,
  Context = unknown,
> = Type extends typeof UseMoveTransformActionTypes.Start
  ? (newCoordinates: Coordinates, context?: Context) => void
  : (newCoordinates: Coordinates) => void;

export type MoveTransformModifier<Context = unknown> = (args: {
  context: Context | null;
  translate: Coordinates;
  transform: MoveTransform;
  delta: Coordinates;
  activeNodeRect: ClientRect | null;
  containerNodeRect: ClientRect | null;
  initialTranslate: Coordinates;
}) => MoveTransform;

interface UseMoveTranformParams<Context> {
  modifiers?: MoveTransformModifier<Context>[];
  activeNode?: ((context: Context | null) => HTMLElement | null) | HTMLElement | null;
  containerNode?: ((context: Context | null) => HTMLElement | null) | HTMLElement | null;
  autoScrollEnabled?: boolean;
}

interface MoveActions<Context = unknown> {
  /**
   * Starts the move transform
   * @param newCoordinates The new coordinates
   * @param context The context of execution
   * @returns void
   */
  start: (newCoordinates: Coordinates, context?: Context) => void;
  /**
   * Moves the move transform
   * @param newCoordinates The new coordinates
   * @returns void
   */
  move: (newCoordinates: Coordinates) => void;
  /**
   * Stops the move transform
   * @param newCoordinates The new coordinates
   * @returns void
   */
  stop: (newCoordinates: Coordinates) => void;
}

interface UseMoveTransformResult<Context = unknown> {
  /**
   * Whether the move transform is active
   */
  isActive: boolean;
  /**
   * The current move transform
   */
  transform: MoveTransform;
  /**
   * The context of the current move transform
   */
  context: Context;
  /**
   * The current translate coordinates
   */
  translate: Coordinates;
  /**
   * The initial translate coordinates
   */
  initialTranslate: Coordinates;
  /**
   * The delta between previous translate coordinates
   */
  delta: Coordinates;
  /**
   * The actions of the move transform
   */
  activeNodeRect: ClientRect | null;
  /**
   * The actions of the move transform
   */
  containerNodeRect: ClientRect | null;
  /**
   * The actions of the move transform
   */
}

interface UseMoveTransformState<Context = unknown> {
  /**
   * Whether the move transform is active
   */
  isActive: boolean;
  /**
   * Current action
   */
  currentAction?: UseMoveTransformActionTypes;
  /**
   * Initial translate coordinates
   */
  initialTranslate: Coordinates;
  /**
   * Delta between initial translate coordinates
   */
  translate: Coordinates;
  /**
   * Delta between previous translate coordinates
   */
  delta: Coordinates;
  /**
   * Current context of the action
   */
  context: Context | null;
}

export type MoveTransform = Size & Position & Coordinates;

type UseMoveTransformActions =
  | {
      type: typeof UseMoveTransformActionTypes.Start;
      coordinates: Coordinates;
      context?: unknown;
    }
  | {
      type: typeof UseMoveTransformActionTypes.Move;
      coordinates: Coordinates;
    }
  | {
      type: typeof UseMoveTransformActionTypes.Stop;
      coordinates: Coordinates;
    };

type UseMoveTranformReducer = {
  [P in UseMoveTransformActionTypes]: (
    state: UseMoveTransformState,
    action: Extract<UseMoveTransformActions, { type: P }>
  ) => UseMoveTransformState;
};
