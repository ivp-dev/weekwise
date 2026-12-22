import { act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";

import { renderWithLocalization } from "./test-utils";

const nowLine = () => document.querySelector<HTMLElement>("[data-now]");

describe("now line", () => {
  afterEach(() => vi.useRealTimers());

  it("shows the current time on today's column", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2024, 4, 15, 10, 0));
    renderWithLocalization(<Calendar renderEvent={() => null} />);
    expect(nowLine()?.dataset.now).toBe("10:00");
  });

  it("is hidden when the current time is outside the rendered hours", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2024, 4, 15, 22, 0));
    renderWithLocalization(
      <Calendar
        timeFrame={{ hourMin: 8, hourMax: 20 }}
        views={{ week: { hideMinMaxTime: true } }}
        renderEvent={() => null}
      />
    );
    expect(nowLine()).toBeNull();
  });

  it("moves to the next day at midnight", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 4, 15, 23, 59, 30));
    renderWithLocalization(<Calendar renderEvent={() => null} />);
    const todayHeader = () => document.querySelector("[data-is-today] span")?.textContent;
    expect(todayHeader()).toBe("15");

    act(() => {
      vi.advanceTimersByTime(2 * 60_000);
    });
    expect(todayHeader()).toBe("16");
    expect(nowLine()?.dataset.now).toBe("00:01");
  });
});
