/**
 * The calendar view of `show_calendar`, running in the host's sandboxed iframe. It renders the
 * events and proposals with @weekwise/dom and sends the time the user confirms to the
 * conversation as their message.
 */
import { App } from "@modelcontextprotocol/ext-apps";
import { LuxonAdapter } from "@weekwise/adapter-luxon";
import { formatTimelineRange } from "@weekwise/core";
import { createCalendar, type CalendarInstance } from "@weekwise/dom";

import { formatChoiceMessage, type CalendarViewData } from "./data";
import "@weekwise/dom/styles.css";
import "./view.css";

interface Item {
  id: string;
  /** Busy time is shown but cannot be moved; candidates are what the user picks from. */
  kind: "busy" | "candidate";
  title: string;
  start: Date;
  end: Date;
}

function getRoot(): HTMLElement {
  const node = document.getElementById("app");
  if (!node) throw new Error("The view needs an element with the id app.");
  return node;
}

const root = getRoot();

const app = new App({ name: "weekwise calendar", version: "1.0.0" });

let calendar: CalendarInstance<Item> | undefined;

app.ontoolresult = (result) => {
  if (result.isError || !result.structuredContent) return;
  render(result.structuredContent as unknown as CalendarViewData);
};

// an IIFE bundle: no top-level await
app.connect().catch((error: unknown) => console.error("weekwise calendar: cannot connect to the host", error));

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = ""
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function render(data: CalendarViewData): void {
  calendar?.destroy();
  root.replaceChildren();

  // the shown zone, not the viewer's: the agent gets its times back in the zone it sent
  const adapter = new LuxonAdapter({ timeZone: data.timeZone, locale: data.locale });

  let items: Item[] = [
    ...data.events.map((event): Item => ({
      id: event.id,
      kind: "busy",
      title: event.title,
      start: new Date(event.start),
      end: new Date(event.end),
    })),
    ...data.proposals.map((proposal): Item => ({
      id: proposal.id,
      kind: "candidate",
      title: "Proposed",
      start: new Date(proposal.start),
      end: new Date(proposal.end),
    })),
  ];
  let selectedId: string | undefined = data.proposals[0]?.id;
  let created = 0;
  let sent = false;

  const header = element("header", "wwa-header");
  if (data.title) header.append(element("h1", "wwa-title", data.title));
  header.append(
    element("p", "wwa-hint", `Drag, resize or double-click a proposed time, or draw your own. ${data.timeZone}`)
  );

  const stage = element("div", "wwa-calendar");
  const footer = element("footer", "wwa-footer");
  const choice = element("p", "wwa-choice");
  const confirm = element("button", "wwa-confirm", "Confirm");
  confirm.type = "button";
  footer.append(choice, confirm);
  root.append(header, stage, footer);

  const selected = () => items.find((item) => item.id === selectedId);
  const conflicts = (candidate: Item) =>
    items.filter((item) => item.kind === "busy" && item.start < candidate.end && candidate.start < item.end);

  const refresh = () => {
    calendar?.update({ items });
    const current = selected();
    if (!current) {
      choice.textContent = "Pick a time in the calendar.";
      confirm.disabled = true;
      return;
    }
    const overlap = conflicts(current);
    choice.textContent = formatTimelineRange(adapter, current.start, current.end);
    if (overlap.length > 0) {
      choice.append(element("span", "wwa-warning", ` · overlaps ${overlap.map((item) => item.title).join(", ")}`));
    }
    confirm.disabled = sent;
  };

  calendar = createCalendar<Item>(stage, {
    adapter,
    items,
    eventKeyResolver: (item) => item.id,
    eventTimeFrameResolver: (item) => ({ start: item.start, end: item.end }),
    renderEvent: (item) => item.title,
    eventClassName: (item) =>
      item.kind === "busy" ? "wwa-busy" : item.id === selectedId ? "wwa-candidate wwa-selected" : "wwa-candidate",
    view: data.view,
    viewValue: adapter.parseISO(data.date),
    timeFrame: { hourMin: data.hours.from, hourMax: data.hours.to },
    scrollable: true,
    onEventChange: (item, start, end) => {
      // busy time is the user's real calendar: it stays where it is
      if (item.kind === "candidate" && !sent) {
        items = items.map((other) => (other.id === item.id ? { ...other, start, end } : other));
        selectedId = item.id;
      }
      refresh();
    },
    onEventCreate: (start, end) => {
      if (sent) return;
      created += 1;
      const id = `own-${created}`;
      items = [...items, { id, kind: "candidate", title: "Your time", start, end }];
      selectedId = id;
      refresh();
    },
    onEventEdit: (item) => {
      if (item.kind === "candidate" && !sent) selectedId = item.id;
      refresh();
    },
    onEventDelete: (item) => {
      if (item.kind !== "candidate" || sent) return;
      items = items.filter((other) => other.id !== item.id);
      if (selectedId === item.id) selectedId = items.find((other) => other.kind === "candidate")?.id;
      refresh();
    },
  });

  confirm.addEventListener("click", () => {
    const current = selected();
    if (!current || sent) return;
    sent = true;
    confirm.disabled = true;
    confirm.textContent = "Sent";
    const message = formatChoiceMessage(
      {
        label: formatTimelineRange(adapter, current.start, current.end),
        start: adapter.toISO(current.start),
        end: adapter.toISO(current.end),
      },
      data.timeZone
    );
    void app.sendMessage({ role: "user", content: [{ type: "text", text: message }] });
  });

  refresh();
}
