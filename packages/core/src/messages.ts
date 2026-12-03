/**
 * Interface strings of the calendar (buttons, labels, accessible names).
 * Dates are formatted by the date adapter; these are the words around them.
 */
export interface CalendarMessages {
  today: string;
  day: string;
  week: string;
  month: string;
  /** Accessible name of the "previous period" button. */
  previous: string;
  /** Accessible name of the "next period" button. */
  next: string;
  /** Accessible name of the date picker button and dialog. */
  chooseDate: string;
  previousMonth: string;
  nextMonth: string;
  /** Label for events hidden in a month cell, e.g. "+3 more". */
  more: (count: number) => string;
}

/**
 * The strings `Intl` cannot produce well: accessible names of the navigation buttons and the
 * hidden events label. The visible words (`today`, `day`, `week`, `month`) come from `Intl`.
 */
export type CalendarLabels = Pick<
  CalendarMessages,
  "previous" | "next" | "chooseDate" | "previousMonth" | "nextMonth" | "more"
>;

/** Every string in English: the fallback for whatever a locale lacks. */
const english: CalendarMessages = {
  today: "Today",
  day: "Day",
  week: "Week",
  month: "Month",
  previous: "Previous",
  next: "Next",
  chooseDate: "Choose date",
  previousMonth: "Previous month",
  nextMonth: "Next month",
  more: (count) => `+${count} more`,
};

/**
 * Built-in translations of the labels, keyed by language subtag.
 * A language not listed here still gets its visible words from `Intl`.
 */
export const builtInMessages: Readonly<Record<string, CalendarLabels>> = {
  en: english,
  ru: {
    previous: "Назад",
    next: "Вперёд",
    chooseDate: "Выбрать дату",
    previousMonth: "Предыдущий месяц",
    nextMonth: "Следующий месяц",
    more: (count) => `ещё ${count}`,
  },
  de: {
    previous: "Zurück",
    next: "Weiter",
    chooseDate: "Datum wählen",
    previousMonth: "Vorheriger Monat",
    nextMonth: "Nächster Monat",
    more: (count) => `+${count} weitere`,
  },
  fr: {
    previous: "Précédent",
    next: "Suivant",
    chooseDate: "Choisir une date",
    previousMonth: "Mois précédent",
    nextMonth: "Mois suivant",
    more: (count) => `+${count} de plus`,
  },
  es: {
    previous: "Anterior",
    next: "Siguiente",
    chooseDate: "Elegir fecha",
    previousMonth: "Mes anterior",
    nextMonth: "Mes siguiente",
    more: (count) => `+${count} más`,
  },
  it: {
    previous: "Precedente",
    next: "Successivo",
    chooseDate: "Scegli data",
    previousMonth: "Mese precedente",
    nextMonth: "Mese successivo",
    more: (count) => `+${count} altri`,
  },
  nl: {
    previous: "Vorige",
    next: "Volgende",
    chooseDate: "Datum kiezen",
    previousMonth: "Vorige maand",
    nextMonth: "Volgende maand",
    more: (count) => `+${count} meer`,
  },
  zh: {
    previous: "上一页",
    next: "下一页",
    chooseDate: "选择日期",
    previousMonth: "上个月",
    nextMonth: "下个月",
    more: (count) => `还有 ${count} 项`,
  },
  uk: {
    previous: "Назад",
    next: "Вперед",
    chooseDate: "Вибрати дату",
    previousMonth: "Попередній місяць",
    nextMonth: "Наступний місяць",
    more: (count) => `ще ${count}`,
  },
  pt: {
    previous: "Anterior",
    next: "Próximo",
    chooseDate: "Escolher data",
    previousMonth: "Mês anterior",
    nextMonth: "Próximo mês",
    more: (count) => `+${count} mais`,
  },
  pl: {
    previous: "Poprzedni",
    next: "Następny",
    chooseDate: "Wybierz datę",
    previousMonth: "Poprzedni miesiąc",
    nextMonth: "Następny miesiąc",
    more: (count) => `+${count} więcej`,
  },
  tr: {
    previous: "Önceki",
    next: "Sonraki",
    chooseDate: "Tarih seç",
    previousMonth: "Önceki ay",
    nextMonth: "Sonraki ay",
    more: (count) => `+${count} daha`,
  },
  ja: {
    previous: "前へ",
    next: "次へ",
    chooseDate: "日付を選択",
    previousMonth: "前月",
    nextMonth: "翌月",
    more: (count) => `他 ${count} 件`,
  },
  ko: {
    previous: "이전",
    next: "다음",
    chooseDate: "날짜 선택",
    previousMonth: "이전 달",
    nextMonth: "다음 달",
    more: (count) => `${count}개 더보기`,
  },
};

/**
 * Interface strings generated from the `Intl` data of the runtime, for any locale:
 * `today`, `day`, `week`, `month`, `previousMonth`, `nextMonth` and `more`.
 * Returns only what the runtime could produce; nothing for a locale it does not know.
 */
export function intlMessages(locale: string): Partial<CalendarMessages> {
  const messages: Partial<CalendarMessages> = {};

  try {
    // Intl silently falls back to the runtime's default language for a locale it lacks
    if (Intl.RelativeTimeFormat.supportedLocalesOf(locale).length === 0) {
      return messages;
    }

    const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);

    const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    messages.today = capitalize(relative.format(0, "day"));
    // phrased for a sentence ("in the last month" in some languages): only used without a built-in label
    messages.previousMonth = capitalize(relative.format(-1, "month"));
    messages.nextMonth = capitalize(relative.format(1, "month"));

    const numbers = new Intl.NumberFormat(locale);
    messages.more = (count) => `+${numbers.format(count)}`;

    // `dateTimeField` names need Chrome 95, Firefox 95, Safari 15.4
    if (typeof Intl.DisplayNames === "function") {
      const fields = new Intl.DisplayNames(locale, { type: "dateTimeField" });
      const field = (code: string) => {
        const name = fields.of(code);
        return name ? capitalize(name) : undefined;
      };

      const day = field("day");
      const week = field("weekOfYear");
      const month = field("month");
      if (day) messages.day = day;
      if (week) messages.week = week;
      if (month) messages.month = month;
    }
  } catch {
    // an invalid locale tag or an older runtime: keep what was read
  }

  return messages;
}

const resolvedCache = new Map<string, CalendarMessages>();

/**
 * Interface strings for a locale, each from the first source that has it: `overrides`, the
 * built-in labels of `"pt-BR"`, then of `"pt"`, the strings generated from `Intl`, English.
 */
export function resolveMessages(
  locale: string,
  overrides?: Partial<CalendarMessages>
): CalendarMessages {
  const tag = locale.replace(/_/g, "-");
  let base = resolvedCache.get(tag);

  if (!base) {
    const lowerTag = tag.toLowerCase();
    const language = lowerTag.split("-")[0];
    base = {
      ...english,
      ...intlMessages(tag),
      ...(builtInMessages[lowerTag] ?? builtInMessages[language]),
    };
    resolvedCache.set(tag, base);
  }

  return overrides ? { ...base, ...overrides } : base;
}
