import {
  CUSTOM_DRAG_TYPE,
  DROP_OPERATION,
  DROP_OPERATION_BITS,
  EFFECT_ALLOWED_TO_BITS,
  GENERIC_TYPE,
  NATIVE_DRAG_TYPES,
} from "./const";
import type {
  DirectoryDropItem,
  DragItem,
  DropItem,
  DropOperation,
  FileDropItem,
  TextDropItem,
} from "./types";

export function writeToDataTransfer(dataTransfer: DataTransfer | null, items: DragItem[]) {
  if (!dataTransfer) return;

  const groupedByType = new Map<string, string[]>();
  const customData: Record<string, string>[] = [];

  let needsCustomData = false;
  for (const item of items) {
    const types = Object.keys(item);
    if (types.length > 1) {
      needsCustomData = true;
    }

    const dataByType: string[] | Record<string, string> = {};
    for (const type of types) {
      let typeItems = groupedByType.get(type);
      if (!typeItems) {
        typeItems = [];
        groupedByType.set(type, typeItems);
      } else {
        needsCustomData = true;
      }

      const data = item[type];
      dataByType[type] = data;
      typeItems.push(data);
    }

    customData.push(dataByType);
  }

  for (const [type, items] of groupedByType) {
    if (NATIVE_DRAG_TYPES.has(type)) {
      // Only one item of a given type can be set on a data transfer.
      // Join all of the items together separated by newlines.
      const data = items.join("\n");
      dataTransfer.items.add(data, type);
    } else {
      // Set data to the first item so we have access to the list of types.
      dataTransfer.items.add(items[0], type);
    }
  }

  if (needsCustomData) {
    const data = JSON.stringify(customData);
    dataTransfer.items.add(data, CUSTOM_DRAG_TYPE);
  }
}

export function getAllowedOperations(e: DragEvent) {
  if (!e.dataTransfer) return DROP_OPERATION.none;

  const allowedOperations = EFFECT_ALLOWED_TO_BITS[e.dataTransfer.effectAllowed] ?? DROP_OPERATION.none;

  let allowedModifiers: number = DROP_OPERATION.none;
  if (isMac()) {
    if (e.altKey) {
      allowedModifiers |= DROP_OPERATION.copy;
    }

    // Chrome and Safari both use the Control key for link, even though Finder uses Command + Option.
    // iPadOS doesn't support link operations and will not fire the drop event at all if dropEffect is set to link.
    // https://bugs.webkit.org/show_bug.cgi?id=244701
    if (e.ctrlKey && !isIPad()) {
      allowedModifiers |= DROP_OPERATION.link;
    }

    if (e.metaKey) {
      allowedModifiers |= DROP_OPERATION.move;
    }
  } else {
    if (e.altKey) {
      allowedModifiers |= DROP_OPERATION.link;
    }

    if (e.shiftKey) {
      allowedModifiers |= DROP_OPERATION.move;
    }

    if (e.ctrlKey) {
      allowedModifiers |= DROP_OPERATION.copy;
    }
  }

  if (allowedModifiers) {
    return allowedOperations & allowedModifiers;
  }

  return allowedOperations;
}

export function readFromDataTransfer(dataTransfer: DataTransfer) {
  const items: DropItem[] = [];

  // If our custom drag type is available, use that. This is a JSON serialized
  // representation of all items in the drag, set when there are multiple items
  // of the same type, or an individual item has multiple representations.
  let hasCustomType = false;
  if (dataTransfer.types.includes(CUSTOM_DRAG_TYPE)) {
    try {
      const data = dataTransfer.getData(CUSTOM_DRAG_TYPE);
      const parsed = JSON.parse(data);

      for (const item of parsed) {
        items.push({
          kind: "text",
          types: new Set(Object.keys(item)),
          getText: (type) => Promise.resolve(item[type]),
        });
      }

      hasCustomType = true;
    } catch {} // ignore
  }

  // Otherwise, map native drag items to items of a single representation.
  if (!hasCustomType) {
    const stringItems = new Map();
    for (const item of dataTransfer.items) {
      if (item.kind === "string") {
        // The data for all formats must be read here because the data transfer gets
        // cleared out after the event handler finishes. If the item has an empty string
        // as a type, the mime type is unknown. Map to a generic mime type instead.
        stringItems.set(item.type || GENERIC_TYPE, dataTransfer.getData(item.type));
      } else if (item.kind === "file") {
        // Despite the name, webkitGetAsEntry is also implemented in Firefox and Edge.
        // In the future, we may use getAsFileSystemHandle instead, but that's currently
        // only implemented in Chrome.
        if (item && typeof item.webkitGetAsEntry === "function") {
          const entry: FileSystemEntry | null = item.webkitGetAsEntry();

          if (!entry) {
            // For some reason, Firefox includes an item with type image/png when copy
            // and pasting any file or directory (no matter the type), but returns `null` for both
            // item.getAsFile() and item.webkitGetAsEntry(). Safari works as expected. Ignore this
            // item if this happens. See https://bugzilla.mozilla.org/show_bug.cgi?id=1699743.
            // This was recently fixed in Chrome Canary: https://bugs.chromium.org/p/chromium/issues/detail?id=1175483.
            continue;
          }

          if (entry.isFile) {
            const file = item.getAsFile();
            if (file) {
              items.push(createFileItem(file));
            }
          } else if (entry.isDirectory) {
            items.push(createDirectoryItem(entry));
          }
        } else {
          const file = item.getAsFile();
          if (file) {
            items.push(createFileItem(file));
          }
          // Assume it's a file.
        }
      }
    }

    // All string items are different representations of the same item. There's no way to have
    // multiple string items at once in the current DataTransfer API.
    if (stringItems.size > 0) {
      items.push({
        kind: "text",
        types: new Set(stringItems.keys()),
        getText: (type) => Promise.resolve(stringItems.get(type)),
      });
    }
  }

  return items;
}

function createFileItem(file: File): FileDropItem {
  return {
    kind: "file",
    type: file.type || GENERIC_TYPE,
    name: file.name,
    getText: () => file.text(),
    getFile: () => Promise.resolve(file),
  };
}

function createDirectoryItem(entry: FileSystemEntry): DirectoryDropItem {
  return {
    kind: "directory",
    name: entry.name,
    getEntries: () => getEntries(entry as FileSystemDirectoryEntry),
  };
}

async function* getEntries(
  item: FileSystemDirectoryEntry
): AsyncIterable<FileDropItem | DirectoryDropItem> {
  const reader = item.createReader();

  // We must call readEntries repeatedly because there may be a limit to the
  // number of entries that are returned at once.
  let entries: FileSystemEntry[];
  do {
    // each readEntries call continues where the previous one stopped, so they cannot run in parallel
    // oxlint-disable-next-line no-await-in-loop
    entries = await new Promise((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });

    for (const entry of entries) {
      if (entry.isFile) {
        // entries are yielded one by one as the consumer asks for them
        // oxlint-disable-next-line no-await-in-loop
        const file = await getEntryFile(entry as FileSystemFileEntry);
        yield createFileItem(file);
      } else if (entry.isDirectory) {
        yield createDirectoryItem(entry);
      }
    }
  } while (entries.length > 0);
}

function getEntryFile(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

type NavigatorWithUserAgentData = Navigator & { userAgentData?: { platform: string } };

function testPlatform(re: RegExp) {
  if (typeof navigator === "undefined") {
    return false;
  }

  const { userAgentData, platform } = navigator as NavigatorWithUserAgentData;
  return re.test(userAgentData?.platform || platform);
}

function isMac() {
  return testPlatform(/^Mac/i);
}

function isIPad() {
  return (
    testPlatform(/^iPad/i) ||
    // iPadOS 13 lies and says it's a Mac, but we can distinguish by detecting touch support.
    (isMac() && navigator.maxTouchPoints > 1)
  );
}

/** The pointer position of a drag event, as the `x`/`y` of the events passed to handlers. */
export function pointOf(e: MouseEvent) {
  return { x: e.clientX, y: e.clientY };
}

export function stopEvent(e: Event) {
  e.preventDefault();
  e.stopPropagation();
}

export function allowedOperationsToArray(allowedOperationsBits: number): DropOperation[] {
  const allowedOperations: DropOperation[] = [];
  if (allowedOperationsBits & DROP_OPERATION.move) {
    allowedOperations.push("move");
  }

  if (allowedOperationsBits & DROP_OPERATION.copy) {
    allowedOperations.push("copy");
  }

  if (allowedOperationsBits & DROP_OPERATION.link) {
    allowedOperations.push("link");
  }

  return allowedOperations;
}

/** Returns the operation if it is one of the allowed ones, otherwise `cancel`. */
export function getDropOperation(allowedOperations: number, operation: DropOperation): DropOperation {
  return allowedOperations & DROP_OPERATION_BITS[operation] ? operation : "cancel";
}

/** Bit set of the operations, or every operation when no list is given. */
export function operationsToBits(operations: DropOperation[] | undefined): number {
  if (!operations) {
    return DROP_OPERATION.all;
  }

  return operations.reduce<number>((bits, operation) => bits | DROP_OPERATION_BITS[operation], DROP_OPERATION.none);
}

/** A dragged item as a pointer drag drops it: what a native drop would read from the data transfer. */
export function toTextDropItem(item: DragItem): TextDropItem {
  return {
    kind: "text",
    types: new Set(Object.keys(item)),
    getText: (type) => Promise.resolve(item[type] ?? ""),
  };
}

let fallbackImage: HTMLImageElement | null = null;

// The image is created ahead of the first drag (see registerRootElement) so it is loaded by the
// time setDragImage is called: Chrome would show the default drag ghost, Safari cancels the drag.
export function getFallbackImage() {
  if (!fallbackImage) {
    fallbackImage = new Image();
    fallbackImage.src =
      "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  }

  return fallbackImage;
}

/** Whether the node is still attached to a document (including shadow trees and iframes). */
export function isNodeInDocument(node: Node | null | undefined): boolean {
  return Boolean(node?.isConnected);
}
