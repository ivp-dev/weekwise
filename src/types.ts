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
export type Language = 'en' | 'fr' | 'es' | 'it' | 'de' | 'zh' | 'nl';
