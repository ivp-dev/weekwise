/**
 * How much wider than its columns an event with a neighbour on its right is drawn: it passes
 * under the neighbour (drawn later, so on top), and keeps room for its title beside it.
 */
export const OVERLAP_WIDTH = 1.7;

/** How far right a nested event is moved from the one it lies on, per level, in `width` percent. */
export const NEST_INDENT = 10;

export interface ArrangeOptions {
  /**
   * An event starting at least this much (in `y` units) after every event it overlaps in a
   * column lies on them, moved right by {@link NEST_INDENT}, instead of taking a column of its
   * own: their titles stay visible above it. Without it, every overlap takes a column.
   */
  nestAfter?: number;
}

/**
 * Lays out the events of a day. Events starting together go side by side in columns, each as
 * wide as the free columns to its right allow; one short of the last column reaches under its
 * neighbour (see {@link OVERLAP_WIDTH}). One that starts later lies on the event it overlaps
 * (see {@link ArrangeOptions.nestAfter}). Later columns and nested events come later in the
 * result, so they are drawn on top.
 */
export default function arrangeRects<T>(
  source: LayoutRectWithBag<T>[],
  width = 100,
  height = 100,
  { nestAfter }: ArrangeOptions = {}
) {
  const blocks: Block<T>[] = [],
    rects: LayoutRectWithBag<T>[] = [...source].sort(compareFn);
  // seed blocks
  for (let idx = 0; idx < rects.length; idx++) {
    const rect = rects[idx];
    let block: Block<T> | null = null;
    for (let jdx = 0; jdx < blocks.length; jdx++) {
      if (blocks[jdx].top < rect.y + rect.height && blocks[jdx].bottom > rect.y) {
        block = blocks[jdx];
        block.top = Math.min(block.top, rect.y);
        block.bottom = Math.max(block.bottom, rect.y + rect.height);
        block.cells.push({ ...rect, span: 1, depth: 0 });
        break;
      }
    }
    if (!block) {
      block = {
        top: rect.y,
        bottom: rect.y + rect.height,
        cells: [{ ...rect, span: 1, depth: 0 }],
        lines: [],
      };
      blocks.push(block);
    }
  }
  // seed lines: the first line the cell is free in, or can lie on every cell it overlaps there
  for (let idx = 0; idx < blocks.length; idx++) {
    const block = blocks[idx];
    for (let jdx = 0; jdx < block.cells.length; jdx++) {
      const cell = block.cells[jdx];
      let line: Line<T> | null = null;
      for (let kdx = 0, l = block.lines.length; kdx < l; kdx++) {
        const overlapping = block.lines[kdx].cells.filter((r) => hasVerticalIntersection(r, cell));
        const canNest = nestAfter !== undefined && overlapping.every((r) => cell.y - r.y >= nestAfter);
        if (overlapping.length === 0 || canNest) {
          line = block.lines[kdx];
          cell.depth = overlapping.reduce((depth, r) => Math.max(depth, r.depth + 1), 0);
          line.cells.push(cell);
          break;
        }
      }
      if (!line) {
        line = { cells: [cell] };
        block.lines.push(line);
      }
    }
  }
  // measure spans: a cell reaches into the next columns while they are free beside it, or hold
  // only events that lie on it (drawn later, on top)
  const liesOn = (r: Cell<T>, cell: Cell<T>) => nestAfter !== undefined && r.y - cell.y >= nestAfter;
  for (let idx = 0; idx < blocks.length; idx++) {
    const block = blocks[idx];
    for (let jdx = 0; jdx < block.lines.length - 1; jdx++) {
      const line = block.lines[jdx];
      for (let kdx = 0; kdx < line.cells.length; kdx++) {
        const cell = line.cells[kdx];
        for (let ldx = jdx + 1; ldx < block.lines.length; ldx++) {
          const nextLine = block.lines[ldx];
          if (nextLine.cells.every((r) => !hasVerticalIntersection(r, cell) || liesOn(r, cell))) {
            cell.span += 1;
          } else break;
        }
      }
    }
  }
  return blocks.flatMap((block) => {
    const columnWidth = width / block.lines.length;
    return block.lines.flatMap((line, idx) => {
      return line.cells.map((cell) => {
        const left = columnWidth * idx;
        const ownWidth = columnWidth * cell.span;
        const isLast = idx + cell.span >= block.lines.length;
        const right = isLast ? left + ownWidth : Math.min(left + ownWidth * OVERLAP_WIDTH, width);
        // a nested event keeps at least half of its column
        const x = left + Math.min(cell.depth * NEST_INDENT, ownWidth / 2);
        return {
          x,
          y: (cell.y / height) * 100,
          width: right - x,
          height: (cell.height / height) * 100,
          bag: cell.bag,
        };
      });
    });
  });
}

function hasVerticalIntersection(rect1: LayoutRect, rect2: LayoutRect) {
  return rect1.y < rect2.y + rect2.height && rect1.y + rect1.height > rect2.y;
}

/**
 * By top; at the same top the one that really started first (an event continued from the day
 * before keeps the left), then the longer one.
 */
function compareFn(left: LayoutRectWithBag<unknown>, right: LayoutRectWithBag<unknown>) {
  if (left.y !== right.y) return left.y - right.y;
  const leftOrigin = left.origin ?? left.y;
  const rightOrigin = right.origin ?? right.y;
  if (leftOrigin !== rightOrigin) return leftOrigin - rightOrigin;
  return right.height - left.height;
}

interface LayoutRectWithBag<T> extends LayoutRect {
  bag: T;
  /**
   * Where the event really starts, in `y` units, when it starts before `y`: a part of an event
   * across midnight in a later day. Only orders events starting at the same `y`.
   */
  origin?: number;
}

export interface LayoutRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Cell<T> extends LayoutRectWithBag<T> {
  span: number;
  /** How many events it lies on in its column. */
  depth: number;
}

interface Block<T> {
  cells: Cell<T>[];
  lines: Line<T>[];
  top: number;
  bottom: number;
}

interface Line<T> {
  cells: Cell<T>[];
}
