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

const en: CalendarMessages = {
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

const ru: CalendarMessages = {
  today: "Сегодня",
  day: "День",
  week: "Неделя",
  month: "Месяц",
  previous: "Назад",
  next: "Вперёд",
  chooseDate: "Выбрать дату",
  previousMonth: "Предыдущий месяц",
  nextMonth: "Следующий месяц",
  more: (count) => `ещё ${count}`,
};

const de: CalendarMessages = {
  today: "Heute",
  day: "Tag",
  week: "Woche",
  month: "Monat",
  previous: "Zurück",
  next: "Weiter",
  chooseDate: "Datum wählen",
  previousMonth: "Vorheriger Monat",
  nextMonth: "Nächster Monat",
  more: (count) => `+${count} weitere`,
};

const fr: CalendarMessages = {
  today: "Aujourd’hui",
  day: "Jour",
  week: "Semaine",
  month: "Mois",
  previous: "Précédent",
  next: "Suivant",
  chooseDate: "Choisir une date",
  previousMonth: "Mois précédent",
  nextMonth: "Mois suivant",
  more: (count) => `+${count} de plus`,
};

const es: CalendarMessages = {
  today: "Hoy",
  day: "Día",
  week: "Semana",
  month: "Mes",
  previous: "Anterior",
  next: "Siguiente",
  chooseDate: "Elegir fecha",
  previousMonth: "Mes anterior",
  nextMonth: "Mes siguiente",
  more: (count) => `+${count} más`,
};

const it: CalendarMessages = {
  today: "Oggi",
  day: "Giorno",
  week: "Settimana",
  month: "Mese",
  previous: "Precedente",
  next: "Successivo",
  chooseDate: "Scegli data",
  previousMonth: "Mese precedente",
  nextMonth: "Mese successivo",
  more: (count) => `+${count} altri`,
};

const nl: CalendarMessages = {
  today: "Vandaag",
  day: "Dag",
  week: "Week",
  month: "Maand",
  previous: "Vorige",
  next: "Volgende",
  chooseDate: "Datum kiezen",
  previousMonth: "Vorige maand",
  nextMonth: "Volgende maand",
  more: (count) => `+${count} meer`,
};

const zh: CalendarMessages = {
  today: "今天",
  day: "日",
  week: "周",
  month: "月",
  previous: "上一页",
  next: "下一页",
  chooseDate: "选择日期",
  previousMonth: "上个月",
  nextMonth: "下个月",
  more: (count) => `还有 ${count} 项`,
};

/**
 * Built-in interface translations, keyed by language subtag.
 * Other languages: pass a full {@link CalendarMessages} object as `messages`.
 */
export const builtInMessages: Readonly<Record<string, CalendarMessages>> = {
  en,
  ru,
  de,
  fr,
  es,
  it,
  nl,
  zh,
};

/**
 * Interface strings for a locale: the built-in translation of `"pt-BR"`, then of `"pt"`,
 * then English, with `overrides` applied on top.
 */
export function resolveMessages(
  locale: string,
  overrides?: Partial<CalendarMessages>
): CalendarMessages {
  const tag = locale.toLowerCase();
  const language = tag.split(/[-_]/)[0];
  const base = builtInMessages[tag] ?? builtInMessages[language] ?? en;
  return overrides ? { ...base, ...overrides } : base;
}
