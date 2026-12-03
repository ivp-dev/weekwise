import isNotNull from "./isNotNull";

export default function hasOwnProperty<TObj, TProp extends keyof any>(
  obj: TObj,
  prop: TProp
): boolean {
  return isNotNull(obj) && Object.prototype.hasOwnProperty.call(obj, prop);
}
