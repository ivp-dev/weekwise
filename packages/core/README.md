# @weekwise/core

Framework-agnostic core of the weekwise calendar. It has no runtime dependencies.

It contains:

- **`DateAdapter`**: the interface every date library adapter implements. The calendar
  never calls a date library directly, only this interface.
- **Localization**: built-in interface translations (`builtInMessages`) and
  `resolveMessages(locale, overrides)`, picked by the adapter's `locale`.
- **Types** shared by every UI package: `WeekDay`, `CalendarMessages`, `DateFormatPatterns`,
  `Coordinates`, `ClientRect`, `MoveTransform`…
- **Layout and DOM utilities**: event layout (`arrangeRects`), scroll and geometry helpers.

You normally don't install it directly: UI packages such as `@weekwise/react` and
adapters such as `@weekwise/adapter-date-fns` depend on it.

## Writing your own adapter

```ts
import type { DateAdapter } from "@weekwise/core";

export class MyAdapter implements DateAdapter {
  readonly locale = "en-GB"; // BCP 47 code: selects interface language and heading formats
  readonly weekStartsOn = 1; // default first day of the week
  // implement every method of the interface
}
```

Pass it to the UI package (for React: `<DateLocalizationProvider adapter={MyAdapter}>`).
`@weekwise/adapter-date-fns` is a complete reference implementation.

## License

MIT
