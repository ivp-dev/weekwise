import { useEffect, type RefObject } from "react";

import { linkHorizontalScroll } from "@weekwise/core";

/** Keeps the elements scrolled sideways together, whichever of them scrolls, while `enabled`. */
export default function useLinkedScroll(enabled: boolean, ...refs: RefObject<Element | null>[]) {
  useEffect(
    () =>
      enabled
        ? linkHorizontalScroll(refs.map(({ current }) => current).filter((element) => element !== null))
        : undefined,
    // the refs themselves are the same on every render
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies
    [enabled]
  );
}
