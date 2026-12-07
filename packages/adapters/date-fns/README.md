# @weekwise/adapter-date-fns

📖 **[Documentation and live examples](https://weekwise.dev/guides/date-adapters/)** on [weekwise.dev](https://weekwise.dev)

[date-fns](https://date-fns.org) adapter for the weekwise calendar. It implements
the `DateAdapter` interface from `@weekwise/core`.

```bash
npm install @weekwise/adapter-date-fns date-fns
```

`date-fns` is a peer dependency, so your app controls its version.

## Usage

```tsx
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

// React
<DateLocalizationProvider adapter={DateFnsAdapter}>…</DateLocalizationProvider>

// with a language
import { fr } from "date-fns/locale/fr";
const adapter = new DateFnsAdapter({ locale: fr });
<DateLocalizationProvider adapter={adapter}>…</DateLocalizationProvider>
```

## Localization

Pass a [date-fns locale](https://date-fns.org/docs/I18n). It sets:

- month and weekday names;
- date and time formats: built-in patterns use date-fns localized tokens (`P`, `PPP`, `p`),
  so `en-US` gets `05/15/2024 2:30 PM`, `en-GB` `15/05/2024 14:30`, `de` `15.05.2024 14:30`;
- the first day of the week (`adapter.weekStartsOn`), the calendar's default `startWeek`;
- `adapter.locale` (`"fr"`, `"en-US"`…), which the calendar uses to pick its interface
  language and to format toolbar headings.

Without a locale the adapter uses `enGB`: day-first dates, 24-hour time, weeks from Monday.
Import only the locales you need: each `date-fns/locale/<code>` is a separate module.

```ts
import { de } from "date-fns/locale/de";
import { fr } from "date-fns/locale/fr";

const deAdapter = new DateFnsAdapter({ locale: de });
const sameFormatsInFrench = deAdapter.withLocale(fr); // keeps `formats` overrides
```

## Formats

Override any built-in pattern with date-fns tokens:

```ts
new DateFnsAdapter({
  locale: zhCN,
  formats: { timeShort: "HH:mm", weekdayShort: "EEEEEE" },
});
```

| Pattern | Default | Used for |
| --- | --- | --- |
| `timeShort` | `p` | Hour labels, now line, drag preview |
| `date` | `P` | Drag preview |
| `weekdayShort` | `EEE` | Column headers, date picker |
| `dateTime`, `dateTimeShort`, `dateTimeLong` | `Ppp`, `Pp`, `PPPp` | Your own `format(date, "dateTime")` calls |
| `dateLong`, `dateShort`, `time`, `monthLong`, `month`, `dayNum`, `weekdayLong`, `timeCompact` | | Your own formatting |

## License

MIT
