import { describe, expect, it } from "vitest";

import arrangeRects from "../src/utils/arrangeRects";

describe("arrangeRects", () => {
  it("keeps non overlapping events at the same column", () => {
    const result = arrangeRects(
      [
        { bag: "a", x: 0, y: 0, width: 100, height: 30 },
        { bag: "b", x: 0, y: 40, width: 100, height: 30 },
      ],
      100,
      100
    );

    expect(result).toHaveLength(2);
    expect(result[0].x).toBe(0);
    expect(result[1].x).toBe(0);
  });

  it("splits overlapping events into columns", () => {
    const result = arrangeRects(
      [
        { bag: "a", x: 0, y: 0, width: 100, height: 60 },
        { bag: "b", x: 0, y: 30, width: 100, height: 60 },
      ],
      100,
      100
    );

    expect(result).toHaveLength(2);
    expect(result[0].x).toBe(0);
    expect(result[1].x).toBe(50);
    expect(result[0].width).toBe(50);
    expect(result[1].width).toBe(50);
  });

  it("assigns a single column to a lone event", () => {
    const result = arrangeRects([{ bag: "only", x: 0, y: 0, width: 100, height: 100 }], 100, 100);

    expect(result).toEqual([{ bag: "only", x: 0, y: 0, width: 100, height: 100 }]);
  });
});