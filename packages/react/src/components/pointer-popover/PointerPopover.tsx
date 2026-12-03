import type { HTMLAttributes } from "react";

import { cx } from "@weekwise/core";
import type { Coordinates } from "@weekwise/core";

import styles from "./PointerPopover.module.css";

export type PointerPopoverProps = HTMLAttributes<HTMLSpanElement> & {
  coordinates?: Coordinates;
};

export default function PointerPopover({
  coordinates,
  className,
  style,
  ...props
}: PointerPopoverProps) {
  return (
    <span
      tabIndex={-1}
      {...props}
      className={cx(className, styles.root)}
      style={{
        ...style,
        ...(coordinates
          ? {
              top: `calc(${coordinates.y}px + 20px)`,
              left: `calc(${coordinates.x}px + 20px)`,
            }
          : null),
      }}
    />
  );
}