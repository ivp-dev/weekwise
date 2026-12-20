import { isDevEnvironment } from "@weekwise/core";
import { useCallback, useState, type Dispatch, type SetStateAction } from "react";

import type { UseControlledParams, UseControlledWithInitialParams } from "./useControlled.types";
import { useAssert, useIsControlled } from "./useControlled.utils";

/**
 * Creates a controlled state with an uncontrolled fallback.
 *
 * If `controlled` is defined, `useControlled` will return the controlled value and an
 * identity function as the update function. If `controlled` is `undefined`, `useControlled`
 * will return the `defaultValue` and a state update function.
 *
 * This hook is useful when you want to make a component that can be either controlled or
 * uncontrolled, depending on whether the user provides a `value` or `defaultValue` prop.
 *
 * @param params - The parameters of the hook.
 * @param params.controlled - The controlled value.
 * @param params.default - The default value.
 * @returns A tuple of the value and the update function.
 */
export default function useControlled<T>(
  params: UseControlledParams<T>
): [T | undefined, Dispatch<SetStateAction<T | undefined>>, boolean];
/**
 * Creates a controlled state with an uncontrolled fallback and an `initialState`.
 *
 * This hook is useful when you want to make a component that can be either controlled or
 * uncontrolled, depending on whether the user provides a `value` or `defaultValue` prop. The
 * `initialState` is used as the initial value of the state, if the component is uncontrolled.
 *
 * The third element of the returned tuple is a boolean indicating whether the component is
 * controlled or uncontrolled.
 *
 * @param params - The parameters of the hook.
 * @param params.controlled - The controlled value.
 * @param params.default - The default value.
 * @param params.initialState - The initial state.
 * @returns A tuple of the value, the update function and a boolean indicating whether the
 * component is controlled or uncontrolled.
 */
export default function useControlled<T>(
  params: UseControlledWithInitialParams<T>
): [T, Dispatch<SetStateAction<T>>, boolean];
export default function useControlled<T>(params: UseControlledParams<T> | UseControlledWithInitialParams<T>) {
  const { controlled, default: defaultValueProp } = params;
  const [valueState, setValueState] = useState(() => {
    if (defaultValueProp === undefined && "initialState" in params && params.initialState !== undefined) {
      return params.initialState;
    }
    return defaultValueProp;
  });
  const [defaultValue] = useState<T | undefined>(defaultValueProp);

  const isControlled = useIsControlled(controlled);

  if (isDevEnvironment) {
    // isDevEnvironment never changes while the page runs: the order of hooks stays the same
    // oxlint-disable-next-line react-hooks/rules-of-hooks, react/hooks
    useAssert(isControlled, controlled, defaultValue, defaultValueProp);
  }

  const setValueIfUncontrolled: Dispatch<SetStateAction<T | undefined>> = useCallback(
    (newValue) => {
      if (!isControlled) {
        setValueState(newValue);
      }
    },
    [isControlled]
  );
  return [isControlled ? controlled : valueState, setValueIfUncontrolled, isControlled];
}
