import { act, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TextDropItem } from "@weekwise/dnd";

import Calendar from "../src/Calendar";
import { createDragAndDropApi, WEEKWISE_EVENT_TYPE, type ExternalDrop } from "../src";

import { firePointer, getDragSource, renderWithLocalization } from "./test-utils";

type Item = { id: string; title: string; start: Date; end: Date };

// Wednesday 15 May 2024, 10:00. Week (Mon start) = 13…19 May.
const NOW = new Date(2024, 4, 15, 10, 0);
const ITEMS: Item[] = [{ id: "b", title: "Review", start: new Date(2024, 4, 16, 14), end: new Date(2024, 4, 16, 15) }];
const TASK = "application/x-task";

type Store = ReturnType<typeof createDragAndDropApi>;

function renderCalendar(props: Partial<Parameters<typeof Calendar<Item>>[0]> = {}) {
  return renderWithLocalization(
    <Calendar<Item>
      view="week"
      defaultViewValue={NOW}
      items={ITEMS}
      eventKeyResolver={(item) => item.id}
      eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
      renderEvent={(item) => <span>{item.title}</span>}
      {...props}
    />
  );
}

// jsdom has no layout: a day of the week is a 100px wide column from the top of the page. An hour
// row is 44px there, so a minute is 44/60px.
const y = (minutes: number) => (minutes * 44) / 60;
function mockLayout() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
    const column = Number(this.id);
    if (this.id !== "" && column >= 0 && column <= 6) return rect(column * 100, 0, 100, 1440);
    return rect(0, 0, 700, 1440);
  });
}

/** The column of a day of the week, by its number: 5 is Friday. */
function dayColumn(container: HTMLElement, day: number) {
  const element = container.querySelector<HTMLElement>(`[id="${day}"]`);
  if (!element) throw new Error(`No column of day ${day}`);
  return element;
}

/** A task of the page, a drag source of `store`; `extra` items go with it. */
function task(store: Store, id: string, extra: Record<string, string> = {}) {
  const element = document.createElement("div");
  document.body.append(element);
  store.getState().registerDragSource(element, {
    getItems: () => [{ [TASK]: id, ...extra }],
    getAllowedDropOperations: () => ["copy"],
  });
  return element;
}

/** A drag's data as the browser hands it over from another app: its types and their strings. */
function dataTransfer(data: Record<string, string>) {
  return {
    types: Object.keys(data),
    items: Object.keys(data).map((type) => ({ kind: "string", type })),
    getData: (type: string) => data[type] ?? "",
    effectAllowed: "copy",
    dropEffect: "none",
  };
}

/** A drag of files from another app, as the browser hands it over. */
function filesTransfer(files: File[]) {
  return {
    types: ["Files"],
    items: files.map((file) => ({ kind: "file", type: file.type, getAsFile: () => file })),
    getData: () => "",
    effectAllowed: "copy",
    dropEffect: "none",
  };
}

/** A native drag from another app over `target`, dropped there; the last dragover is returned. */
function nativeDrop(target: Element, transfer: ReturnType<typeof dataTransfer | typeof filesTransfer>) {
  let over: Event | undefined;
  for (const type of ["dragenter", "dragover", "drop"]) {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: transfer });
    target.dispatchEvent(event);
    if (type === "dragover") over = event;
  }
  return over;
}

/** A pointer drag from `source` to (x, y) over `target`, dropped there. */
async function drag(source: Element, target: Element, x: number, y: number) {
  await act(async () => {
    firePointer(source, "pointerdown", 2000, 2000);
    firePointer(target, "pointermove", x, y);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await act(async () => {
    firePointer(target, "pointerup", x, y);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function getDayCell(container: HTMLElement, day: number) {
  for (const element of container.querySelectorAll<HTMLElement>('[class*="dayNumber"]')) {
    if (element.textContent?.trim() === String(day) && element.parentElement) return element.parentElement;
  }
  throw new Error(`No cell of day ${day}`);
}

const textOf = (drop: ExternalDrop, type: string) => (drop.items[0] as TextDropItem).getText(type);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  mockLayout();
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("drops from elsewhere", () => {
  it("makes a task of the page dropped on the timeline an hour from the step under the pointer", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    const { container } = renderCalendar({
      dragAndDrop: store,
      acceptExternalDrop: (types) => types.has(TASK),
      onExternalDrop,
    });
    const friday = dayColumn(container, 5);

    await act(async () => {
      firePointer(task(store, "t1"), "pointerdown", 2000, 2000);
      firePointer(friday, "pointermove", 550, y(10 * 60 + 5));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    // where it would go
    expect(friday.querySelector('[class*="spotlight"]')).not.toBeNull();
    // the calendar's drag overlay is for its own events: a task has none
    expect(document.querySelector('[class*="root_isDragging"]')).toBeNull();

    await act(async () => {
      firePointer(friday, "pointerup", 550, y(10 * 60 + 5));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onExternalDrop).toHaveBeenCalledTimes(1);
    const [drop] = onExternalDrop.mock.calls[0] as [ExternalDrop];
    expect(drop).toMatchObject({ start: new Date(2024, 4, 17, 10), end: new Date(2024, 4, 17, 11), allDay: false });
    expect(await textOf(drop, TASK)).toBe("t1");
    expect(friday.querySelector('[class*="spotlight"]')).toBeNull();
  });

  it("shows a drag from elsewhere over the row of all-day events on the day under the pointer", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    const { container } = renderCalendar({
      dragAndDrop: store,
      eventAllDayResolver: () => false,
      acceptExternalDrop: () => true,
      onExternalDrop,
    });
    const cells = container.querySelectorAll<HTMLElement>('[class*="allDayCell"]');
    const draft = () => container.querySelector<HTMLElement>('[class*="allDayDraft"]')?.style.gridColumn;

    await act(async () => {
      firePointer(task(store, "t1"), "pointerdown", 2000, 2000);
      firePointer(cells[0], "pointermove", 50, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(draft()).toBe("2 / span 1");

    // on to Wednesday: the draft follows
    await act(async () => {
      firePointer(cells[2], "pointermove", 250, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(draft()).toBe("4 / span 1");

    await act(async () => {
      firePointer(cells[2], "pointerup", 250, 10);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(onExternalDrop).toHaveBeenCalledWith(
      expect.objectContaining({ start: new Date(2024, 4, 15), end: new Date(2024, 4, 16), allDay: true })
    );
    expect(draft()).toBeUndefined();
  });

  it("refuses an all-day event of another calendar over a disabled day of the row", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    const { container } = renderCalendar({
      dragAndDrop: store,
      eventAllDayResolver: () => false,
      acceptExternalDrop: () => true,
      onExternalDrop,
      getIsDayDisabled: (day) => day.getDate() === 15,
    });
    const cells = container.querySelectorAll<HTMLElement>('[class*="allDayCell"]');
    // three days, Tuesday to Thursday, over the disabled Wednesday
    const offsite = JSON.stringify({
      key: "o",
      start: +new Date(2024, 4, 14),
      end: +new Date(2024, 4, 17),
      allDay: true,
    });
    const source = task(store, "t1", { [WEEKWISE_EVENT_TYPE]: offsite });
    const dropAt = async (cell: HTMLElement, x: number) => {
      await act(async () => {
        firePointer(source, "pointerdown", 2000, 2000);
        firePointer(cell, "pointermove", x, 10);
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      const draft = container.querySelector('[class*="allDayDraft"]');
      await act(async () => {
        firePointer(cell, "pointerup", x, 10);
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      return draft;
    };

    expect(await dropAt(cells[1], 150)).toBeNull();
    expect(onExternalDrop).not.toHaveBeenCalled();

    // from Thursday it covers no disabled day
    expect(await dropAt(cells[3], 350)).not.toBeNull();
    expect(onExternalDrop).toHaveBeenCalledWith(
      expect.objectContaining({ start: new Date(2024, 4, 16), end: new Date(2024, 4, 19), allDay: true })
    );
  });

  it("lasts externalDropDuration", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    const { container } = renderCalendar({
      dragAndDrop: store,
      acceptExternalDrop: () => true,
      onExternalDrop,
      externalDropDuration: 30,
    });

    await drag(task(store, "t1"), dayColumn(container, 2), 150, y(9 * 60 + 5));

    expect(onExternalDrop).toHaveBeenCalledWith(
      expect.objectContaining({ start: new Date(2024, 4, 14, 9), end: new Date(2024, 4, 14, 9, 30) })
    );
  });

  it("takes text from another app on a day of the month as an all-day event", async () => {
    const onExternalDrop = vi.fn();
    const { container } = renderCalendar({
      view: "month",
      acceptExternalDrop: (types) => types.has("text/plain"),
      onExternalDrop,
    });

    await act(async () => {
      nativeDrop(getDayCell(container, 16), dataTransfer({ "text/plain": "Call Bob" }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onExternalDrop).toHaveBeenCalledTimes(1);
    const [drop] = onExternalDrop.mock.calls[0] as [ExternalDrop];
    expect(drop).toMatchObject({ start: new Date(2024, 4, 16), end: new Date(2024, 4, 17), allDay: true });
    expect(await textOf(drop, "text/plain")).toBe("Call Bob");
  });

  it("hands a file from another app to onExternalDrop", async () => {
    const onExternalDrop = vi.fn();
    const { container } = renderCalendar({
      view: "month",
      acceptExternalDrop: (types) => types.has("text/calendar"),
      onExternalDrop,
    });
    const ics = new File(["BEGIN:VCALENDAR"], "team.ics", { type: "text/calendar" });

    await act(async () => {
      nativeDrop(getDayCell(container, 16), filesTransfer([ics]));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onExternalDrop).toHaveBeenCalledTimes(1);
    const [{ items, start, allDay }] = onExternalDrop.mock.calls[0] as [ExternalDrop];
    expect([start, allDay]).toEqual([new Date(2024, 4, 16), true]);
    const [item] = items;
    if (item?.kind !== "file") throw new Error("Not a file");
    expect([item.type, item.name]).toEqual(["text/calendar", "team.ics"]);
    expect(await item.getFile()).toBe(ics);
  });

  it("lets a drag from another app through the month's bars to the days while it is over them", async () => {
    const { container } = renderCalendar({
      view: "month",
      acceptExternalDrop: (types) => types.has("text/plain"),
      onExternalDrop: () => {},
      renderExternalDrop: () => "Call Bob",
      getIsDayDisabled: (day) => day.getDate() === 14,
    });
    const fire = (day: number, ...types: string[]) =>
      act(async () => {
        for (const type of types) {
          const event = new MouseEvent(type, { bubbles: true, cancelable: true });
          Object.defineProperty(event, "dataTransfer", { value: dataTransfer({ "text/plain": "Call Bob" }) });
          getDayCell(container, day).dispatchEvent(event);
        }
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    const letsThrough = () => container.querySelector('[class*="root_isDragging"]') !== null;

    // the 16th takes it, the 14th refuses it: both draw it, and the bar must not take the pointer
    for (const day of [16, 14]) {
      await fire(day, "dragenter", "dragover");
      expect(container.textContent).toContain("Call Bob");
      expect(letsThrough()).toBe(true);
      await fire(day, "dragleave");
      expect(container.textContent).not.toContain("Call Bob");
      expect(letsThrough()).toBe(false);
    }
  });

  it("leaves a drag it does not accept to the page", async () => {
    const onExternalDrop = vi.fn();
    const { container } = renderCalendar({
      view: "month",
      acceptExternalDrop: (types) => types.has(TASK),
      onExternalDrop,
    });

    let over: Event | undefined;
    await act(async () => {
      over = nativeDrop(getDayCell(container, 16), dataTransfer({ "text/plain": "Call Bob" }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onExternalDrop).not.toHaveBeenCalled();
    expect(over?.defaultPrevented).toBe(false);
  });

  it("takes nothing without acceptExternalDrop", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    const { container } = renderCalendar({ dragAndDrop: store, onExternalDrop });

    await drag(task(store, "t1"), dayColumn(container, 5), 550, y(10 * 60 + 5));

    expect(onExternalDrop).not.toHaveBeenCalled();
  });
});

describe("events dragged out", () => {
  it("carries the event to a drop target of the page", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onEventChange = vi.fn();
    const { container } = renderCalendar({ dragAndDrop: store, onEventChange });
    const target = document.createElement("div");
    document.body.append(target);
    const onDrop = vi.fn();
    store.getState().registerDropTarget(target, {
      data: {},
      getDropOperation: (types) => (types.has(WEEKWISE_EVENT_TYPE) ? "move" : "cancel"),
      onDrop,
    });

    const event = getDragSource(container, "Review");
    await act(async () => {
      firePointer(event, "pointerdown", 350, y(14 * 60 + 20));
      firePointer(target, "pointermove", 2000, 2000);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      firePointer(target, "pointerup", 2000, 2000);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onDrop).toHaveBeenCalledTimes(1);
    const [{ items }] = onDrop.mock.calls[0] as [{ items: TextDropItem[] }];
    expect(JSON.parse(await items[0].getText(WEEKWISE_EVENT_TYPE))).toEqual({
      key: "b",
      start: new Date(2024, 4, 16, 14).getTime(),
      end: new Date(2024, 4, 16, 15).getTime(),
      allDay: false,
      // grabbed 20 minutes after its start
      grab: expect.closeTo(20),
    });
    expect(onEventChange).not.toHaveBeenCalled();
  });

  it("drops an event of one calendar on another sharing the store as a drop from elsewhere", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onEventChange = vi.fn();
    const onExternalDrop = vi.fn();
    const onOtherChange = vi.fn();
    const { container } = renderCalendar({ dragAndDrop: store, onEventChange });
    const { container: other } = renderCalendar({
      items: [],
      view: "month",
      dragAndDrop: store,
      acceptExternalDrop: (types) => types.has(WEEKWISE_EVENT_TYPE),
      onExternalDrop,
      onEventChange: onOtherChange,
    });

    const event = getDragSource(container, "Review");
    const cell = getDayCell(other, 20);
    await act(async () => {
      firePointer(event, "pointerdown", 350, 850);
      firePointer(cell, "pointermove", 2000, 2000);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      firePointer(cell, "pointerup", 2000, 2000);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onExternalDrop).toHaveBeenCalledTimes(1);
    const [drop] = onExternalDrop.mock.calls[0] as [ExternalDrop];
    // on a day of the month it keeps its time and length, as a move in the month view does
    expect(drop).toMatchObject({ start: new Date(2024, 4, 20, 14), end: new Date(2024, 4, 20, 15), allDay: false });
    expect(JSON.parse(await textOf(drop, WEEKWISE_EVENT_TYPE))).toMatchObject({ key: "b" });
    expect(onEventChange).not.toHaveBeenCalled();
    expect(onOtherChange).not.toHaveBeenCalled();
  });

  it("draws an event of another calendar over a day of the month by renderExternalDrop", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const hhmm = (date: Date) => date.toTimeString().slice(0, 5);
    const { container } = renderCalendar({ dragAndDrop: store });
    const { container: other } = renderCalendar({
      items: [],
      view: "month",
      dragAndDrop: store,
      acceptExternalDrop: (types) => types.has(WEEKWISE_EVENT_TYPE),
      onExternalDrop: () => {},
      renderExternalDrop: (drag, view, { preview }) =>
        drag.event && preview ? (
          <span>{`${view} #${drag.event.key} ${preview.start.getDate()} ${hhmm(preview.start)}-${hhmm(preview.end)}`}</span>
        ) : null,
    });

    const event = getDragSource(container, "Review");
    const cell = getDayCell(other, 20);
    await act(async () => {
      firePointer(event, "pointerdown", 350, 850);
      firePointer(cell, "pointermove", 2000, 2000);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(other.textContent).toContain("month #b 20 14:00-15:00");

    await act(async () => {
      firePointer(cell, "pointerup", 2000, 2000);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(other.textContent).not.toContain("month #b");
  });

  it("draws blocked and refuses an event of another calendar on a day of the month when a day it reaches is disabled", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    // Thursday 22:00 to Friday 02:00
    const night = { id: "n", title: "Deploy", start: new Date(2024, 4, 16, 22), end: new Date(2024, 4, 17, 2) };
    const { container } = renderCalendar({ dragAndDrop: store, items: [night] });
    const { container: other } = renderCalendar({
      items: [],
      view: "month",
      dragAndDrop: store,
      acceptExternalDrop: (types) => types.has(WEEKWISE_EVENT_TYPE),
      onExternalDrop,
      getIsDayDisabled: (day) => day.getDate() === 21,
      renderExternalDrop: (drag) => (drag.event ? <span>drawn</span> : null),
    });

    // over 20 May it would reach the disabled 21 May
    const cell = getDayCell(other, 20);
    await act(async () => {
      firePointer(getDragSource(container, "Deploy"), "pointerdown", 350, 1000);
      firePointer(cell, "pointermove", 2000, 2000);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    // drawn where it would land, blocked
    const drawn = [...other.querySelectorAll("[aria-hidden=true]")].filter((bar) => bar.textContent === "drawn");
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.every((bar) => bar.className.includes("isBlocked"))).toBe(true);
    await act(async () => {
      firePointer(cell, "pointerup", 2000, 2000);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(onExternalDrop).not.toHaveBeenCalled();
    expect(other.textContent).not.toContain("drawn");
  });

  it("keeps the length of an event of another calendar dropped on the timeline, and where it was grabbed", async () => {
    const store = createDragAndDropApi({ input: "pointer" });
    const onExternalDrop = vi.fn();
    const long: Item = {
      id: "l",
      title: "Workshop",
      start: new Date(2024, 4, 16, 9),
      end: new Date(2024, 4, 16, 10, 30),
    };
    const { container } = renderCalendar({ dragAndDrop: store, items: [long] });
    const { container: other } = renderCalendar({
      items: [],
      dragAndDrop: store,
      acceptExternalDrop: (types) => types.has(WEEKWISE_EVENT_TYPE),
      onExternalDrop,
    });
    const tuesday = dayColumn(other, 2);

    await act(async () => {
      // grabbed an hour after its start: that point stays under the pointer
      firePointer(getDragSource(container, "Workshop"), "pointerdown", 350, y(10 * 60));
      firePointer(tuesday, "pointermove", 150, y(14 * 60 + 5));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const spotlight = tuesday.querySelector<HTMLElement>('[class*="spotlight"]');
    expect(spotlight?.style.height).toBe(`${y(90)}px`);

    await act(async () => {
      firePointer(tuesday, "pointerup", 150, y(14 * 60 + 5));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(onExternalDrop).toHaveBeenCalledWith(
      expect.objectContaining({ start: new Date(2024, 4, 14, 13), end: new Date(2024, 4, 14, 14, 30), allDay: false })
    );
  });

  describe("an event of another calendar across midnight", () => {
    // Thursday 22:00 to Friday 02:00
    const night: Item = { id: "n", title: "Deploy", start: new Date(2024, 4, 16, 22), end: new Date(2024, 4, 17, 2) };

    /** Drags the event over the other calendar's day `day` (its column number) at `minute`. */
    async function dragOver(props: Partial<Parameters<typeof Calendar<Item>>[0]>, day: number, minute: number) {
      const store = createDragAndDropApi({ input: "pointer" });
      const onExternalDrop = vi.fn();
      // the columns sit by their number, Sunday (0) first
      const x = day * 100 + 50;
      const { container } = renderCalendar({ dragAndDrop: store, items: [night] });
      const { container: other } = renderCalendar({
        items: [],
        dragAndDrop: store,
        acceptExternalDrop: (types) => types.has(WEEKWISE_EVENT_TYPE),
        onExternalDrop,
        ...props,
      });
      await act(async () => {
        // grabbed at its start, on Thursday
        firePointer(getDragSource(container, "Deploy"), "pointerdown", 450, y(22 * 60));
        firePointer(dayColumn(other, day), "pointermove", x, y(minute));
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      const drop = async () => {
        await act(async () => {
          firePointer(dayColumn(other, day), "pointerup", x, y(minute));
          await new Promise((resolve) => setTimeout(resolve, 0));
        });
      };
      return { other, onExternalDrop, drop };
    }

    const spotOf = (column: HTMLElement) => {
      const spot = column.querySelector<HTMLElement>('[class*="spotlight"]');
      return spot && [spot.style.top, spot.style.height];
    };

    it("lands whole, in every day it reaches", async () => {
      // at 23:00 on Saturday
      const { other, onExternalDrop, drop } = await dragOver({}, 6, 23 * 60);
      expect(spotOf(dayColumn(other, 6))).toEqual([`${y(23 * 60)}px`, `${y(60)}px`]);
      expect(spotOf(dayColumn(other, 0))).toEqual(["0px", `${y(180)}px`]);

      await drop();
      expect(onExternalDrop).toHaveBeenCalledWith(
        expect.objectContaining({ start: new Date(2024, 4, 18, 23), end: new Date(2024, 4, 19, 3), allDay: false })
      );
    });

    it("is drawn by renderExternalDrop in every day it reaches, with the time it would have", async () => {
      const hhmm = (date: Date) => date.toTimeString().slice(0, 5);
      const { other } = await dragOver(
        {
          renderExternalDrop: (drag, _view, { preview }) =>
            drag.event && preview ? (
              <span>{`#${drag.event.key} ${hhmm(preview.start)}-${hhmm(preview.end)}`}</span>
            ) : null,
        },
        6,
        23 * 60
      );
      const texts = (day: number) =>
        [...dayColumn(other, day).querySelectorAll<HTMLElement>('[class*="root_isPreview"]')].map(
          (part) => part.textContent
        );
      expect(texts(6)).toEqual(["#n 23:00-03:00"]);
      expect(texts(0)).toEqual(["#n 23:00-03:00"]);
      expect(other.querySelector('[class*="spotlight"]')).toBeNull();
    });

    it("is refused where a time frame leaves out the hours it passes", async () => {
      const { other, onExternalDrop, drop } = await dragOver({ timeFrame: { hourMin: 8, hourMax: 20 } }, 6, 18 * 60);
      expect(other.querySelector('[class*="spotlight"]')).toBeNull();

      await drop();
      expect(onExternalDrop).not.toHaveBeenCalled();
    });

    it("is refused by a calendar that keeps events within a day", async () => {
      const { other, onExternalDrop, drop } = await dragOver({ allowAcrossMidnight: false }, 6, 23 * 60);
      expect(other.querySelector('[class*="spotlight"]')).toBeNull();

      await drop();
      expect(onExternalDrop).not.toHaveBeenCalled();
    });
  });
});
