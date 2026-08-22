import type { MoveTransform, MoveTransformModifier } from "../hooks/useMoveTransform";

type FirstArgument<T> = T extends (firstArg: infer U, ...args: any[]) => any ? U : never;

export default function applyMoveTransformModifiers<Context>(
  modifiers: MoveTransformModifier<Context>[] | undefined,
  { transform, ...args }: FirstArgument<MoveTransformModifier<Context>>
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
