# @weekwise/core

📖 **[Documentation and live examples](https://weekwise.dev/guides/date-adapters/)** on [weekwise.dev](https://weekwise.dev)

Framework-agnostic core of the weekwise calendar. It has no runtime dependencies.

It contains:

- **`DateAdapter`**: the interface every date library adapter implements. The calendar
  never calls a date library directly, only this interface.
- **Localization**: `resolveMessages(locale, overrides)` returns the interface strings for the
  adapter's `locale`. The visible words come from `Intl` (`intlMessages`) for any locale; the
  labels `Intl` cannot phrase well (screen-reader names of the navigation buttons, "+3 more")
  come from `builtInMessages` for 14 languages; English fills whatever is left.
- **Types** shared by every UI package: `WeekDay`, `CalendarMessages`, `DateFormatPatterns`,
  `Coordinates`, `ClientRect`, `MoveTransform`…
- **Layout and DOM utilities**: event layout (`arrangeRects`), scroll and geometry helpers.

You normally don't install it directly: UI packages such as `@weekwise/react` and
adapters such as `@weekwise/adapter-date-fns` depend on it.

## Writing your own adapter

`DateAdapter<TDate>` is generic over the date type: `Date` by default, or any other
(`Temporal.ZonedDateTime`, a Day.js object…). The calendar takes and gives dates of that type
and never looks inside them: every read, change and comparison goes through the adapter.

```ts
import type { DateAdapter } from "@weekwise/core";

export class MyAdapter implements DateAdapter<MyDate> {
  readonly locale = "en-GB"; // BCP 47 code: selects interface language and heading formats
  readonly weekStartsOn = 1; // default first day of the week
  readonly timeZone = "Europe/Berlin"; // optional IANA zone; omit for the runtime's zone
  toMillis(date: MyDate | number | string) { /* epoch ms: keys, sorting, timers */ }
  fromMillis(millis: number): MyDate { /* the date at epoch ms */ }
  // implement every other method of the interface
}
```

Methods take `TDate | number | string` (a timestamp or an ISO string) and return `TDate`.
Wall-clock methods (`getHours`, `getStartOfDay`, `addDays`…) work in the adapter's time zone,
and headings are formatted with `Intl` in it.

Pass it to the UI package (for React: `<DateLocalizationProvider adapter={MyAdapter}>`).
`@weekwise/adapter-date-fns` is a reference implementation for `Date`,
`@weekwise/adapter-temporal` for another date type and time zones.

## License

MIT
