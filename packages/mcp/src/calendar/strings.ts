/** Words of the calendar view around the calendar; the calendar's own come from @weekwise/core. */
export interface ViewStrings {
  hint: string;
  /** The hint in the month view, where a day is opened, not a time picked. */
  monthHint: string;
  /** The hint when whole days are picked, in every view. */
  daysHint: string;
  proposed: string;
  ownTime: string;
  /** Days the user drew themselves. */
  ownDays: string;
  allDay: string;
  pickTime: string;
  /** In place of the choice while no days are picked. */
  pickDays: string;
  overlaps: (titles: string) => string;
  confirm: string;
  /** The button once the choice is made: hosts may leave the message for the user to send. */
  chosen: string;
  /** Opening of the message with the choice, before its exact times: "I choose 07/12/2026, 14:00 - 14:45". */
  choice: (label: string) => string;
  /** A month day's count of proposed times: "2 options". */
  proposals: (count: number) => string;
  /** A month day holding the chosen time: "chosen 09:30". */
  chosenAt: (time: string) => string;
  /** A month day's busy time: "busy 10:00–11:30". */
  busyAt: (range: string) => string;
  /** A month day's busy time of several people: "busy: Anna, Ben". */
  busyPeople: (names: string) => string;
  /** A month day that is busy all day. */
  busyAllDay: string;
}

/** "2 варианта": the count, then the form of the word the locale's plural rules pick. */
function plural(locale: string, forms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }) {
  const rules = new Intl.PluralRules(locale);
  return (count: number) => `${count} ${forms[rules.select(count)] ?? forms.other}`;
}

const english: ViewStrings = {
  hint: "Drag, resize or double-click a proposed time, or draw your own.",
  monthHint: "Click a day to pick a time in it.",
  daysHint: "Drag or stretch the proposed days, or draw your own in the row above the hours or in the month.",
  proposed: "Proposed",
  ownTime: "Your time",
  ownDays: "Your days",
  allDay: "all day",
  pickTime: "Pick a time in the calendar.",
  pickDays: "Pick days in the calendar.",
  overlaps: (titles) => `overlaps ${titles}`,
  confirm: "Confirm",
  chosen: "Chosen",
  choice: (label) => `I choose ${label}`,
  proposals: plural("en", { one: "option", other: "options" }),
  chosenAt: (time) => `chosen ${time}`,
  busyAt: (range) => `busy ${range}`,
  busyPeople: (names) => `busy: ${names}`,
  busyAllDay: "busy all day",
};

const strings: Record<string, ViewStrings> = {
  en: english,
  ru: {
    hint: "Перетащите или растяните предложенное время, или нарисуйте своё.",
    monthHint: "Нажмите на день, чтобы выбрать время в нём.",
    daysHint: "Перетащите или растяните предложенные дни, или нарисуйте свои в строке над часами или в месяце.",
    proposed: "Вариант",
    ownTime: "Ваше время",
    ownDays: "Ваши дни",
    allDay: "весь день",
    pickTime: "Выберите время в календаре.",
    pickDays: "Выберите дни в календаре.",
    overlaps: (titles) => `пересекается с: ${titles}`,
    confirm: "Подтвердить",
    chosen: "Выбрано",
    choice: (label) => `Выбираю ${label}`,
    proposals: plural("ru", { one: "вариант", few: "варианта", many: "вариантов", other: "варианта" }),
    chosenAt: (time) => `выбрано ${time}`,
    busyAt: (range) => `занято ${range}`,
    busyPeople: (names) => `заняты: ${names}`,
    busyAllDay: "занят весь день",
  },
  uk: {
    hint: "Перетягніть або розтягніть запропонований час, або намалюйте свій.",
    monthHint: "Натисніть на день, щоб вибрати час у ньому.",
    daysHint: "Перетягніть або розтягніть запропоновані дні, або намалюйте свої в рядку над годинами чи в місяці.",
    proposed: "Варіант",
    ownTime: "Ваш час",
    ownDays: "Ваші дні",
    allDay: "весь день",
    pickTime: "Виберіть час у календарі.",
    pickDays: "Виберіть дні в календарі.",
    overlaps: (titles) => `перетинається з: ${titles}`,
    confirm: "Підтвердити",
    chosen: "Вибрано",
    choice: (label) => `Обираю ${label}`,
    proposals: plural("uk", { one: "варіант", few: "варіанти", many: "варіантів", other: "варіанта" }),
    chosenAt: (time) => `вибрано ${time}`,
    busyAt: (range) => `зайнято ${range}`,
    busyPeople: (names) => `зайняті: ${names}`,
    busyAllDay: "зайнятий весь день",
  },
  de: {
    hint: "Ziehen oder dehnen Sie eine vorgeschlagene Zeit oder zeichnen Sie eine eigene.",
    monthHint: "Klicken Sie auf einen Tag, um darin eine Zeit zu wählen.",
    daysHint:
      "Ziehen oder dehnen Sie die vorgeschlagenen Tage oder zeichnen Sie eigene in der Zeile über den Stunden oder im Monat.",
    proposed: "Vorschlag",
    ownTime: "Ihre Zeit",
    ownDays: "Ihre Tage",
    allDay: "ganztägig",
    pickTime: "Wählen Sie eine Zeit im Kalender.",
    pickDays: "Wählen Sie Tage im Kalender.",
    overlaps: (titles) => `überschneidet sich mit ${titles}`,
    confirm: "Bestätigen",
    chosen: "Ausgewählt",
    choice: (label) => `Ich wähle ${label}`,
    proposals: plural("de", { one: "Vorschlag", other: "Vorschläge" }),
    chosenAt: (time) => `gewählt ${time}`,
    busyAt: (range) => `belegt ${range}`,
    busyPeople: (names) => `belegt: ${names}`,
    busyAllDay: "ganztägig belegt",
  },
  fr: {
    hint: "Déplacez ou étirez un créneau proposé, ou dessinez le vôtre.",
    monthHint: "Cliquez sur un jour pour y choisir un créneau.",
    daysHint:
      "Déplacez ou étirez les jours proposés, ou dessinez les vôtres dans la ligne au-dessus des heures ou dans le mois.",
    proposed: "Proposé",
    ownTime: "Votre créneau",
    ownDays: "Vos jours",
    allDay: "toute la journée",
    pickTime: "Choisissez un créneau dans le calendrier.",
    pickDays: "Choisissez des jours dans le calendrier.",
    overlaps: (titles) => `chevauche ${titles}`,
    confirm: "Confirmer",
    chosen: "Choisi",
    choice: (label) => `Je choisis ${label}`,
    proposals: plural("fr", { one: "créneau", other: "créneaux" }),
    chosenAt: (time) => `choisi ${time}`,
    busyAt: (range) => `occupé ${range}`,
    busyPeople: (names) => `occupés : ${names}`,
    busyAllDay: "occupé toute la journée",
  },
  es: {
    hint: "Arrastra o ajusta una hora propuesta, o dibuja la tuya.",
    monthHint: "Haz clic en un día para elegir una hora en él.",
    daysHint: "Arrastra o ajusta los días propuestos, o dibuja los tuyos en la fila sobre las horas o en el mes.",
    proposed: "Propuesta",
    ownTime: "Tu hora",
    ownDays: "Tus días",
    allDay: "todo el día",
    pickTime: "Elige una hora en el calendario.",
    pickDays: "Elige días en el calendario.",
    overlaps: (titles) => `se solapa con ${titles}`,
    confirm: "Confirmar",
    chosen: "Elegido",
    choice: (label) => `Elijo ${label}`,
    proposals: plural("es", { one: "propuesta", other: "propuestas" }),
    chosenAt: (time) => `elegida ${time}`,
    busyAt: (range) => `ocupado ${range}`,
    busyPeople: (names) => `ocupados: ${names}`,
    busyAllDay: "ocupado todo el día",
  },
};

/** The view's words in the locale's language, English when it has none. */
export function getViewStrings(locale: string): ViewStrings {
  const language = locale.toLowerCase().split("-")[0] ?? "en";
  return strings[language] ?? english;
}
