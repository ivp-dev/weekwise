import type { MoveTransform, MoveTransformModifier } from "../types";

export default function applyMoveTransformModifiers<Context>(
  modifiers: MoveTransformModifier<Context>[] | undefined,
  { transform, ...args }: Parameters<MoveTransformModifier<Context>>[0]
): MoveTransform {
  return modifiers?.length
    ? modifiers.reduce<MoveTransform>((accumulator, modifier) => {
        return modifier({
          transform: accumulator,
          ...args,
        });
      }, transform)
    : transform;
}
