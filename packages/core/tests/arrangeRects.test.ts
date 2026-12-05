import { describe, expect, it } from "vitest";

import arrangeRects, { NEST_INDENT, OVERLAP_WIDTH } from "../src/utils/arrangeRects";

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
    // the first reaches under its neighbour, which is drawn later, on top
    expect(result[0].width).toBeCloseTo(50 * OVERLAP_WIDTH);
    expect(result[1].width).toBe(50);
  });

  it("reaches every column but the last under its neighbour, never past the day", () => {
    const result = arrangeRects(
      [
        { bag: "a", x: 0, y: 0, width: 100, height: 60 },
        { bag: "b", x: 0, y: 0, width: 100, height: 60 },
        { bag: "c", x: 0, y: 0, width: 100, height: 60 },
      ],
      100,
      100
    );

    const column = 100 / 3;
    expect(result.map((rect) => rect.x)).toEqual([0, column, 2 * column]);
    expect(result[0].width).toBeCloseTo(column * OVERLAP_WIDTH);
    expect(result[1].width).toBeCloseTo(column * OVERLAP_WIDTH);
    expect(result[2].width).toBeCloseTo(column);
    for (const rect of result) {
      expect(rect.x + rect.width).toBeLessThanOrEqual(100);
    }
  });

  describe("with nestAfter", () => {
    const options = { nestAfter: 30 };

    it("lays an event that starts late enough on the one it overlaps, moved right", () => {
      const result = arrangeRects(
        [
          { bag: "a", x: 0, y: 0, width: 100, height: 120 },
          { bag: "b", x: 0, y: 30, width: 100, height: 60 },
          { bag: "c", x: 0, y: 60, width: 100, height: 30 },
        ],
        100,
        200,
        options
      );

      expect(result.map(({ bag, x, width }) => [bag, x, width])).toEqual([
        ["a", 0, 100],
        ["b", NEST_INDENT, 100 - NEST_INDENT],
        ["c", 2 * NEST_INDENT, 100 - 2 * NEST_INDENT],
      ]);
    });

    it("keeps events that start together side by side", () => {
      const result = arrangeRects(
        [
          { bag: "a", x: 0, y: 0, width: 100, height: 60 },
          { bag: "b", x: 0, y: 15, width: 100, height: 60 },
        ],
        100,
        100,
        options
      );

      expect(result.map(({ bag, x }) => [bag, x])).toEqual([
        ["a", 0],
        ["b", 50],
      ]);
    });

    it("spans a long event under the later ones beside it", () => {
      // a workshop, two calls at the same time an hour in: the calls share the workshop
      const result = arrangeRects(
        [
          { bag: "workshop", x: 0, y: 0, width: 100, height: 240 },
          { bag: "call a", x: 0, y: 60, width: 100, height: 60 },
          { bag: "call b", x: 0, y: 60, width: 100, height: 60 },
        ],
        100,
        240,
        options
      );

      expect(result[0]).toMatchObject({ bag: "workshop", x: 0, width: 100 });
      // the calls are drawn on top of the workshop: one lies on it, the other beside
      const [nested, beside] = result.slice(1).sort((left, right) => left.x - right.x);
      expect(nested).toMatchObject({ x: NEST_INDENT });
      expect(nested.width).toBeCloseTo(50 * OVERLAP_WIDTH - NEST_INDENT);
      expect(beside).toMatchObject({ x: 50, width: 50 });
    });
  });

  it("assigns a single column to a lone event", () => {
    const result = arrangeRects([{ bag: "only", x: 0, y: 0, width: 100, height: 100 }], 100, 100);

    expect(result).toEqual([{ bag: "only", x: 0, y: 0, width: 100, height: 100 }]);
  });
});
