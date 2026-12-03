import type { DropOperation } from "./useDragAndDrop.types";

function invert(object: Record<string, any>) {
  const res: Record<string, any> = {};
  for (const key in object) {
    res[object[key]] = key;
  }

  return res;
}

export const NATIVE_DRAG_TYPES = new Set(["text/plain", "text/uri-list", "text/html"]);
export const CUSTOM_DRAG_TYPE = "application/vnd.custom.items+json";
export const GENERIC_TYPE = "application/octet-stream";
export const DIRECTORY_DRAG_TYPE = Symbol();

export enum DROP_OPERATION {
  none = +0,
  cancel = -0,
  move = 1 << 0,
  copy = 1 << 1,
  link = 1 << 2,
  all = move | copy | link,
}

// See https://developer.mozilla.org/en-US/docs/Web/API/DataTransfer/effectAllowed
export const DROP_OPERATION_ALLOWED = {
  ...DROP_OPERATION,
  copyMove: DROP_OPERATION.copy | DROP_OPERATION.move,
  copyLink: DROP_OPERATION.copy | DROP_OPERATION.link,
  linkMove: DROP_OPERATION.link | DROP_OPERATION.move,
  all: DROP_OPERATION.all,
  uninitialized: DROP_OPERATION.all,
};

export const EFFECT_ALLOWED = invert(DROP_OPERATION_ALLOWED);
EFFECT_ALLOWED[DROP_OPERATION.all] = "all"; // ensure we don't map to 'uninitialized'.
EFFECT_ALLOWED[DROP_OPERATION.none] = "none"; // ensure we don't map to 'cancel' (-0 collides with none).

const DROP_EFFECT_TO_DROP_OPERATION: Record<string, DropOperation> = {
  none: "cancel",
  link: "link",
  copy: "copy",
  move: "move",
};

export const DROP_OPERATION_TO_DROP_EFFECT = invert(DROP_EFFECT_TO_DROP_OPERATION);
