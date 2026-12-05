import { TemporalAdapter } from "../src";

describe("polyfill", () => {
  it("keeps a built-in Temporal", async () => {
    const before = globalThis.Temporal;
    await import("../src/polyfill");
    expect(globalThis.Temporal).toBe(before);
  });

  it("sets Temporal where it is missing", async () => {
    const before = globalThis.Temporal;
    try {
      Reflect.deleteProperty(globalThis, "Temporal");
      vi.resetModules();
      await import("../src/polyfill");
      expect(typeof globalThis.Temporal.Now.instant).toBe("function");
      expect(new TemporalAdapter({ timeZone: "Europe/Berlin" }).toISO("2026-12-08T15:00")).toBe(
        "2026-12-08T15:00:00+01:00"
      );
    } finally {
      Object.defineProperty(globalThis, "Temporal", { value: before, writable: true, configurable: true });
    }
  });

  it("tells what to import when Temporal is missing", () => {
    const before = globalThis.Temporal;
    try {
      Reflect.deleteProperty(globalThis, "Temporal");
      expect(() => new TemporalAdapter()).toThrow(/@weekwise\/adapter-temporal\/polyfill/);
    } finally {
      Object.defineProperty(globalThis, "Temporal", { value: before, writable: true, configurable: true });
    }
  });
});
