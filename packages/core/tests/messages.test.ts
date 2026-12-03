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
    const pt = resolveMessages("pt-BR");
    expect(pt.today).toBe("Hoje");
    expect([pt.day, pt.week, pt.month]).toEqual(["Dia", "Semana", "Mês"]);
    expect(pt.nextMonth).toBe("Próximo mês");

    const uk = resolveMessages("uk");
    expect([uk.today, uk.day, uk.week, uk.month]).toEqual(["Сьогодні", "День", "Тиждень", "Місяць"]);

    expect(resolveMessages("ja").month).toBe("月");
  });

  it("formats the hidden events count with the locale's digits", () => {
    expect(resolveMessages("pt-BR").more(1234)).toBe("+1.234");
    expect(resolveMessages("ar-EG").more(3)).toBe("+٣");
  });

  it("keeps English where Intl has no equivalent", () => {
    const pt = resolveMessages("pt-BR");
    expect(pt.previous).toBe(builtInMessages.en.previous);
    expect(pt.chooseDate).toBe(builtInMessages.en.chooseDate);
  });

  it("accepts underscores and caches the generated strings", () => {
    expect(resolveMessages("pt_BR").today).toBe("Hoje");
    expect(resolveMessages("pt-BR")).toBe(resolveMessages("pt-BR"));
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
    const labels = ["chooseDate", "more", "next", "nextMonth", "previous", "previousMonth"];
    // English is the full fallback set, so it has the labels and more
    const { en, ...others } = builtInMessages;
    expect(Object.keys(en)).toEqual(expect.arrayContaining(labels));
    for (const messages of Object.values(others)) {
      expect(Object.keys(messages).sort()).toEqual(labels);
      expect(messages.more(2)).toContain("2");
    }
  });

  it("takes the visible words from Intl and the labels from the built-in table", () => {
    const ru = resolveMessages("ru");
    expect([ru.today, ru.day, ru.week, ru.month]).toEqual(["Сегодня", "День", "Неделя", "Месяц"]);
    // Intl phrases it for a sentence ("В прошлом месяце"); the label is a button name
    expect(ru.previousMonth).toBe("Предыдущий месяц");
    expect(ru.previous).toBe("Назад");
    expect(ru.more(3)).toBe("ещё 3");
  });
});
