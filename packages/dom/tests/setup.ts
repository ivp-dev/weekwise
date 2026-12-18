// jsdom has no layout, so no `elementsFromPoint`: the drag and drop of `@weekwise/dnd` finds its
// drop targets under the pointer with it. The elements whose (mocked) `getBoundingClientRect`
// holds the point, the smallest first, as the topmost of a page usually is; then the deepest.
const depthOf = (element: Element) => {
  let depth = 0;
  for (let node = element.parentElement; node; node = node.parentElement) depth++;
  return depth;
};

document.elementsFromPoint = (x: number, y: number) =>
  [...document.body.querySelectorAll("*")]
    .map((element) => ({ element, rect: element.getBoundingClientRect(), depth: depthOf(element) }))
    .filter(({ rect }) => x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom)
    .sort((a, b) => a.rect.width * a.rect.height - b.rect.width * b.rect.height || b.depth - a.depth)
    .map(({ element }) => element);
