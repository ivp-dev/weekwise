import type { CSSProperties } from "react";

export type CSSVarStyle = CSSProperties & Record<`--${string}`, string | number>;

export const toCSSVarStyle = (style: Record<string, string | number | undefined>): CSSVarStyle =>
  style as CSSVarStyle;