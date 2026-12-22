/**
 * @weekwise/react and @weekwise/dom have the same options and exports. Checked by `pnpm typecheck`
 * alone: a line with an error below names what only one of the packages has. What belongs to one of
 * them for a reason goes in its `…Only` type; anything else goes in both packages.
 */
import type { HTMLAttributes } from "react";

import type * as Dom from "@weekwise/dom";
import type * as React from "@weekwise/react";

type Item = { id: string };
type ReactProps = Omit<React.CalendarProps<Item>, keyof HTMLAttributes<HTMLDivElement> | "ref" | "key">;
type DomOptions = Dom.CalendarOptions<Item>;

/** An uncontrolled start: the DOM calendar keeps its own view and date anyway. */
type ReactOnlyOption = "defaultView" | "defaultViewValue";
/** Given to `DateLocalizationProvider` in React. */
type DomOnlyOption = "adapter" | "messages";
/** Options that give content, a React node or a DOM one: compared by what they get. */
type ContentOption = "renderEvent" | "renderExternalDrop" | "pointerPreviewFormat";
/** Differ by design: components in React, functions that make elements in the DOM package. */
type OwnShapeOption = "renderDateNavigator" | "views";

type ReactOnlyExport =
  | "default"
  | "Calendar"
  | "CalendarBase"
  | "DateLocalizationContext"
  | "DateLocalizationProvider"
  | "DateNavigator"
  | "DatePicker"
  | "MessagesContext"
  | "useDateUtils"
  | "useMessages";
type DomOnlyExport = "createCalendar" | "createCalendarBase";

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Flat<T> = { [K in keyof T]: T[K] };
type RequiredKeys<T> = { [K in keyof T]-?: undefined extends T[K] ? never : K }[keyof T];
type ArgumentsOf<T> = Parameters<Extract<T, (...args: never[]) => unknown>>;
/** The names of the shared options whose types differ. */
type Differing<Names extends keyof ReactProps & keyof DomOptions> = {
  [K in Names]: Equal<Flat<Pick<ReactProps, K>>, Flat<Pick<DomOptions, K>>> extends true ? never : K;
}[Names];
type DifferingArguments = {
  [K in ContentOption]: Equal<ArgumentsOf<ReactProps[K]>, ArgumentsOf<DomOptions[K]>> extends true ? never : K;
}[ContentOption];

type SharedOption = Exclude<keyof ReactProps & keyof DomOptions, ContentOption | OwnShapeOption>;

/** Takes no name: the error tells the ones given. */
type None<Names extends never> = Names;

export type Parity = [
  optionsOfReactAlone: None<Exclude<keyof ReactProps, keyof DomOptions | ReactOnlyOption>>,
  optionsOfDomAlone: None<Exclude<keyof DomOptions, keyof ReactProps | DomOnlyOption>>,
  optionsOfOtherTypes: None<Differing<SharedOption>>,
  contentOfOtherArguments: None<DifferingArguments>,
  requiredInReact: None<RequiredKeys<ReactProps>>,
  requiredInDom: None<Exclude<RequiredKeys<DomOptions>, DomOnlyOption>>,
  viewsOfReactAlone: None<Exclude<keyof React.CalendarViews<Item>, keyof Dom.CalendarViews<Item>>>,
  viewsOfDomAlone: None<Exclude<keyof Dom.CalendarViews<Item>, keyof React.CalendarViews<Item>>>,
  exportsOfReactAlone: None<Exclude<keyof typeof React, keyof typeof Dom | ReactOnlyExport>>,
  exportsOfDomAlone: None<Exclude<keyof typeof Dom, keyof typeof React | DomOnlyExport>>,
];
