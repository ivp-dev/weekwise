import { describe, expect, it } from "vitest";

import type { DirectoryDropItem } from "../src";
import { readFromDataTransfer } from "../src/utils";

/** A file entry of the Entries API, giving `file`. */
function fileEntry(file: File) {
  return {
    isFile: true,
    isDirectory: false,
    name: file.name,
    file: (resolve: (file: File) => void) => resolve(file),
  };
}

/** A directory entry whose reader hands out `batches`, then an empty one, as browsers do. */
function directoryEntry(name: string, batches: object[][]) {
  return {
    isFile: false,
    isDirectory: true,
    name,
    createReader: () => {
      let next = 0;
      return {
        readEntries: (resolve: (entries: object[]) => void) => resolve(batches[next++] ?? []),
      };
    },
  };
}

/** A drag's data carrying one directory, as the browser hands it over. */
function dataTransferOf(entry: object) {
  return {
    types: ["Files"],
    items: [{ kind: "file", type: "", webkitGetAsEntry: () => entry, getAsFile: () => null }],
    getData: () => "",
  } as unknown as DataTransfer;
}

/**
 * A drag's data carrying `files`, as the browser hands it over; without the Entries API
 * (`webkitGetAsEntry`) when `entries` is off.
 */
function filesTransfer(files: File[], { entries = true } = {}) {
  return {
    types: ["Files"],
    items: files.map((file) => ({
      kind: "file",
      type: file.type,
      getAsFile: () => file,
      ...(entries && { webkitGetAsEntry: () => fileEntry(file) }),
    })),
    getData: () => "",
  } as unknown as DataTransfer;
}

describe("dropped files", () => {
  it("gives each file with its type and name, read as text or as the file", async () => {
    const ics = new File(["BEGIN:VCALENDAR"], "team.ics", { type: "text/calendar" });
    const notes = new File(["hello"], "notes");

    const items = readFromDataTransfer(filesTransfer([ics, notes]));

    expect(items.map((item) => item.kind === "file" && [item.type, item.name])).toEqual([
      ["text/calendar", "team.ics"],
      // a file the browser gives no type: the generic one
      ["application/octet-stream", "notes"],
    ]);
    const [first] = items;
    if (first?.kind !== "file") throw new Error("Not a file");
    expect(await first.getText()).toBe("BEGIN:VCALENDAR");
    expect(await first.getFile()).toBe(ics);
  });

  it("gives the files of a browser without the Entries API", () => {
    const file = new File(["a"], "a.txt", { type: "text/plain" });

    const items = readFromDataTransfer(filesTransfer([file], { entries: false }));

    expect(items.map((item) => item.kind === "file" && item.name)).toEqual(["a.txt"]);
  });

  it("gives a file with no entry, as a page puts in a data transfer", () => {
    const file = new File(["a"], "a.ics", { type: "text/calendar" });
    const transfer = {
      types: ["Files"],
      items: [{ kind: "file", type: file.type, webkitGetAsEntry: () => null, getAsFile: () => file }],
      getData: () => "",
    } as unknown as DataTransfer;

    expect(readFromDataTransfer(transfer).map((item) => item.kind === "file" && item.name)).toEqual(["a.ics"]);
  });

  it("leaves out an item with neither an entry nor a file, as Firefox gives", () => {
    const transfer = {
      types: ["Files"],
      items: [{ kind: "file", type: "image/png", webkitGetAsEntry: () => null, getAsFile: () => null }],
      getData: () => "",
    } as unknown as DataTransfer;

    expect(readFromDataTransfer(transfer)).toEqual([]);
  });
});

async function namesOf(directory: DirectoryDropItem) {
  const names: string[] = [];
  for await (const item of directory.getEntries()) names.push(`${item.kind}:${item.name}`);
  return names;
}

describe("a dropped directory", () => {
  it("gives its entries of every batch, in order, files and directories", async () => {
    const nested = directoryEntry("nested", []);
    const other = { isFile: false, isDirectory: false, name: "link" };
    const entry = directoryEntry("docs", [
      [fileEntry(new File(["a"], "a.txt")), nested],
      [other],
      [fileEntry(new File(["b"], "b.txt"))],
    ]);

    const [item] = readFromDataTransfer(dataTransferOf(entry));
    expect(item?.kind).toBe("directory");

    // a batch of nothing it gives does not end the directory: only an empty batch does
    expect(await namesOf(item as DirectoryDropItem)).toEqual(["file:a.txt", "directory:nested", "file:b.txt"]);
  });

  it("leaves out a file that cannot be read, and gives the others of its batch", async () => {
    const gone = {
      isFile: true,
      isDirectory: false,
      name: "gone.txt",
      file: (_resolve: unknown, reject: (error: Error) => void) => reject(new Error("NotFoundError")),
    };
    const entry = directoryEntry("docs", [
      [fileEntry(new File(["a"], "a.txt")), gone, fileEntry(new File(["b"], "b.txt"))],
    ]);

    const [item] = readFromDataTransfer(dataTransferOf(entry));

    expect(await namesOf(item as DirectoryDropItem)).toEqual(["file:a.txt", "file:b.txt"]);
  });

  it("reads the files it gives", async () => {
    const entry = directoryEntry("docs", [[fileEntry(new File(["hello"], "a.txt", { type: "text/plain" }))]]);
    const [item] = readFromDataTransfer(dataTransferOf(entry));

    const files = [];
    for await (const file of (item as DirectoryDropItem).getEntries()) files.push(file);

    expect(files).toHaveLength(1);
    expect(files[0]?.kind === "file" && (await files[0].getText())).toBe("hello");
  });
});
