/**
 * `import "@weekwise/adapter-temporal/polyfill"`: sets the global `Temporal` from
 * temporal-polyfill where the runtime has none (Node before 26, browsers without it), and does
 * nothing where it is built in. Only `Temporal` is set: the adapter hands `Intl` timestamps, so
 * the polyfill's `Intl.DateTimeFormat` is not installed.
 */
import { Temporal } from "temporal-polyfill";

if (typeof globalThis.Temporal === "undefined") {
  Object.defineProperty(globalThis, "Temporal", { value: Temporal, writable: true, configurable: true });
}
