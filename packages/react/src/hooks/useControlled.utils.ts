import { useEffect, useRef, useState } from "react";

import useControlled from "./useControlled";

/**
 * Helper hook to handle previous comparison of controlled/uncontrolled
 * Prints an error when isControlled value switches between subsequent renders
 * @returns - whether the value is controlled
 */
export function useIsControlled<T>(controlledValue: T | undefined): controlledValue is T {
  const [isControlled] = useState<boolean>(() => controlledValue !== undefined);
  return isControlled;
}

export function useAssert<T>(
  isControlled: boolean,
  controlledValue: T | undefined,
  defaultValue: T | undefined,
  defaultValueProp: T | undefined
) {
  const error = useRef(new Error());
  // We don't want these warnings in production even though it is against native behaviour

  useEffect(() => {
    if (isControlled !== (controlledValue !== undefined)) {
      const controlWarning = isControlled
        ? "a controlled value to be uncontrolled"
        : "an uncontrolled value to be controlled";

      const undefinedWarning = isControlled ? "defined to an undefined" : "undefined to a defined";

      throw new Error(`
        [${useControlled.name}]:
        A component is changing ${controlWarning}. This is likely caused by the value changing from ${undefinedWarning} value, which should not happen.
        Decide between using a controlled or uncontrolled input element for the lifetime of the component.
        More info: https://reactjs.org/link/controlled-components
        ${error.current.stack}
      `);
    }
  }, [isControlled, controlledValue]);

  useEffect(() => {
    if (!isControlled && defaultValue !== defaultValueProp) {
      throw new Error(`
        [${useControlled.name}]:
        A component is changing the default state of an uncontrolled value after being initialized.
        To suppress this warning opt to use a controlled value.
        More info: https://reactjs.org/link/controlled-components
        ${error.current.stack}`);
    }
  }, [defaultValueProp, defaultValue, isControlled]);
}
