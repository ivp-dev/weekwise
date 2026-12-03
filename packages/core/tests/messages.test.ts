import { describe, expect, it } from "vitest";

import { builtInMessages, resolveMessages } from "../src";

describe("resolveMessages", () => {
  it("picks the built-in translation by language, with region fallback", () => {
    expect(resolveMessages("ru").today).toBe("Сегодня");
    expect(resolveMessages("ru-RU").today).toBe("Сегодня");
    expect(resolveMessages("de_AT").today).toBe("Heute");
    expect(resolveMessages("zh-CN").month).toBe("月");
  });

  it("falls back to English for unknown languages", () => {
    expect(resolveMessages("pt-BR")).toBe(builtInMessages.en);
  });

  it("applies overrides on top of the translation", () => {
    const messages = resolveMessages("ru", { today: "Сейчас" });
    expect(messages.today).toBe("Сейчас");
    expect(messages.week).toBe("Неделя");
    expect(messages.more(3)).toBe("ещё 3");
  });

  it("has every string in every built-in language", () => {
    const keys = Object.keys(builtInMessages.en).sort();
    for (const messages of Object.values(builtInMessages)) {
      expect(Object.keys(messages).sort()).toEqual(keys);
      expect(messages.more(2)).toContain("2");
    }
  });
});
