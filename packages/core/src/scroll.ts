/**
 * Keeps elements of one width scrolled sideways together, whichever of them scrolls: the headings
 * above a timeline with it. They start where the first is. Returns what lets them go.
 */
export function linkHorizontalScroll(elements: readonly Element[]): () => void {
  const follow = (e: Event) => {
    const { scrollLeft } = e.currentTarget as Element;
    for (const element of elements) {
      if (element !== e.currentTarget && element.scrollLeft !== scrollLeft) element.scrollLeft = scrollLeft;
    }
  };
  const [first] = elements;
  for (const element of elements) if (first) element.scrollLeft = first.scrollLeft;
  for (const element of elements) element.addEventListener("scroll", follow, { passive: true });
  return () => {
    for (const element of elements) element.removeEventListener("scroll", follow);
  };
}
