export default function mergeCallbacks<Args extends unknown[]>(
  ...callbacks: (((...args: Args) => void) | undefined | null)[]
) {
  return (...args: Args) => {
    for (const callback of callbacks) {
      callback?.(...args);
    }
  };
}
