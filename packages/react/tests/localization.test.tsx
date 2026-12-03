import { act, render, screen } from "@testing-library/react";
import { enUS } from "date-fns/locale/en-US";
import { uk } from "date-fns/locale/uk";
import { ru } from "date-fns/locale/ru";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import Calendar from "../src/Calendar";
import { DateLocalizationProvider } from "../src/date-localization";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 3, 10)); // Thu 3 Dec 2026
});
afterEach(() => vi.useRealTimers());

const normalize = (text: string | null) => text?.replace(/\s+/g, " ");

it("renders the interface and dates in the adapter's language", () => {
  render(
    <DateLocalizationProvider adapter={new DateFnsAdapter({ locale: ru })}>
      <Calendar defaultView="month">{() => null}</Calendar>
    </DateLocalizationProvider>
  );

  expect(screen.getByRole("button", { name: "Сегодня" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Неделя" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Назад" })).toBeTruthy();
  expect(normalize(screen.getByRole("button", { name: "Выбрать дату" }).textContent)).toContain("декабрь 2026 г.");
  expect(screen.getByText("пнд")).toBeTruthy();
});

it("generates the interface words from Intl for a language without a built-in translation", () => {
  render(
    <DateLocalizationProvider adapter={new DateFnsAdapter({ locale: uk })}>
      <Calendar defaultView="month">{() => null}</Calendar>
    </DateLocalizationProvider>
  );

  expect(screen.getByRole("button", { name: "Сьогодні" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "День" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Тиждень" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Місяць" })).toBeTruthy();
});

it("switches the language at runtime together with the dates", () => {
  const adapters = { en: new DateFnsAdapter(), ru: new DateFnsAdapter({ locale: ru }) };
  let setLanguage: (language: keyof typeof adapters) => void = () => {};

  function App() {
    const [language, set] = useState<keyof typeof adapters>("en");
    setLanguage = set;
    return (
      <DateLocalizationProvider adapter={adapters[language]}>
        <Calendar defaultView="week">{() => null}</Calendar>
      </DateLocalizationProvider>
    );
  }

  render(<App />);
  expect(normalize(screen.getByRole("button", { name: "Choose date" }).textContent)).toContain("30 Nov – 6 Dec 2026");

  act(() => setLanguage("ru"));
  expect(screen.getByRole("button", { name: "Сегодня" })).toBeTruthy();
  expect(normalize(screen.getByRole("button", { name: "Выбрать дату" }).textContent)).toContain(
    "30 нояб. – 6 дек. 2026 г."
  );
  expect(screen.queryByRole("button", { name: "Today" })).toBeNull();
});

it("overrides single strings on top of the translation", () => {
  render(
    <DateLocalizationProvider adapter={new DateFnsAdapter({ locale: ru })} messages={{ today: "Сейчас" }}>
      <Calendar>{() => null}</Calendar>
    </DateLocalizationProvider>
  );

  expect(screen.getByRole("button", { name: "Сейчас" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Месяц" })).toBeTruthy();
});

it("starts the week on the locale's first day unless startWeek is set", () => {
  const onChangeViewValue = vi.fn();
  const { rerender } = render(
    <DateLocalizationProvider adapter={new DateFnsAdapter({ locale: enUS })}>
      <Calendar onChangeViewValue={onChangeViewValue}>{() => null}</Calendar>
    </DateLocalizationProvider>
  );
  // en-US weeks start on Sunday
  expect(normalize(screen.getByRole("button", { name: "Choose date" }).textContent)).toContain("Nov 29 – Dec 5, 2026");

  rerender(
    <DateLocalizationProvider adapter={new DateFnsAdapter({ locale: enUS })}>
      <Calendar startWeek={1}>{() => null}</Calendar>
    </DateLocalizationProvider>
  );
  expect(normalize(screen.getByRole("button", { name: "Choose date" }).textContent)).toContain("Nov 30 – Dec 6, 2026");
});
