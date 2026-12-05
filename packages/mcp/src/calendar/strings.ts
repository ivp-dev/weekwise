/** Words of the calendar view around the calendar; the calendar's own come from @weekwise/core. */
export interface ViewStrings {
  hint: string;
  proposed: string;
  ownTime: string;
  allDay: string;
  pickTime: string;
  overlaps: (titles: string) => string;
  confirm: string;
  /** The button once the choice is made: hosts may leave the message for the user to send. */
  chosen: string;
  /** Opening of the message with the choice, before its exact times: "I choose 07/12/2026, 14:00 - 14:45". */
  choice: (label: string) => string;
}

const english: ViewStrings = {
  hint: "Drag, resize or double-click a proposed time, or draw your own.",
  proposed: "Proposed",
  ownTime: "Your time",
  allDay: "all day",
  pickTime: "Pick a time in the calendar.",
  overlaps: (titles) => `overlaps ${titles}`,
  confirm: "Confirm",
  chosen: "Chosen",
  choice: (label) => `I choose ${label}`,
};

const strings: Record<string, ViewStrings> = {
  en: english,
  ru: {
    hint: "Перетащите или растяните предложенное время, или нарисуйте своё.",
    proposed: "Вариант",
    ownTime: "Ваше время",
    allDay: "весь день",
    pickTime: "Выберите время в календаре.",
    overlaps: (titles) => `пересекается с: ${titles}`,
    confirm: "Подтвердить",
    chosen: "Выбрано",
    choice: (label) => `Выбираю ${label}`,
  },
  uk: {
    hint: "Перетягніть або розтягніть запропонований час, або намалюйте свій.",
    proposed: "Варіант",
    ownTime: "Ваш час",
    allDay: "весь день",
    pickTime: "Виберіть час у календарі.",
    overlaps: (titles) => `перетинається з: ${titles}`,
    confirm: "Підтвердити",
    chosen: "Вибрано",
    choice: (label) => `Обираю ${label}`,
  },
  de: {
    hint: "Ziehen oder dehnen Sie eine vorgeschlagene Zeit oder zeichnen Sie eine eigene.",
    proposed: "Vorschlag",
    ownTime: "Ihre Zeit",
    allDay: "ganztägig",
    pickTime: "Wählen Sie eine Zeit im Kalender.",
    overlaps: (titles) => `überschneidet sich mit ${titles}`,
    confirm: "Bestätigen",
    chosen: "Ausgewählt",
    choice: (label) => `Ich wähle ${label}`,
  },
  fr: {
    hint: "Déplacez ou étirez un créneau proposé, ou dessinez le vôtre.",
    proposed: "Proposé",
    ownTime: "Votre créneau",
    allDay: "toute la journée",
    pickTime: "Choisissez un créneau dans le calendrier.",
    overlaps: (titles) => `chevauche ${titles}`,
    confirm: "Confirmer",
    chosen: "Choisi",
    choice: (label) => `Je choisis ${label}`,
  },
  es: {
    hint: "Arrastra o ajusta una hora propuesta, o dibuja la tuya.",
    proposed: "Propuesta",
    ownTime: "Tu hora",
    allDay: "todo el día",
    pickTime: "Elige una hora en el calendario.",
    overlaps: (titles) => `se solapa con ${titles}`,
    confirm: "Confirmar",
    chosen: "Elegido",
    choice: (label) => `Elijo ${label}`,
  },
};

/** The view's words in the locale's language, English when it has none. */
export function getViewStrings(locale: string): ViewStrings {
  const language = locale.toLowerCase().split("-")[0] ?? "en";
  return strings[language] ?? english;
}
