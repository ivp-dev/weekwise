import { describe, expect, it } from "vitest";

import { builtInMessages, resolveMessages } from "../src";

describe("resolveMessages", () => {
  it("picks the built-in translation by language, with region fallback", () => {
    expect(resolveMessages("ru").today).toBe("Сегодня");
    expect(resolveMessages("ru-RU").today).toBe("Сегодня");
    expect(resolveMessages("de_AT").today).toBe("Heute");
    expect(resolveMessages("zh-CN").month).toBe("月");
  });

  it("generates strings from Intl for languages without a built-in translation", () => {
    const fi = resolveMessages("fi");
    expect([fi.today, fi.day, fi.week, fi.month]).toEqual(["Tänään", "Päivä", "Viikko", "Kuukausi"]);
    expect(fi.nextMonth).toBe("Ensi kuussa");

    const sv = resolveMessages("sv-SE");
    expect([sv.today, sv.day, sv.week, sv.month]).toEqual(["I dag", "Dag", "Vecka", "Månad"]);
  });

  it("formats the hidden events count with the locale's digits", () => {
    expect(resolveMessages("fi").more(1234)).toBe(`+${(1234).toLocaleString("fi")}`);
    expect(resolveMessages("ar-EG").more(3)).toBe("+٣");
  });

  it("keeps English where Intl has no equivalent", () => {
    const fi = resolveMessages("fi");
    expect(fi.previous).toBe(builtInMessages.en.previous);
    expect(fi.chooseDate).toBe(builtInMessages.en.chooseDate);
    expect(fi.allDay).toBe("All day");
  });

  it("labels the all-day row in every built-in language", () => {
    expect(resolveMessages("ru").allDay).toBe("Весь день");
    expect(resolveMessages("de-AT").allDay).toBe("Ganztägig");
    expect(resolveMessages("ja").allDay).toBe("終日");
  });

  it("accepts underscores and caches the generated strings", () => {
    expect(resolveMessages("sv_SE").today).toBe("I dag");
    expect(resolveMessages("sv-SE")).toBe(resolveMessages("sv-SE"));
  });

  it("falls back to English for unknown or invalid locales", () => {
    expect(resolveMessages("zz")).toEqual(builtInMessages.en);
    expect(() => resolveMessages("not a locale!")).not.toThrow();
    expect(resolveMessages("not a locale!").today).toBe("Today");
  });

  it("applies overrides on top of the translation", () => {
    const messages = resolveMessages("ru", { today: "Сейчас" });
    expect(messages.today).toBe("Сейчас");
    expect(messages.week).toBe("Неделя");
    expect(messages.more(3)).toBe("ещё 3");
  });

  it("has every label in every built-in language", () => {
    const labels = [
      "agenda",
      "allDay",
      "chooseDate",
      "chooseMonth",
      "chooseView",
      "chooseYear",
      "dayOf",
      "earlier",
      "fromTime",
      "later",
      "more",
      "next",
      "nextMonth",
      "nextYear",
      "nextYears",
      "noEvents",
      "noResource",
      "previous",
      "previousMonth",
      "previousYear",
      "previousYears",
      "repeats",
      "untilTime",
    ];
    // English is the full fallback set, so it has the labels and more
    const { en, ...others } = builtInMessages;
    expect(Object.keys(en)).toEqual(expect.arrayContaining(labels));
    for (const messages of Object.values(others)) {
      expect(Object.keys(messages).sort()).toEqual(labels);
      expect(messages.more(2)).toContain("2");
      expect(messages.earlier(2)).toContain("2");
      expect(messages.later(2)).toContain("2");
      expect(messages.fromTime("22:00")).toContain("22:00");
      expect(messages.untilTime("06:00")).toContain("06:00");
      expect(messages.dayOf(2, 4)).toMatch(/2.*4|4.*2/);
    }
  });

  it("takes the visible words from Intl and the labels from the built-in table", () => {
    const ru = resolveMessages("ru");
    expect([ru.today, ru.day, ru.week, ru.month, ru.year]).toEqual(["Сегодня", "День", "Неделя", "Месяц", "Год"]);
    // Intl phrases it for a sentence ("В прошлом месяце"); the label is a button name
    expect(ru.previousMonth).toBe("Предыдущий месяц");
    expect(ru.previous).toBe("Назад");
    expect(ru.more(3)).toBe("ещё 3");

    // the built-in labels are keyed by language, so every region shares them
    expect(resolveMessages("pt-BR").previousMonth).toBe("Mês anterior");
    expect(resolveMessages("pt-PT").today).toBe("Hoje");
  });
});
