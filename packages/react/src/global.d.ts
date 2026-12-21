declare module "*.module.css" {
  const classes: Record<string, string>;
  export default classes;
}

type EmptyObject = {};
type AnyString = string & {};

// Other stylesheets (the themes in stories) are bundled by Vite; they have no exports.
declare module "*.css";
