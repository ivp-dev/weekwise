type KeysOfUnion<T> = T extends T ? keyof T : never;
type ObjectKeys<T extends Record<string | number, unknown>> = Exclude<KeysOfUnion<T>, symbol>;

export default function objectKeys<T extends Record<string | number, unknown>>(
  obj: T
): `${ObjectKeys<T>}`[] {
  return Object.keys(obj) as `${ObjectKeys<T>}`[];
}
