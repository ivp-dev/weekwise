/**
 * Matches a value against a lookup table and returns the corresponding value or invokes a handler function.
 *
 * @template TValue - The type of the value to match. Must be a string or number.
 * @template TReturnValue - The type of the return value.
 * @param {TValue} value - The value to match against the lookup table.
 * @param {Record<TValue, ((...args: any[]) => TReturnValue) | TReturnValue>} lookup - The lookup table containing the matching values and their corresponding return values or handler functions.
 * @param {...any[]} args - Additional arguments to pass to the handler function if a function is found in the lookup table.
 * @returns {TReturnValue} - The matching value or the result of invoking the handler function.
 * @throws {Error} - If no matching value or handler is found in the lookup table.
 */
export default function match<TValue extends string | number = string, TReturnValue = unknown>(
  value: TValue,
  // never[]: a handler of any parameters, each of the values it handles
  lookup: Record<TValue, TReturnValue | ((...args: never[]) => TReturnValue)>,
  ...args: unknown[]
): TReturnValue {
  if (value in lookup) {
    const returnValue = lookup[value];
    return typeof returnValue === "function"
      ? (returnValue as (...args: unknown[]) => TReturnValue)(...args)
      : (returnValue as TReturnValue);
  }

  const error = new Error(
    `Tried to handle "${value}" but there is no handler defined. Only defined handlers are: ${Object.keys(lookup)
      .map((key) => `"${key}"`)
      .join(", ")}.`
  );

  throw error;
}
