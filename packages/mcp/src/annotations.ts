import type { ToolAnnotations } from "@modelcontextprotocol/server";

/**
 * Every weekwise tool only computes from its input: it reads nothing outside it, changes
 * nothing and gives the same answer again. Directories ask for each hint to be explicit.
 */
export const READ_ONLY_TOOL: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};
