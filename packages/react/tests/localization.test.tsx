import { act, render, screen } from "@testing-library/react";
import { enUS } from "date-fns/locale/en-US";
import { fi } from "date-fns/locale/fi";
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
      <Calendar defaultView="month" renderEvent={() => null} />
    </DateLocalizationProvider>
  );

  expect(screen.getByRole("button", { name: "Сегодня" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Неделя" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Назад" })).toBeTruthy();
  expect(normalize(screen.getByRole("button", { name: /^Выбрать дату: / }).textContent)).toContain("декабрь 2026 г.");
  expect(screen.getByText("пнд")).toBeTruthy();
});

it("generates the interface words from Intl for a language without a built-in translation", () => {
  render(
    <DateLocalizationProvider adapter={new DateFnsAdapter({ locale: fi })}>
      <Calendar defaultView="month" renderEvent={() => null} />
    </DateLocalizationProvider>
  );

  expect(screen.getByRole("button", { name: "Tänään" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Päivä" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Viikko" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Kuukausi" })).toBeTruthy();
});

it("switches the language at runtime together with the dates", () => {
  const adapters = { en: new DateFnsAdapter(), ru: new DateFnsAdapter({ locale: ru }) };
  let setLanguage: (language: keyof typeof adapters) => void = () => {};

  function App() {
    const [language, set] = useState<keyof typeof adapters>("en");
    setLanguage = set;
    return (
      <DateLocalizationProvider adapter={adapters[language]}>
        <Calendar defaultView="week" renderEvent={() => null} />
      </DateLocalizationProvider>
    );
  }

  render(<App />);
  expect(normalize(screen.getByRole("button", { name: /^Choose date/ }).textContent)).toContain("30 Nov – 6 Dec 2026");

  act(() => setLanguage("ru"));
  expect(screen.getByRole("button", { name: "Сегодня" })).toBeTruthy();
  expect(normalize(screen.getByRole("button", { name: /^Выбрать дату: / }).textContent)).toContain(
    "30 нояб. – 6 дек. 2026 г."
  );
  expect(screen.queryByRole("button", { name: "Today" })).toBeNull();
});

it("overrides single strings on top of the translation", () => {
  render(
    <DateLocalizationProvider adapter={new DateFnsAdapter({ locale: ru })} messages={{ today: "Сейчас" }}>
      <Calendar renderEvent={() => null} />
    </DateLocalizationProvider>
  );

  expect(screen.getByRole("button", { name: "Сейчас" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Месяц" })).toBeTruthy();
});

it("starts the week on the locale's first day unless startWeek is set", () => {
  const onChangeViewValue = vi.fn();
  const { rerender } = render(
    <DateLocalizationProvider adapter={new DateFnsAdapter({ locale: enUS })}>
      <Calendar onChangeViewValue={onChangeViewValue} renderEvent={() => null} />
    </DateLocalizationProvider>
  );
  // en-US weeks start on Sunday
  expect(normalize(screen.getByRole("button", { name: /^Choose date/ }).textContent)).toContain("Nov 29 – Dec 5, 2026");

  rerender(
    <DateLocalizationProvider adapter={new DateFnsAdapter({ locale: enUS })}>
      <Calendar startWeek={1} renderEvent={() => null} />
    </DateLocalizationProvider>
  );
  expect(normalize(screen.getByRole("button", { name: /^Choose date/ }).textContent)).toContain("Nov 30 – Dec 6, 2026");
});
