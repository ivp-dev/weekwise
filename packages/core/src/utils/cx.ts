export type ClassValue =
  | string
  | number
  | null
  | undefined
  | false
  | ClassValue[]
  | Record<string, unknown>;

/**
 * Conditionally joins class names together. A lightweight replacement
 * for `clsx` that accepts strings, numbers, arrays and objects whose
 * truthy keys are appended to the result.
 */
export default function cx(...inputs: ClassValue[]): string {
  let className = "";

  for (const input of inputs) {
    if (!input) {
      continue;
    }

    if (typeof input === "string" || typeof input === "number") {
      className += (className ? " " : "") + input;
    } else if (Array.isArray(input)) {
      const nested = cx(...input);
      if (nested) {
        className += (className ? " " : "") + nested;
      }
    } else {
      for (const key in input) {
        if (input[key]) {
          className += (className ? " " : "") + key;
        }
      }
    }
  }

  return className;
}