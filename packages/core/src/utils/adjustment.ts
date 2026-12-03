import { isNotNull } from "../utils";

function createAdjustmentFn(modifier: number | ((value: number) => number)) {
  return <
    T extends {
      [P in keyof T]: number;
    },
    U extends keyof T,
  >(
    object: T,
    ...adjustments: Partial<T>[]
  ): T => {
    return adjustments.reduce<T>(
      (accumulator, adjustment) => {
        const entries = Object.entries(adjustment) as [U, number][];

        for (const [key, valueAdjustment] of entries) {
          const value = accumulator[key];

          if (isNotNull(value)) {
            accumulator[key] =
              typeof modifier === "function"
                ? (modifier(valueAdjustment) as T[U])
                : ((value + modifier * valueAdjustment) as T[U]);
          }
        }

        return accumulator;
      },
      { ...object }
    );
  };
}

export const add = createAdjustmentFn(1);
export const subtract = createAdjustmentFn(-1);
export const round = createAdjustmentFn(Math.round);
