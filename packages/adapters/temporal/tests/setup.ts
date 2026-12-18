// Node before 26 has no Temporal: the tests run on the full polyfill there, which has the
// calendars other than ISO the built-in one has, and on the built-in one from 26. The
// adapter's own polyfill entry (the basic, ISO-only polyfill) is tested in polyfill.test.ts.
import { Temporal } from "temporal-polyfill/full";

if (typeof globalThis.Temporal === "undefined") {
  Object.defineProperty(globalThis, "Temporal", { value: Temporal, writable: true, configurable: true });
}
