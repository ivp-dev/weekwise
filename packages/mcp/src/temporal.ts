/**
 * Temporal for the Temporal adapter: built into Node from 26, from temporal-polyfill before. Only
 * `Temporal` is set, and only where it is missing; the polyfill's `Intl.DateTimeFormat` is not
 * installed, since the adapter hands `Intl` timestamps, not Temporal objects.
 */
import { Temporal } from "temporal-polyfill";

if (typeof globalThis.Temporal === "undefined") {
  Object.defineProperty(globalThis, "Temporal", { value: Temporal, writable: true, configurable: true });
}
