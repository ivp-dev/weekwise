import type { MonthBar } from "./calendar";
import { getTabbables } from "./popover";

/** Where an event's card is among the days shown: arrow keys move the focus by it. */
export interface EventSlot {
  /** Index of the first day the card is on. */
  first: number;
  /** Index of the last day the card is on. */
  last: number;
  /** Its place in a day, from the top. */
  order: number;
  /** Days in a row of the grid, in the month; 0 where the days are in one row; {@link LIST_ROW} in the agenda. */
  rowDays: number;
}

/** A card with its event: an event across midnight or across weeks has several. */
export interface EventCard extends EventSlot {
  key: string | undefined;
}

/** Holds the slot of a card, on its focusable element. */
export const EVENT_SLOT_ATTRIBUTE = "data-ww-slot";

// the row of all-day events is above every minute of the timeline, and far from them
const ALL_DAY_ORDER = -100_000;

/** `rowDays` of the agenda: the days are one list, from the first event to the last. */
const LIST_ROW = -1;

const formatSlot = (first: number, last: number, order: number, rowDays = 0) => [first, last, order, rowDays].join(" ");

/** The slot of an event's part on the timeline, by its start in minutes. */
export const getTimelineSlot = (dayIndex: number, start: number) => formatSlot(dayIndex, dayIndex, start);

/** The slot of a bar in the row of all-day events. */
export const getAllDaySlot = ({ column, span, lane }: Pick<MonthBar, "column" | "span" | "lane">) =>
  formatSlot(column, column + span - 1, ALL_DAY_ORDER + lane);

/** The slot of a bar in a week of the month whose first day is at `firstDayIndex` in the grid. */
export const getMonthSlot = (
  firstDayIndex: number,
  { column, span, lane }: Pick<MonthBar, "column" | "span" | "lane">,
  /** Days in a week: fewer with some hidden. */
  rowDays = 7
) => formatSlot(firstDayIndex + column, firstDayIndex + column + span - 1, lane, rowDays);

/** The slot of an event listed in the agenda: its place among those of the day at `dayIndex` of the period. */
export const getAgendaSlot = (dayIndex: number, order: number) => formatSlot(dayIndex, dayIndex, order, LIST_ROW);

export function parseEventSlot(value: string): EventSlot {
  const [first = 0, last = 0, order = 0, rowDays = 0] = value.split(" ").map(Number);
  return { first, last, order, rowDays };
}

/** The part of a `keydown` event the navigation reads. */
export interface NavigationKeyEvent {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}

/**
 * In a list, up and down go to the event beside, each day of a long one being a row of its own; left
 * and right to the first event of the closest day with some.
 */
function getListNavigation(
  cards: readonly EventCard[],
  index: number,
  key: string
): { index: number; day: number } | null {
  const { first } = cards[index];
  const list = cards
    .map((card, idx) => ({ index: idx, day: card.first, order: card.order }))
    .sort((a, b) => a.day - b.day || a.order - b.order);
  const place = list.findIndex((row) => row.index === index);
  const firstOf = (day: number | undefined) => list.find((row) => row.day === day);
  const rows: Partial<Record<string, (typeof list)[number]>> = {
    ArrowUp: list[place - 1],
    ArrowDown: list[place + 1],
    ArrowLeft: firstOf(list.findLast((row) => row.day < first)?.day),
    ArrowRight: list.find((row) => row.day > first),
  };
  const next = rows[key];
  return next ? { index: next.index, day: next.day } : null;
}

/**
 * The card an arrow key moves the focus to from `cards[index]`, and the day it is then on; null where
 * there is none. `day` tells which day of a card across several days the focus is on.
 *
 * Up and down go through the events of the day, then in the month on to the same day of other weeks,
 * and on the timeline through the events of the other days of an event across several; then between
 * the row of all-day events and the timeline, to the nearest day with one there. Left and right stay
 * in the row or on the timeline: they go to the nearest day another event starts on, to the one
 * closest in time. So every event can be reached, and a key goes to each once: neither to another
 * part of the same nor back to one before. The agenda is a list (see {@link getListNavigation}).
 */
export function getEventNavigation(
  cards: readonly EventCard[],
  index: number,
  day: number,
  e: NavigationKeyEvent
): { index: number; day: number } | null {
  const current = cards[index];
  if (!current || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return null;
  if (current.rowDays === LIST_ROW) return getListNavigation(cards, index, e.key);

  /** The cards of a day from the top; those that start together, as they are drawn. */
  const cardsOf = (date: number) =>
    cards
      .map((card, idx) => ({ card, idx }))
      .filter(({ card }) => isOnDay(card, date))
      .sort((a, b) => a.card.order - b.card.order);
  /** In the row above the timeline; the month has no such row. */
  const isAllDay = (card: EventCard) => card.order < 0;
  const isCurrent = (card: EventCard) => card === current || (card.key !== undefined && card.key === current.key);
  const lastDay = cards.reduce((last, card) => Math.max(last, card.last), 0);

  if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    const step = e.key === "ArrowUp" ? -1 : 1;
    /** The next card from the event's own one of a day; from the end of the day without one. */
    const goFrom = (date: number) => {
      const list = cardsOf(date);
      const from = list.findIndex(({ card }) => isCurrent(card));
      const next = list[from < 0 && step < 0 ? list.length - 1 : from + step];
      return next ? { index: next.idx, day: date } : null;
    };
    const days = current.rowDays || 1;
    for (let date = day; date >= 0 && date <= lastDay; date += step * days) {
      if (current.rowDays === 0 && !cards.some((card) => isCurrent(card) && isOnDay(card, date))) break;
      const next = goFrom(date);
      if (next) return next;
    }
    // over to the timeline, or up from it to the row of all-day events
    if (current.rowDays > 0 || isAllDay(current) !== step > 0) return null;
    const away = (card: EventCard) => Math.max(card.first - day, day - card.last, 0);
    const [closest] = cards
      .map((card, idx) => ({ card, idx }))
      .filter(({ card }) => isAllDay(card) !== isAllDay(current))
      .sort((a, b) => away(a.card) - away(b.card) || step * (a.card.order - b.card.order));
    return closest ? { index: closest.idx, day: Math.min(Math.max(day, closest.card.first), closest.card.last) } : null;
  }

  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    const step = e.key === "ArrowLeft" ? -1 : 1;
    /** Whether an event is first shown by this card, not by one of an earlier day. */
    const isStart = (card: EventCard) =>
      card.key === undefined || !cards.some((other) => other.key === card.key && other.first < card.first);
    // an event across several days is where it starts, by whichever of its parts
    const start = cards.find((card) => isCurrent(card) && isStart(card)) ?? current;
    const distance = (card: EventCard) => Math.abs(card.order - start.order);
    // the day it starts on is to the left as well, from a later one
    const from = step < 0 && day > start.first ? start.first : start.first + step;
    for (let date = from; date >= 0 && date <= lastDay; date += step) {
      // by the days they start on: over several days, two events would else take turns
      const [next] = cardsOf(date)
        .filter(
          ({ card }) => card.first === date && isStart(card) && !isCurrent(card) && isAllDay(card) === isAllDay(current)
        )
        .sort((a, b) => distance(a.card) - distance(b.card));
      if (next) return { index: next.idx, day: date };
    }
  }
  return null;
}

/**
 * Makes the events of a calendar one stop of the Tab key, with the arrow keys between them (see
 * {@link getEventNavigation}): of the cards in `root` with a slot, one has `tabindex="0"`, the last
 * focused or else the first. The cards are drawn focusable, each with `tabindex="0"`, and the rest
 * are taken out of the order here as they come.
 *
 * So are the controls the page draws inside the events: only those of the event Tab stops at are
 * stops after it. Tab would else go through a button of every event.
 *
 * When the event is deleted, the closest one takes its place, and its focus.
 */
export class EventNavigator {
  private _root: HTMLElement;
  private _observer: MutationObserver | null;
  /** The card Tab stops at, by its event and place: a calendar drawn anew has another element. */
  private _stop: { element: HTMLElement; key: string | undefined; day: number; slot: EventSlot } | null = null;
  private _hasEvent: (key: string) => boolean;
  /** The focus is in a card, or was in one that is gone. */
  private _hasFocus = false;
  /**
   * The user sees the focus there: they act by the keyboard, or pressed a card that had the ring.
   * A press of a button in a card focuses it too, but shows nothing, and there is nothing to keep.
   */
  private _isFocusSeen = true;

  /** Controls inside other cards, out of the order, with the `tabindex` they had. */
  private _skipped = new Map<Element, string | null>();

  /** `hasEvent`: whether the calendar still has the event of a `data-key`, on the days shown or not. */
  constructor(root: HTMLElement, hasEvent: (key: string) => boolean) {
    this._root = root;
    this._hasEvent = hasEvent;
    root.addEventListener("keydown", this._handleKeyDown);
    root.addEventListener("focusin", this._handleFocus);
    root.addEventListener("focusout", this._handleBlur);
    // before the calendar's and the page's own, which may stop them
    root.ownerDocument.addEventListener("keydown", this._handleAnyKeyDown, true);
    root.ownerDocument.addEventListener("pointerdown", this._handlePointerDown, true);
    this._observer = typeof MutationObserver === "undefined" ? null : new MutationObserver(() => this.update());
    this._observer?.observe(root, { childList: true, subtree: true });
  }

  /** Reads the cards as they are now. */
  update(): void {
    const cards = this._getCards();
    const stop = this._stop;
    let current = cards.find((card) => card === stop?.element);
    if (!current && stop) {
      const parts = cards.filter((card) => keyOf(card) === stop.key);
      current = parts.find((card) => isOnDay(slotOf(card), stop.day)) ?? parts[0];
    }
    const isDeleted = !current && stop?.key !== undefined && !this._hasEvent(stop.key);
    if (stop && isDeleted) current = findClosest(cards, stop.slot, stop.day);
    if (current && stop) {
      const slot = slotOf(current);
      const day = isOnDay(slot, stop.day) ? stop.day : slot.first;
      this._stop = { element: current, key: keyOf(current), day, slot };
    }
    if (!current) {
      this._stop = null;
      current = cards.reduce<HTMLElement | undefined>((first, card) => {
        return first && !isBefore(slotOf(card), slotOf(first)) ? first : card;
      }, undefined);
    }
    for (const card of cards) {
      const tabIndex = card === current ? 0 : -1;
      if (card.tabIndex !== tabIndex) card.tabIndex = tabIndex;
    }
    this._updateControls(cards, current);
    if (isDeleted) this._moveFocus(current);
  }

  /** To the card in the place of a deleted one, if the user saw the focus there and has not gone on to something else. */
  private _moveFocus(card: HTMLElement | undefined): void {
    const { activeElement, body } = this._root.ownerDocument;
    const isLost = this._hasFocus && this._isFocusSeen && (!activeElement || activeElement === body);
    this._hasFocus = false;
    if (isLost && card) focusCard(card);
  }

  disconnect(): void {
    this._observer?.disconnect();
    for (const control of this._skipped.keys()) this._restore(control);
    this._root.removeEventListener("keydown", this._handleKeyDown);
    this._root.removeEventListener("focusin", this._handleFocus);
    this._root.removeEventListener("focusout", this._handleBlur);
    this._root.ownerDocument.removeEventListener("keydown", this._handleAnyKeyDown, true);
    this._root.ownerDocument.removeEventListener("pointerdown", this._handlePointerDown, true);
  }

  private _updateControls(cards: HTMLElement[], current: HTMLElement | undefined): void {
    for (const control of this._skipped.keys()) {
      if (current?.contains(control) || !this._root.contains(control)) this._restore(control);
    }
    for (const card of cards) {
      if (card === current) continue;
      for (const control of getTabbables(card)) {
        if (!this._skipped.has(control)) this._skipped.set(control, control.getAttribute("tabindex"));
        control.tabIndex = -1;
      }
    }
  }

  private _restore(control: Element): void {
    const tabIndex = this._skipped.get(control) ?? null;
    this._skipped.delete(control);
    if (tabIndex === null) control.removeAttribute("tabindex");
    else control.setAttribute("tabindex", tabIndex);
  }

  private _getCards(): HTMLElement[] {
    return [...this._root.querySelectorAll<HTMLElement>(`[${EVENT_SLOT_ATTRIBUTE}]`)];
  }

  private _handleFocus = (e: FocusEvent): void => {
    // a control in a card, pressed by the pointer: Tab goes on from its card
    const element = (e.target as HTMLElement).closest<HTMLElement>(`[${EVENT_SLOT_ATTRIBUTE}]`);
    if (!element) return;
    this._hasFocus = true;
    if (element === this._stop?.element) return;
    const slot = slotOf(element);
    this._stop = { element, key: keyOf(element), day: slot.first, slot };
    this.update();
  };

  private _handleBlur = (e: FocusEvent): void => {
    const element = e.target as HTMLElement;
    // later: only then is it known whether the element lost the focus by leaving the page
    queueMicrotask(() => {
      if (!element.isConnected) return;
      const active = this._root.ownerDocument.activeElement;
      const card = active?.closest(`[${EVENT_SLOT_ATTRIBUTE}]`);
      this._hasFocus = card !== null && card !== undefined && this._root.contains(card);
    });
  };

  private _handleAnyKeyDown = (): void => {
    this._isFocusSeen = true;
  };

  private _handlePointerDown = (e: PointerEvent): void => {
    const card = (e.target as Element).closest?.(`[${EVENT_SLOT_ATTRIBUTE}]`);
    const { activeElement } = this._root.ownerDocument;
    this._isFocusSeen =
      !!card && !!activeElement && card.contains(activeElement) && activeElement.matches(":focus-visible");
  };

  private _handleKeyDown = (e: KeyboardEvent): void => {
    // keys pressed in a control inside a card are the control's
    const element = e.target as HTMLElement;
    if (e.defaultPrevented || !element.hasAttribute(EVENT_SLOT_ATTRIBUTE)) return;
    const cards = this._getCards();
    const slots = cards.map((card) => ({ ...slotOf(card), key: keyOf(card) }));
    const index = cards.indexOf(element);
    const slot = slotOf(element);
    // the event may have moved to other days since
    const day = this._stop && isOnDay(slot, this._stop.day) ? this._stop.day : slot.first;
    const next = getEventNavigation(slots, index, day, e);
    const card = next && cards[next.index];
    if (!card) return;
    // no scrolling by the arrow: the event is scrolled to
    e.preventDefault();
    this._stop = { element: card, key: keyOf(card), day: next.day, slot: slotOf(card) };
    this.update();
    focusCard(card);
  };
}

function focusCard(card: HTMLElement): void {
  // with the ring, also after a press of the pointer: the user saw the focus
  card.focus({ preventScroll: true, focusVisible: true });
  // jsdom has none
  card.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}

/** The card closest to where one was: on its day before other days, then by its place in the day. */
function findClosest(cards: HTMLElement[], from: EventSlot, day: number): HTMLElement | undefined {
  const distances = cards.map((card) => {
    const slot = slotOf(card);
    const days = isOnDay(slot, day) ? 0 : Math.min(Math.abs(slot.first - day), Math.abs(slot.last - day));
    return { card, days, order: Math.abs(slot.order - from.order) };
  });
  return distances.sort((a, b) => a.days - b.days || a.order - b.order)[0]?.card;
}

const slotOf = (card: HTMLElement) => parseEventSlot(card.getAttribute(EVENT_SLOT_ATTRIBUTE) ?? "");
const keyOf = (card: HTMLElement) => card.closest<HTMLElement>("[data-key]")?.dataset.key;
const isOnDay = (slot: EventSlot, day: number) => slot.first <= day && day <= slot.last;
const isBefore = (a: EventSlot, b: EventSlot) => (a.first === b.first ? a.order < b.order : a.first < b.first);
