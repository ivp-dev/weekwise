/**
 * Interface strings of the calendar (buttons, labels, accessible names).
 * Dates are formatted by the date adapter; these are the words around them.
 */
export interface CalendarMessages {
  today: string;
  day: string;
  week: string;
  month: string;
  year: string;
  /** Accessible name of the "previous period" button. */
  previous: string;
  /** Accessible name of the "next period" button. */
  next: string;
  /** Accessible name of the date picker button and dialog. */
  chooseDate: string;
  /** Accessible name of the view list shown in place of the view tabs in a narrow calendar. */
  chooseView: string;
  previousMonth: string;
  nextMonth: string;
  /** Accessible names of the date picker's arrows among the months of a year. */
  previousYear: string;
  nextYear: string;
  /** Accessible names of the date picker's arrows among the pages of years. */
  previousYears: string;
  nextYears: string;
  /** Accessible names of the date picker's title, which zooms out to the months, then the years. */
  chooseMonth: string;
  chooseYear: string;
  /** Label for events hidden in a month cell, e.g. "+3 more". */
  more: (count: number) => string;
  /** Accessible name of the button to events above the scrolled timeline of a day. */
  earlier: (count: number) => string;
  /** Accessible name of the button to events below the scrolled timeline of a day. */
  later: (count: number) => string;
  /** Label of the row of all-day events above the timeline. */
  allDay: string;
  /** Accessible name of the sidebar, and of the toolbar button that opens it when it slides in. */
  sidebar: string;
  /** Accessible name of the button that closes the sidebar when it slides in. */
  closeSidebar: string;
}

/**
 * The strings `Intl` cannot produce well: accessible names of the navigation buttons and the
 * hidden events labels. The visible words (`today`, `day`, `week`, `month`, `year`) come from `Intl`.
 */
export type CalendarLabels = Pick<
  CalendarMessages,
  | "previous"
  | "next"
  | "chooseDate"
  | "chooseView"
  | "previousMonth"
  | "nextMonth"
  | "previousYear"
  | "nextYear"
  | "previousYears"
  | "nextYears"
  | "chooseMonth"
  | "chooseYear"
  | "more"
  | "earlier"
  | "later"
  | "allDay"
  | "sidebar"
  | "closeSidebar"
>;

/** Every string in English: the fallback for whatever a locale lacks. */
const english: CalendarMessages = {
  today: "Today",
  day: "Day",
  week: "Week",
  month: "Month",
  year: "Year",
  previous: "Previous",
  next: "Next",
  chooseDate: "Choose date",
  chooseView: "View",
  previousMonth: "Previous month",
  nextMonth: "Next month",
  previousYear: "Previous year",
  nextYear: "Next year",
  previousYears: "Previous years",
  nextYears: "Next years",
  chooseMonth: "Choose month",
  chooseYear: "Choose year",
  more: (count) => `+${count} more`,
  earlier: (count) => `Earlier events: ${count}`,
  later: (count) => `Later events: ${count}`,
  allDay: "All day",
  sidebar: "Sidebar",
  closeSidebar: "Close sidebar",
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
    chooseView: "Вид",
    previousMonth: "Предыдущий месяц",
    nextMonth: "Следующий месяц",
    previousYear: "Предыдущий год",
    nextYear: "Следующий год",
    previousYears: "Предыдущие годы",
    nextYears: "Следующие годы",
    chooseMonth: "Выбрать месяц",
    chooseYear: "Выбрать год",
    more: (count) => `ещё ${count}`,
    earlier: (count) => `События выше: ${count}`,
    later: (count) => `События ниже: ${count}`,
    allDay: "Весь день",
    sidebar: "Боковая панель",
    closeSidebar: "Закрыть панель",
  },
  de: {
    previous: "Zurück",
    next: "Weiter",
    chooseDate: "Datum wählen",
    chooseView: "Ansicht",
    previousMonth: "Vorheriger Monat",
    nextMonth: "Nächster Monat",
    previousYear: "Vorheriges Jahr",
    nextYear: "Nächstes Jahr",
    previousYears: "Vorherige Jahre",
    nextYears: "Nächste Jahre",
    chooseMonth: "Monat wählen",
    chooseYear: "Jahr wählen",
    more: (count) => `+${count} weitere`,
    earlier: (count) => `Frühere Termine: ${count}`,
    later: (count) => `Spätere Termine: ${count}`,
    allDay: "Ganztägig",
    sidebar: "Seitenleiste",
    closeSidebar: "Seitenleiste schließen",
  },
  fr: {
    previous: "Précédent",
    next: "Suivant",
    chooseDate: "Choisir une date",
    chooseView: "Vue",
    previousMonth: "Mois précédent",
    nextMonth: "Mois suivant",
    previousYear: "Année précédente",
    nextYear: "Année suivante",
    previousYears: "Années précédentes",
    nextYears: "Années suivantes",
    chooseMonth: "Choisir un mois",
    chooseYear: "Choisir une année",
    more: (count) => `+${count} de plus`,
    earlier: (count) => `Événements plus tôt: ${count}`,
    later: (count) => `Événements plus tard: ${count}`,
    allDay: "Toute la journée",
    sidebar: "Panneau latéral",
    closeSidebar: "Fermer le panneau",
  },
  es: {
    previous: "Anterior",
    next: "Siguiente",
    chooseDate: "Elegir fecha",
    chooseView: "Vista",
    previousMonth: "Mes anterior",
    nextMonth: "Mes siguiente",
    previousYear: "Año anterior",
    nextYear: "Año siguiente",
    previousYears: "Años anteriores",
    nextYears: "Años siguientes",
    chooseMonth: "Elegir mes",
    chooseYear: "Elegir año",
    more: (count) => `+${count} más`,
    earlier: (count) => `Eventos anteriores: ${count}`,
    later: (count) => `Eventos posteriores: ${count}`,
    allDay: "Todo el día",
    sidebar: "Panel lateral",
    closeSidebar: "Cerrar el panel",
  },
  it: {
    previous: "Precedente",
    next: "Successivo",
    chooseDate: "Scegli data",
    chooseView: "Vista",
    previousMonth: "Mese precedente",
    nextMonth: "Mese successivo",
    previousYear: "Anno precedente",
    nextYear: "Anno successivo",
    previousYears: "Anni precedenti",
    nextYears: "Anni successivi",
    chooseMonth: "Scegli mese",
    chooseYear: "Scegli anno",
    more: (count) => `+${count} altri`,
    earlier: (count) => `Eventi precedenti: ${count}`,
    later: (count) => `Eventi successivi: ${count}`,
    allDay: "Tutto il giorno",
    sidebar: "Pannello laterale",
    closeSidebar: "Chiudi il pannello",
  },
  nl: {
    previous: "Vorige",
    next: "Volgende",
    chooseDate: "Datum kiezen",
    chooseView: "Weergave",
    previousMonth: "Vorige maand",
    nextMonth: "Volgende maand",
    previousYear: "Vorig jaar",
    nextYear: "Volgend jaar",
    previousYears: "Vorige jaren",
    nextYears: "Volgende jaren",
    chooseMonth: "Maand kiezen",
    chooseYear: "Jaar kiezen",
    more: (count) => `+${count} meer`,
    earlier: (count) => `Eerdere afspraken: ${count}`,
    later: (count) => `Latere afspraken: ${count}`,
    allDay: "Hele dag",
    sidebar: "Zijbalk",
    closeSidebar: "Zijbalk sluiten",
  },
  zh: {
    previous: "上一页",
    next: "下一页",
    chooseDate: "选择日期",
    chooseView: "视图",
    previousMonth: "上个月",
    nextMonth: "下个月",
    previousYear: "上一年",
    nextYear: "下一年",
    previousYears: "前几年",
    nextYears: "后几年",
    chooseMonth: "选择月份",
    chooseYear: "选择年份",
    more: (count) => `还有 ${count} 项`,
    earlier: (count) => `更早的日程: ${count}`,
    later: (count) => `更晚的日程: ${count}`,
    allDay: "全天",
    sidebar: "侧边栏",
    closeSidebar: "关闭侧边栏",
  },
  uk: {
    previous: "Назад",
    next: "Вперед",
    chooseDate: "Вибрати дату",
    chooseView: "Вигляд",
    previousMonth: "Попередній місяць",
    nextMonth: "Наступний місяць",
    previousYear: "Попередній рік",
    nextYear: "Наступний рік",
    previousYears: "Попередні роки",
    nextYears: "Наступні роки",
    chooseMonth: "Вибрати місяць",
    chooseYear: "Вибрати рік",
    more: (count) => `ще ${count}`,
    earlier: (count) => `Події вище: ${count}`,
    later: (count) => `Події нижче: ${count}`,
    allDay: "Увесь день",
    sidebar: "Бічна панель",
    closeSidebar: "Закрити панель",
  },
  pt: {
    previous: "Anterior",
    next: "Próximo",
    chooseDate: "Escolher data",
    chooseView: "Visualização",
    previousMonth: "Mês anterior",
    nextMonth: "Próximo mês",
    previousYear: "Ano anterior",
    nextYear: "Próximo ano",
    previousYears: "Anos anteriores",
    nextYears: "Próximos anos",
    chooseMonth: "Escolher mês",
    chooseYear: "Escolher ano",
    more: (count) => `+${count} mais`,
    earlier: (count) => `Eventos anteriores: ${count}`,
    later: (count) => `Eventos posteriores: ${count}`,
    allDay: "Dia inteiro",
    sidebar: "Painel lateral",
    closeSidebar: "Fechar o painel",
  },
  pl: {
    previous: "Poprzedni",
    next: "Następny",
    chooseDate: "Wybierz datę",
    chooseView: "Widok",
    previousMonth: "Poprzedni miesiąc",
    nextMonth: "Następny miesiąc",
    previousYear: "Poprzedni rok",
    nextYear: "Następny rok",
    previousYears: "Poprzednie lata",
    nextYears: "Następne lata",
    chooseMonth: "Wybierz miesiąc",
    chooseYear: "Wybierz rok",
    more: (count) => `+${count} więcej`,
    earlier: (count) => `Wcześniejsze wydarzenia: ${count}`,
    later: (count) => `Późniejsze wydarzenia: ${count}`,
    allDay: "Cały dzień",
    sidebar: "Panel boczny",
    closeSidebar: "Zamknij panel",
  },
  tr: {
    previous: "Önceki",
    next: "Sonraki",
    chooseDate: "Tarih seç",
    chooseView: "Görünüm",
    previousMonth: "Önceki ay",
    nextMonth: "Sonraki ay",
    previousYear: "Önceki yıl",
    nextYear: "Sonraki yıl",
    previousYears: "Önceki yıllar",
    nextYears: "Sonraki yıllar",
    chooseMonth: "Ay seç",
    chooseYear: "Yıl seç",
    more: (count) => `+${count} daha`,
    earlier: (count) => `Önceki etkinlikler: ${count}`,
    later: (count) => `Sonraki etkinlikler: ${count}`,
    allDay: "Tüm gün",
    sidebar: "Kenar çubuğu",
    closeSidebar: "Kenar çubuğunu kapat",
  },
  ja: {
    previous: "前へ",
    next: "次へ",
    chooseDate: "日付を選択",
    chooseView: "表示",
    previousMonth: "前月",
    nextMonth: "翌月",
    previousYear: "前年",
    nextYear: "翌年",
    previousYears: "前の年",
    nextYears: "次の年",
    chooseMonth: "月を選択",
    chooseYear: "年を選択",
    more: (count) => `他 ${count} 件`,
    earlier: (count) => `前の予定: ${count}`,
    later: (count) => `後の予定: ${count}`,
    allDay: "終日",
    sidebar: "サイドバー",
    closeSidebar: "サイドバーを閉じる",
  },
  ko: {
    previous: "이전",
    next: "다음",
    chooseDate: "날짜 선택",
    chooseView: "보기",
    previousMonth: "이전 달",
    nextMonth: "다음 달",
    previousYear: "이전 연도",
    nextYear: "다음 연도",
    previousYears: "이전 연도 목록",
    nextYears: "다음 연도 목록",
    chooseMonth: "월 선택",
    chooseYear: "연도 선택",
    more: (count) => `${count}개 더보기`,
    earlier: (count) => `이전 일정: ${count}`,
    later: (count) => `이후 일정: ${count}`,
    allDay: "종일",
    sidebar: "사이드바",
    closeSidebar: "사이드바 닫기",
  },
};

/**
 * Interface strings generated from the `Intl` data of the runtime, for any locale:
 * `today`, `day`, `week`, `month`, `previousMonth`, `nextMonth`, `previousYear`, `nextYear` and `more`.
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
    messages.previousYear = capitalize(relative.format(-1, "year"));
    messages.nextYear = capitalize(relative.format(1, "year"));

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
      const year = field("year");
      if (year) messages.year = year;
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
export function resolveMessages(locale: string, overrides?: Partial<CalendarMessages>): CalendarMessages {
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
