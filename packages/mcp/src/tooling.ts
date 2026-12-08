import type { CallToolResult, jsonSchemaValidator, ToolAnnotations } from "@modelcontextprotocol/server";
import { AgentToolError } from "@weekwise/agent-tools";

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

/**
 * Lets every input through: the tool validates it itself, with messages written for the model,
 * while the JSON Schema is still what clients list.
 */
export const passThroughValidator: jsonSchemaValidator = {
  getValidator: () => (input) => ({ valid: true, data: input as never, errorMessage: undefined }),
};

export function textResult(text: string, isError = false): CallToolResult {
  return { content: [{ type: "text", text }], isError };
}

/** A mistake in the call becomes an error result: the model reads why and corrects it. Anything else is thrown again. */
export function agentToolErrorResult(error: unknown): CallToolResult {
  if (error instanceof AgentToolError) return textResult(error.message, true);
  throw error;
}
