# @weekwise/adapter-date-fns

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
const adapter = new DateFnsAdapter("fr");
<DateLocalizationProvider adapter={adapter}>…</DateLocalizationProvider>
```

To change formats, extend the class and override `formatPatterns`.

## License

MIT
