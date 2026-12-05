/** `version` of package.json, put in by Vite. */
declare const WEEKWISE_MCP_VERSION: string;

/** A file's content as a string, put in by Vite. */
declare module "*?raw" {
  const content: string;
  export default content;
}

// Stylesheets are bundled by Vite; they have no exports.
declare module "*.css";
