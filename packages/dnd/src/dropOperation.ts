import { DragTypes } from "./classes";
import type { Coordinates, DropOperation, IDragTypes, RegisterDropTargetOptions } from "./types";
import { allowedOperationsToArray, getDropOperation, pointOf } from "./utils";

/**
 * The drop operation a target accepts for a native drag event: `current` when the allowed
 * operations did not change (`null` to compute it again), then narrowed by the target's
 * `getDropOperation*` callbacks.
 */
export function resolveDropOperation(
  options: RegisterDropTargetOptions,
  e: DragEvent,
  allowedBits: number,
  current: DropOperation | null
): DropOperation {
  if (!e.dataTransfer) {
    return current ?? allowedOperationsToArray(allowedBits)[0] ?? "cancel";
  }

  return resolveDropOperationForTypes(options, new DragTypes(e.dataTransfer), allowedBits, current, pointOf(e));
}

/** The same, for the types of a drag and the point it is at. */
export function resolveDropOperationForTypes(
  options: RegisterDropTargetOptions,
  types: IDragTypes,
  allowedBits: number,
  current: DropOperation | null,
  point: Coordinates
): DropOperation {
  const allowed = allowedOperationsToArray(allowedBits);
  let dropOperation = current ?? allowed[0] ?? "cancel";

  if (current === null && options.getDropOperation) {
    dropOperation = getDropOperation(allowedBits, options.getDropOperation(types, allowed));
  }

  if (options.getDropOperationForPoint) {
    dropOperation = getDropOperation(allowedBits, options.getDropOperationForPoint(types, allowed, point));
  }

  return dropOperation;
}

/**
 * `preferred` where the drag's source allows it, else the first operation it allows, for a
 * target's `getDropOperation*`: e.g. a copy of an item dropped from a list that also allows a move.
 */
export function pickDropOperation(
  allowedOperations: readonly DropOperation[],
  preferred: DropOperation
): DropOperation {
  return allowedOperations.includes(preferred) ? preferred : (allowedOperations[0] ?? "cancel");
}
