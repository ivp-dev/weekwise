export default function arrangeRects<T>(source: LayoutRectWithBag<T>[], width = 100, height = 100) {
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
        block.cells.push({ ...rect, span: 1 });
        break;
      }
    }
    if (!block) {
      block = {
        top: rect.y,
        bottom: rect.y + rect.height,
        cells: [{ ...rect, span: 1 }],
        lines: [],
      };
      blocks.push(block);
    }
  }
  // seed lines
  for (let idx = 0; idx < blocks.length; idx++) {
    const block = blocks[idx];
    for (let jdx = 0; jdx < block.cells.length; jdx++) {
      const cell = block.cells[jdx];
      let line: Line<T> | null = null;
      for (let kdx = 0, l = block.lines.length; kdx < l; kdx++) {
        // check if line is free
        if (!block.lines[kdx].cells.some((r) => hasVerticalIntersection(r, cell))) {
          line = block.lines[kdx];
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
  // measure spans
  for (let idx = 0; idx < blocks.length; idx++) {
    const block = blocks[idx];
    for (let jdx = 0; jdx < block.lines.length - 1; jdx++) {
      const line = block.lines[jdx];
      for (let kdx = 0; kdx < line.cells.length; kdx++) {
        const cell = line.cells[kdx];
        for (let ldx = jdx + 1; ldx < block.lines.length; ldx++) {
          const nextLine = block.lines[ldx];
          if (!nextLine.cells.some((r) => hasVerticalIntersection(r, cell))) {
            cell.span += 1;
          } else break;
        }
      }
    }
  }
  return blocks.flatMap((block) => {
    return block.lines.flatMap((line, idx) => {
      return line.cells.map((cell) => {
        return {
          x: (width / block.lines.length) * idx,
          y: (cell.y / height) * 100,
          width: (width / block.lines.length) * cell.span,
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

function compareFn(left: LayoutRect, right: LayoutRect) {
  if (left.y > right.y || (left.y === right.y && left.height < right.height)) {
    return 1;
  }
  return -1;
}

interface LayoutRectWithBag<T> extends LayoutRect {
  bag: T;
}

export interface LayoutRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Cell<T> extends LayoutRectWithBag<T> {
  span: number;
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
