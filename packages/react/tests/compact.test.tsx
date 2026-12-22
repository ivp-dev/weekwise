import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";

import { renderWithLocalization } from "./test-utils";

const FIXED_DATE = new Date(2024, 4, 15); // Wednesday, May 15 2024

const items = [
  // Thursday: one in the morning, one in the evening
  { id: "standup", title: "Standup", start: new Date(2024, 4, 16, 9, 0), end: new Date(2024, 4, 16, 9, 30) },
  { id: "review", title: "Review", start: new Date(2024, 4, 16, 18, 0), end: new Date(2024, 4, 16, 19, 0) },
];

/** Lays every element out `width` pixels wide: the calendar's container decides its size. */
function mockWidth(width: number) {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    width,
    height: 600,
    right: width,
    bottom: 600,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
}

const viewportHeight = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[class*="root__viewport"]')?.style.height;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("compact layout", () => {
  it("is regular in a wide container", () => {
    mockWidth(1200);
    const { container } = renderWithLocalization(<Calendar defaultViewValue={FIXED_DATE} renderEvent={() => null} />);
    expect(container.firstElementChild?.hasAttribute("data-ww-size")).toBe(false);
    expect(viewportHeight(container)).toBe(`${24 * 60}px`);
  });

  it("has shorter hours in a compact container", () => {
    mockWidth(760);
    const { container } = renderWithLocalization(<Calendar defaultViewValue={FIXED_DATE} renderEvent={() => null} />);
    expect(container.firstElementChild?.getAttribute("data-ww-size")).toBe("compact");
    expect(viewportHeight(container)).toBe(`${24 * 44}px`);
  });

  it("picks the view from a list in a narrow container", () => {
    mockWidth(390);
    const onChangeView = vi.fn();
    const { container } = renderWithLocalization(
      <Calendar defaultViewValue={FIXED_DATE} onChangeView={onChangeView} renderEvent={() => null} />
    );
    expect(container.firstElementChild?.getAttribute("data-ww-size")).toBe("narrow");
    expect(viewportHeight(container)).toBe(`${24 * 40}px`);

    const toggle = screen.getByRole("button", { name: "View: Week" });
    expect(toggle).toHaveAttribute("aria-haspopup", "listbox");
    fireEvent.click(toggle);

    const list = screen.getByRole("listbox", { name: "View" });
    const options = within(list).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["Day", "Week", "Month", "Year", "Agenda"]);
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    expect(options[1]).toHaveFocus();

    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(options[2]).toHaveFocus();
    fireEvent.keyDown(list, { key: "Enter" });

    expect(onChangeView).toHaveBeenCalledWith("month");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("button", { name: "View: Month" })).toHaveFocus();
  });

  it("closes the view list with Escape and on a click outside", () => {
    mockWidth(390);
    renderWithLocalization(<Calendar defaultViewValue={FIXED_DATE} renderEvent={() => null} />);
    const toggle = screen.getByRole("button", { name: "View: Week" });

    fireEvent.click(toggle);
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(toggle).toHaveFocus();

    fireEvent.click(toggle);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});

describe("hidden events", () => {
  it("points to the events above and below the scrolled timeline", () => {
    mockWidth(1200);
    // 1px a minute: 10:00–13:00 in view
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(180);
    vi.spyOn(Element.prototype, "scrollTop", "get").mockReturnValue(600);

    const { container } = renderWithLocalization(
      <Calendar
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        scrollable
        renderEvent={(item) => item.title}
      />
    );
    const scroller = container.querySelector<HTMLElement>('[class*="root__main"] > [class*="root__body"]');
    const scrollTo = vi.fn();
    if (scroller) scroller.scrollTo = scrollTo;

    const above = screen.getByRole("button", { name: /^Earlier events: 1, / });
    expect(above).toHaveTextContent("09:00");
    expect(screen.getByRole("button", { name: "Later events: 1, 18:00" })).toHaveTextContent("18:00");

    act(() => above.click());
    expect(scrollTo).toHaveBeenCalledWith({ top: 9 * 60 - 8, behavior: "smooth" });
  });

  it("is absent from a timeline that is not scrollable", () => {
    mockWidth(1200);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(180);
    renderWithLocalization(
      <Calendar
        defaultViewValue={FIXED_DATE}
        items={items}
        eventTimeFrameResolver={(item) => ({ start: item.start, end: item.end })}
        eventKeyResolver={(item) => item.id}
        renderEvent={(item) => item.title}
      />
    );
    expect(screen.queryByRole("button", { name: /events:/ })).toBeNull();
  });
});
