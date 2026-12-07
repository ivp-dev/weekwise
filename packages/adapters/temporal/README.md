# @weekwise/adapter-temporal

📖 **[Documentation and live examples](https://weekwise.dev/guides/time-zones/)** on [weekwise.dev](https://weekwise.dev)

[Temporal](https://tc39.es/proposal-temporal/docs/) adapter for the weekwise calendar. With it
the calendar takes and gives `Temporal.ZonedDateTime`s and shows any IANA time zone: days start
at its midnight and times are its wall-clock times, wherever the user is. It implements the
`DateAdapter` interface from `@weekwise/core` and has no other dependencies.

```bash
npm install @weekwise/adapter-temporal
```

It uses the global `Temporal`, built into Node 26 and recent browsers. Where the runtime has
none, install `temporal-polyfill` and import the adapter's polyfill entry once, before the
adapter is used. It sets `Temporal` only where it is missing:

```ts
import "@weekwise/adapter-temporal/polyfill";
```

For TypeScript, add `"ESNext.Temporal"` to `lib` (TypeScript 6+).

## Usage

```tsx
import { TemporalAdapter } from "@weekwise/adapter-temporal";

const adapter = new TemporalAdapter({ locale: "en-US", timeZone: "America/New_York" });

<DateLocalizationProvider adapter={adapter}>
  <Calendar
    items={meetings}
    eventTimeFrameResolver={(m) => ({ start: m.start, end: m.end })}
    onEventChange={(m, start, end) => save(m.id, start, end)}
    renderEvent={(m) => m.title}
  />
</DateLocalizationProvider>
```

`start` and `end` in the callbacks are `Temporal.ZonedDateTime`s in the adapter's zone. Dates
you give the calendar may be in any zone: a meeting at 09:00 in Berlin shows at 03:00 in
New York. Switching the adapter to another zone keeps the day the user sees.

## Options

| Option | Default | |
| --- | --- | --- |
| `locale` | `"en-GB"` | BCP 47 locale: names, formats, the first day of the week, the interface language. From `Intl`: no locale files. |
| `timeZone` | the runtime's | IANA time zone the calendar shows. |
| `formats` | | Overrides of the built-in patterns (below). |

`withLocale(locale)` and `withTimeZone(timeZone)` return a copy with the other settings kept.
`from(value)` reads an `Instant`, `PlainDateTime`, `PlainDate`, `Date` or epoch nanoseconds
(`bigint`) as a `ZonedDateTime` in the adapter's zone.

## Formats

Temporal has no format strings, so a pattern is either `Intl.DateTimeFormat` options or tokens:

```ts
new TemporalAdapter({
  formats: {
    timeShort: { hour: "2-digit", minute: "2-digit" }, // localized
    date: "dd.MM.yyyy", // tokens
  },
});
```

Tokens: `yyyy` `yy` year, `M` `MM` month, `MMM` `MMMM` month name in a date (genitive where a
language has it: Polish "15 maja"), `LLL` `LLLL` month name on its own ("maj"), `d` `dd` day, `EEE`
`EEEE` `EEEEE` weekday, `H` `HH` `h` `hh` hour, `m` `mm` minutes, `s` `ss` seconds, `SSS`
milliseconds, `a` day period, `'text'` literal text. `parse`, `tryParse` and `isMatch` read
both kinds of patterns.

Built-in patterns are localized `Intl` options: `en-US` gets `05/15/2024, 2:30 PM`, `en-GB`
`15/05/2024, 14:30`, `de` `15.05.2024, 14:30`.

| Pattern | Used for |
| --- | --- |
| `timeShort` | Hour labels, now line, drag preview |
| `date` | Drag preview |
| `weekdayShort` | Column headers, date picker |
| others | Your own `format(date, "dateTime")` calls |

## License

MIT
