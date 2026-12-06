import { getViewStrings } from "../src/calendar/strings";

describe("view strings", () => {
  it("counts the proposed times of a month day in the language's plural forms", () => {
    const ru = getViewStrings("ru-RU");
    expect([1, 2, 5, 21].map(ru.proposals)).toEqual(["1 вариант", "2 варианта", "5 вариантов", "21 вариант"]);
    const uk = getViewStrings("uk");
    expect([1, 3, 11].map(uk.proposals)).toEqual(["1 варіант", "3 варіанти", "11 варіантів"]);
    const en = getViewStrings("en-GB");
    expect([1, 2].map(en.proposals)).toEqual(["1 option", "2 options"]);
  });

  it("falls back to English for a language it has no words for", () => {
    expect(getViewStrings("ja").busyAllDay).toBe("busy all day");
  });
});
