# @weekwise/adapter-dayjs

📖 **[Documentation and live examples](https://weekwise.dev/guides/date-adapters/)** on [weekwise.dev](https://weekwise.dev)

[Day.js](https://day.js.org) adapter for the weekwise calendar. It implements
the `DateAdapter` interface from `@weekwise/core`.

```bash
npm install @weekwise/adapter-dayjs dayjs
```

`dayjs` is a peer dependency, so your app controls its version. The adapter registers the
`customParseFormat`, `localizedFormat` and `relativeTime` plugins on it; they only add methods.

## Usage

```tsx
import { DayjsAdapter } from "@weekwise/adapter-dayjs";

// React
<DateLocalizationProvider adapter={DayjsAdapter}>…</DateLocalizationProvider>

// with a language
import fr from "dayjs/locale/fr";
const adapter = new DayjsAdapter({ locale: fr });
<DateLocalizationProvider adapter={adapter}>…</DateLocalizationProvider>
```

## Localization

Pass a [Day.js locale object](https://day.js.org/docs/en/i18n/i18n). It sets:

- month and weekday names;
- date and time formats: built-in patterns use Day.js localized tokens (`L`, `LL`, `LT`),
  so `en` gets `05/15/2024 2:30 PM`, `en-gb` `15/05/2024 14:30`, `ru` `15.05.2024 14:30`;
- the first day of the week (`adapter.weekStartsOn`), the calendar's default `startWeek`;
- `adapter.locale` (`"fr"`, `"en-GB"`; Day.js's base `en` becomes `"en-US"`), which the calendar
  uses to pick its interface language and to format toolbar headings.

The locale is registered with Day.js without changing its global locale. Without a locale the
adapter uses `en-gb`: day-first dates, 24-hour time, weeks from Monday.

```ts
import ru from "dayjs/locale/ru";
import de from "dayjs/locale/de";

const ruAdapter = new DayjsAdapter({ locale: ru });
const sameFormatsInGerman = ruAdapter.withLocale(de); // keeps `formats` overrides
```

## Formats

Override any built-in pattern with [Day.js tokens](https://day.js.org/docs/en/display/format):

```ts
new DayjsAdapter({ formats: { timeShort: "h:mm A", weekdayShort: "dd" } });
```

| Pattern | Default | Used for |
| --- | --- | --- |
| `timeShort` | `LT` | Hour labels, now line, drag preview |
| `date` | `L` | Drag preview |
| `weekdayShort` | `ddd` | Column headers, date picker |
| `dateTime`, `dateTimeShort`, `dateTimeLong` | `L LTS`, `L LT`, `LLL` | Your own `format(date, "dateTime")` calls |
| `dateLong`, `dateShort`, `time`, `monthLong`, `month`, `dayNum`, `weekdayLong`, `timeCompact` | | Your own formatting |

## License

MIT
