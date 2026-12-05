import type { DropOperation } from "./types";

export const NATIVE_DRAG_TYPES = new Set(["text/plain", "text/uri-list", "text/html"]);
export const CUSTOM_DRAG_TYPE = "application/vnd.custom.items+json";
export const GENERIC_TYPE = "application/octet-stream";
/** Pass to `IDragTypes.has` to check whether the drag may contain a directory. */
export const DIRECTORY_DRAG_TYPE = Symbol("directory");

/** Bit flags of the drop operations, combined into a set with `|`. */
export const DROP_OPERATION = {
  none: 0,
  move: 1 << 0,
  copy: 1 << 1,
  link: 1 << 2,
  all: (1 << 0) | (1 << 1) | (1 << 2),
} as const;

/** The bit of each drop operation; `cancel` has none. */
export const DROP_OPERATION_BITS: Record<DropOperation, number> = {
  cancel: DROP_OPERATION.none,
  move: DROP_OPERATION.move,
  copy: DROP_OPERATION.copy,
  link: DROP_OPERATION.link,
};

// See https://developer.mozilla.org/en-US/docs/Web/API/DataTransfer/effectAllowed
export const EFFECT_ALLOWED_TO_BITS: Record<string, number> = {
  none: DROP_OPERATION.none,
  move: DROP_OPERATION.move,
  copy: DROP_OPERATION.copy,
  link: DROP_OPERATION.link,
  copyMove: DROP_OPERATION.copy | DROP_OPERATION.move,
  copyLink: DROP_OPERATION.copy | DROP_OPERATION.link,
  linkMove: DROP_OPERATION.link | DROP_OPERATION.move,
  all: DROP_OPERATION.all,
  uninitialized: DROP_OPERATION.all,
};

export const BITS_TO_EFFECT_ALLOWED: Record<number, DataTransfer["effectAllowed"]> = {
  [DROP_OPERATION.none]: "none",
  [DROP_OPERATION.move]: "move",
  [DROP_OPERATION.copy]: "copy",
  [DROP_OPERATION.link]: "link",
  [DROP_OPERATION.copy | DROP_OPERATION.move]: "copyMove",
  [DROP_OPERATION.copy | DROP_OPERATION.link]: "copyLink",
  [DROP_OPERATION.link | DROP_OPERATION.move]: "linkMove",
  [DROP_OPERATION.all]: "all",
};

export const DROP_OPERATION_TO_DROP_EFFECT: Record<DropOperation, DataTransfer["dropEffect"]> = {
  cancel: "none",
  move: "move",
  copy: "copy",
  link: "link",
};

/** How far a touch may drift while it holds for `touchDelay` before a drag, in pixels. */
export const TOUCH_HOLD_TOLERANCE = 10;
