export type Coordinates = { x: number; y: number };
export type Position = { left: number; top: number };
export type Size = { width: number; height: number };
export interface ClientRect {
  width: number;
  height: number;
  top: number;
  left: number;
  right: number;
  bottom: number;
}
export type SelectValue<Value, Multiple> = Multiple extends true ? Value[] : Value | null;
export type Language = "en" | "fr" | "es" | "it" | "de" | "zh" | "nl";

export type MoveTransform = Size & Position & Coordinates;

export type MoveTransformModifier<Context = unknown> = (args: {
  context: Context | null;
  translate: Coordinates;
  transform: MoveTransform;
  delta: Coordinates;
  activeNodeRect: ClientRect | null;
  containerNodeRect: ClientRect | null;
  initialTranslate: Coordinates;
}) => MoveTransform;
