import type { CalendarView } from "./calendar";
import type { ShownDays } from "./shownDays";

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
  /** Heading of the column of events that belong to none of the calendar's resources. */
  noResource: string;
  /** The agenda view in the toolbar. */
  agenda: string;
  /** In the agenda: a day, or a whole period, without events. */
  noEvents: string;
  /** In the agenda: the time of an event that goes on into the next day, e.g. "from 22:00". */
  fromTime: (time: string) => string;
  /** In the agenda: the time of an event that goes on from the day before, e.g. "until 06:00". */
  untilTime: (time: string) => string;
  /** In the agenda: which of its days an event of several is listed in, e.g. "day 2 of 4". */
  dayOf: (day: number, count: number) => string;
  /** In the agenda: beside a recurring event. */
  repeats: string;
}

/**
 * The strings `Intl` cannot produce well: accessible names of the navigation buttons and the
 * hidden events labels, the words of the agenda. The visible words (`today`, `day`, `week`, `month`, `year`) come from `Intl`.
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
  | "noResource"
  | "agenda"
  | "noEvents"
  | "fromTime"
  | "untilTime"
  | "dayOf"
  | "repeats"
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
  noResource: "No resource",
  agenda: "Agenda",
  noEvents: "No events",
  fromTime: (time) => `from ${time}`,
  untilTime: (time) => `until ${time}`,
  dayOf: (day, count) => `day ${day} of ${count}`,
  repeats: "repeats",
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
    noResource: "Без ресурса",
    agenda: "Повестка",
    noEvents: "Нет событий",
    fromTime: (time) => `с ${time}`,
    untilTime: (time) => `до ${time}`,
    dayOf: (day, count) => `день ${day} из ${count}`,
    repeats: "повторяется",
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
    noResource: "Ohne Ressource",
    agenda: "Agenda",
    noEvents: "Keine Termine",
    fromTime: (time) => `ab ${time}`,
    untilTime: (time) => `bis ${time}`,
    dayOf: (day, count) => `Tag ${day} von ${count}`,
    repeats: "wiederholt sich",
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
    noResource: "Sans ressource",
    agenda: "Agenda",
    noEvents: "Aucun événement",
    fromTime: (time) => `dès ${time}`,
    untilTime: (time) => `jusqu’à ${time}`,
    dayOf: (day, count) => `jour ${day} sur ${count}`,
    repeats: "périodique",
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
    noResource: "Sin recurso",
    agenda: "Agenda",
    noEvents: "Sin eventos",
    fromTime: (time) => `desde ${time}`,
    untilTime: (time) => `hasta ${time}`,
    dayOf: (day, count) => `día ${day} de ${count}`,
    repeats: "se repite",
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
    noResource: "Senza risorsa",
    agenda: "Agenda",
    noEvents: "Nessun evento",
    fromTime: (time) => `dalle ${time}`,
    untilTime: (time) => `fino alle ${time}`,
    dayOf: (day, count) => `giorno ${day} di ${count}`,
    repeats: "si ripete",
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
    noResource: "Zonder resource",
    agenda: "Agenda",
    noEvents: "Geen afspraken",
    fromTime: (time) => `vanaf ${time}`,
    untilTime: (time) => `tot ${time}`,
    dayOf: (day, count) => `dag ${day} van ${count}`,
    repeats: "herhaalt zich",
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
    noResource: "未分配资源",
    agenda: "日程",
    noEvents: "没有日程",
    fromTime: (time) => `${time} 开始`,
    untilTime: (time) => `${time} 结束`,
    dayOf: (day, count) => `第 ${day} 天，共 ${count} 天`,
    repeats: "重复",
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
    noResource: "Без ресурсу",
    agenda: "Розклад",
    noEvents: "Немає подій",
    fromTime: (time) => `з ${time}`,
    untilTime: (time) => `до ${time}`,
    dayOf: (day, count) => `день ${day} з ${count}`,
    repeats: "повторюється",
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
    noResource: "Sem recurso",
    agenda: "Agenda",
    noEvents: "Sem eventos",
    fromTime: (time) => `a partir das ${time}`,
    untilTime: (time) => `até ${time}`,
    dayOf: (day, count) => `dia ${day} de ${count}`,
    repeats: "repete-se",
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
    noResource: "Bez zasobu",
    agenda: "Plan",
    noEvents: "Brak wydarzeń",
    fromTime: (time) => `od ${time}`,
    untilTime: (time) => `do ${time}`,
    dayOf: (day, count) => `dzień ${day} z ${count}`,
    repeats: "powtarza się",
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
    noResource: "Kaynaksız",
    agenda: "Ajanda",
    noEvents: "Etkinlik yok",
    fromTime: (time) => `başlangıç ${time}`,
    untilTime: (time) => `bitiş ${time}`,
    dayOf: (day, count) => `${day}. gün / ${count}`,
    repeats: "yinelenir",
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
    noResource: "リソースなし",
    agenda: "予定リスト",
    noEvents: "予定なし",
    fromTime: (time) => `${time} から`,
    untilTime: (time) => `${time} まで`,
    dayOf: (day, count) => `${count} 日中 ${day} 日目`,
    repeats: "繰り返し",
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
    noResource: "리소스 없음",
    agenda: "일정 목록",
    noEvents: "일정 없음",
    fromTime: (time) => `${time}부터`,
    untilTime: (time) => `${time}까지`,
    dayOf: (day, count) => `${count}일 중 ${day}일째`,
    repeats: "반복",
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

/**
 * The name of a view in the toolbar. A week view of some days in a row is named by their number,
 * "3 days", unless `messages` have a word of their own for it.
 */
export function getViewName(
  locale: string,
  messages: CalendarMessages,
  view: CalendarView,
  { count }: ShownDays
): string {
  if (view !== "week" || count === undefined || messages.week !== resolveMessages(locale).week) return messages[view];
  const options = { style: "unit", unit: "day", unitDisplay: "long" } as const;
  try {
    return new Intl.NumberFormat(locale.replace(/_/g, "-"), options).format(count);
  } catch {
    // a locale of the page's own, as "x-pseudo": the other words are English then too
    return new Intl.NumberFormat("en", options).format(count);
  }
}
