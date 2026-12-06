import { act, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import Calendar from "../src/Calendar";

import { renderWithLocalization } from "./test-utils";

afterEach(() => vi.useRealTimers());

it("keeps today in view when switching week → month → week across months", () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 3, 10)); // Thu 3 Dec 2026, week starts Mon 30 Nov
  const onChangeViewValue = vi.fn();
  renderWithLocalization(<Calendar onChangeViewValue={onChangeViewValue} renderEvent={() => null} />);

  act(() => screen.getByRole("button", { name: "Month" }).click());
  expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2026, 11, 1), "month");
  expect(screen.getByRole("button", { name: "Choose date" }).textContent).toContain("December 2026");

  act(() => screen.getByRole("button", { name: "Week" }).click());
  expect(onChangeViewValue).toHaveBeenLastCalledWith(new Date(2026, 10, 30), "week");
});
