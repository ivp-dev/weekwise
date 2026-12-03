export default function omit<T, K extends keyof T>(props: T, ...keys: K[]): Omit<T, K> {
  const newProps = { ...props };
  for (const key of keys) {
    delete newProps[key];
  }
  return newProps;
}
