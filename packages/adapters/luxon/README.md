# @weekwise/adapter-luxon

📖 **[Documentation and live examples](https://weekwise.dev/guides/date-adapters/)** on [weekwise.dev](https://weekwise.dev)

[Luxon](https://moment.github.io/luxon) adapter for the weekwise calendar. It implements
the `DateAdapter` interface from `@weekwise/core`.

```bash
npm install @weekwise/adapter-luxon luxon
```

`luxon` (3.4 or later) is a peer dependency, so your app controls its version.

## Usage

```tsx
import { LuxonAdapter } from "@weekwise/adapter-luxon";

// React
<DateLocalizationProvider adapter={LuxonAdapter}>…</DateLocalizationProvider>

// with a language
const adapter = new LuxonAdapter({ locale: "fr" });
<DateLocalizationProvider adapter={adapter}>…</DateLocalizationProvider>
```

## Localization

Pass a BCP 47 locale string. Luxon formats with the browser's `Intl`, so there are no locale
files to import. The locale sets:

- month and weekday names;
- date and time formats: built-in patterns use Luxon macro tokens (`D`, `DDD`, `t`, `f`),
  so `en-US` gets `5/15/2024, 2:30 PM`, `en-GB` `15/05/2024, 14:30`, `ru` `15.05.2024, 14:30`;
- the first day of the week (`adapter.weekStartsOn`, from `Intl.Locale` week info), the
  calendar's default `startWeek`;
- `adapter.locale`, which the calendar uses to pick its interface language and to format
  toolbar headings.

Without a locale the adapter uses `en-GB`: day-first dates, 24-hour time, weeks from Monday.

## Time zone

`timeZone` shows the calendar in an IANA time zone: days start at its midnight and times are
its wall-clock times, wherever the user is. Dates stay `Date`s, that is moments in time.

```ts
new LuxonAdapter({ locale: "en-US", timeZone: "America/New_York" });
```

```ts
const ruAdapter = new LuxonAdapter({ locale: "ru" });
const sameFormatsInGerman = ruAdapter.withLocale("de"); // keeps `formats` overrides
```

## Formats

Override any built-in pattern with [Luxon tokens](https://moment.github.io/luxon/#/formatting?id=table-of-tokens):

```ts
new LuxonAdapter({ formats: { timeShort: "HH:mm", weekdayShort: "ccccc" } });
```

| Pattern | Default | Used for |
| --- | --- | --- |
| `timeShort` | `t` | Hour labels, now line, drag preview |
| `date` | `D` | Drag preview |
| `weekdayShort` | `ccc` | Column headers, date picker |
| `dateTime`, `dateTimeShort`, `dateTimeLong` | `F`, `f`, `ff` | Your own `format(date, "dateTime")` calls |
| `dateLong`, `dateShort`, `time`, `monthLong`, `month`, `dayNum`, `weekdayLong`, `timeCompact` | | Your own formatting |

`formatDistanceToNow` returns Luxon's relative time with its direction (`"1 hour ago"`).

## License

MIT
