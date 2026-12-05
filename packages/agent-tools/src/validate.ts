import { z } from "zod";

import { AgentToolError } from "./iso";

/** Validates input against a schema, with every problem in one message the model can act on. */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) throw new AgentToolError(`Invalid input:\n${z.prettifyError(result.error)}`);
  return result.data;
}
