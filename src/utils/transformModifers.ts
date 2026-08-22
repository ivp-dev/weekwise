import { objectKeys } from "../utils";

import type { MoveTransformModifier } from "../hooks/useMoveTransform";
import alignNumberToNearestMultiple from "./alignNumberToNearestMultiple";

export const boundingResizableContainerModifier: MoveTransformModifier = ({
  activeNodeRect,
  containerNodeRect,
  transform,
}) => {
  if (!containerNodeRect || !activeNodeRect) {
    return transform;
  }

  // restrict bottom
  if (transform.height + transform.top >= containerNodeRect.bottom - containerNodeRect.top) {
    transform.height = containerNodeRect.bottom - containerNodeRect.top - transform.top;
  }

  // restrict top
  if (transform.top < 0) {
    transform.height += transform.top;
    transform.top = 0;
  }

  return transform;
};

export const boundingDraggableContainerModifier: MoveTransformModifier = ({
  transform,
  containerNodeRect,
}) => {
  if (!containerNodeRect) {
    return transform;
  }

  if (transform.top < 0) {
    transform.top = 0;
  } else if (transform.top + transform.height > containerNodeRect.height) {
    transform.top = containerNodeRect.height - transform.height;
  }

  return transform;
};

export const getTimeStepEqualizerModifier = (timeStep: number): MoveTransformModifier => {
  return ({ transform }) => {
    transform = objectKeys(transform).reduce((acc, key) => {
      acc[key] = Math.round(transform[key]);
      return acc;
    }, transform);

    return {
      ...transform,
      height: alignNumberToNearestMultiple(transform.height, timeStep),
      top: alignNumberToNearestMultiple(transform.top, timeStep),
    };
  };
};
