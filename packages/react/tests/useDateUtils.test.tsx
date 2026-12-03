import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useDateUtils } from "../src/date-localization";

describe("useDateUtils", () => {
  it("throws when used outside the DateLocalizationProvider", () => {
    expect(() => renderHook(() => useDateUtils())).toThrow(
      "DateLocalizationContext is required"
    );
  });
});