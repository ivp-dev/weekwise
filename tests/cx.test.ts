import { describe, expect, it } from "vitest";

import cx from "../src/utils/cx";

describe("cx", () => {
  it("joins strings", () => {
    expect(cx("a", "b", "c")).toBe("a b c");
  });

  it("joins numbers", () => {
    expect(cx(1, 2)).toBe("1 2");
  });

  it("skips falsy values", () => {
    expect(cx("a", null, undefined, false, 0, "", "b")).toBe("a b");
  });

  it("appends keys of truthy object entries", () => {
    expect(cx("base", { active: true, disabled: false, hidden: null })).toBe(
      "base active"
    );
  });

  it("handles nested arrays", () => {
    expect(cx(["a", ["b", ["c"]]], "d")).toBe("a b c d");
  });

  it("handles arrays with conditionals and objects", () => {
    const active = true;
    expect(cx("a", [active && "active", "b"], { hovered: false, selected: true })).toBe(
      "a active b selected"
    );
  });

  it("returns an empty string for no usable inputs", () => {
    expect(cx()).toBe("");
    expect(cx(false, null, undefined)).toBe("");
  });
});