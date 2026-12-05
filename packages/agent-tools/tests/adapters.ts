import { LuxonAdapter } from "@weekwise/adapter-luxon";
import { TemporalAdapter } from "@weekwise/adapter-temporal";
import type { AdapterFactory } from "@weekwise/agent-tools";

const luxon: AdapterFactory<Date> = (settings) => new LuxonAdapter(settings);
const temporal: AdapterFactory<Temporal.ZonedDateTime> = (settings) => new TemporalAdapter(settings);

/**
 * Runs the tests in `define` once per adapter with time zones: Luxon everywhere, Temporal where
 * the runtime has it built in (Node 26 on). The results must not depend on the adapter.
 */
export function describeEachAdapter(define: <TDate>(create: AdapterFactory<TDate>) => void): void {
  describe("with Luxon", () => define(luxon));
  describe.skipIf(typeof globalThis.Temporal === "undefined")("with Temporal", () => define(temporal));
}
