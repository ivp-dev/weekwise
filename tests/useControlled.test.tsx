import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import useControlled from "../src/hooks/useControlled";

describe("useControlled", () => {
  it("returns the controlled value and ignores internal updates", () => {
    const { result, rerender } = renderHook(
      ({ value }: { value?: string }) =>
        useControlled({ controlled: value, default: "a", initialState: "a" }),
      { initialProps: { value: "a" } }
    );

    expect(result.current[0]).toBe("a");
    expect(result.current[2]).toBe(true);

    act(() => result.current[1]("b"));
    expect(result.current[0]).toBe("a");

    rerender({ value: "b" });
    expect(result.current[0]).toBe("b");
  });

  it("behaves as uncontrolled when no controlled value is passed", () => {
    const { result } = renderHook(() =>
      useControlled({ controlled: undefined, default: "a", initialState: "a" })
    );

    expect(result.current[0]).toBe("a");
    expect(result.current[2]).toBe(false);

    act(() => result.current[1]("b"));
    expect(result.current[0]).toBe("b");
  });

  it("uses the default value as the initial uncontrolled state", () => {
    const { result } = renderHook(() =>
      useControlled({ controlled: undefined, default: "b", initialState: "a" })
    );
    expect(result.current[0]).toBe("b");
  });

  it("uses initialState when no default is provided", () => {
    const { result } = renderHook(() =>
      useControlled({ controlled: undefined, initialState: "c" })
    );
    expect(result.current[0]).toBe("c");
  });

  it("throws when switching from controlled to uncontrolled", () => {
    const { rerender } = renderHook(
      ({ value }: { value?: string }) =>
        useControlled({ controlled: value, default: "a", initialState: "a" }),
      { initialProps: { value: "a" as string | undefined } }
    );

    expect(() => rerender({ value: undefined })).toThrow(/controlled|uncontrolled/);
  });

  it("throws when the default value changes after initialization", () => {
    const { rerender } = renderHook(
      ({ defaultValue }: { defaultValue?: string }) =>
        useControlled({ controlled: undefined, default: defaultValue, initialState: "a" }),
      { initialProps: { defaultValue: "a" as string | undefined } }
    );

    expect(() => rerender({ defaultValue: "b" })).toThrow(/default/);
  });
});