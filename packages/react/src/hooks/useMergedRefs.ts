import { useMemo, type Ref } from "react";

import mergeRefs from "../utils/mergeRefs";

function useMergedRefs<T>(...refs: (Ref<T> | undefined)[]) {
  // oxlint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo
  return useMemo(() => mergeRefs(...refs), refs);
}

export default useMergedRefs;
