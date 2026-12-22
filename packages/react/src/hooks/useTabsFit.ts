import { useRef, useState } from "react";

import { watchTabsFit } from "@weekwise/core";

import useLayoutWatcher from "./useLayoutWatcher";

/**
 * Whether the view tabs fit in one line of the toolbar beside its other items (see `tabsFit`),
 * kept up to date as they and the toolbar are resized: how wide they and the heading are depends
 * on the language and the period. `true` until measured. Give `toolbarRef` to the toolbar,
 * `tabsRef` to the tabs and `selectRef` to the view list shown in their place where they do not fit.
 */
export default function useTabsFit() {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const selectRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(true);

  useLayoutWatcher(toolbarRef, (toolbar, schedule) =>
    watchTabsFit(
      toolbar,
      () => (tabsRef.current ? { tabs: tabsRef.current, select: selectRef.current } : null),
      setFit,
      schedule
    )
  );

  return { fit, toolbarRef, tabsRef, selectRef };
}
