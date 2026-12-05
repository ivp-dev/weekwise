declare module "*.module.css" {
  const classes: Record<string, string>;
  export default classes;
}

type EmptyObject = {};
type AnyString = string & {};
