// MCP tool annotations, one row per tool: hosts use them to decide what needs approval and what is safe to repeat. Every
// tool works on local project files only (openWorldHint false) and none deletes saved work (destructiveHint false).
import type { ToolAnnotations } from "@modelcontextprotocol/server";
import { TOOL } from "../shared/types.js";

const READ = { readOnlyHint: true, idempotentHint: true } as const;
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false } as const;
const REPEATABLE_WRITE = { ...WRITE, idempotentHint: true } as const;

const TABLE: Readonly<Record<string, ToolAnnotations>> = {
  [TOOL.begin]: WRITE,
  [TOOL.asset]: REPEATABLE_WRITE,
  [TOOL.guide]: READ,
  [TOOL.preview]: READ,
  [TOOL.show]: WRITE,
  [TOOL.update]: WRITE,
  [TOOL.record]: WRITE,
  [TOOL.project]: READ,
  [TOOL.recall]: READ,
  // App-only calls come from the view itself and only touch the local project store or log. Hosts such as T3 Code ask
  // the person to approve every view-initiated call that is not marked read-only, which loops forever.
  [TOOL.figureState]: { readOnlyHint: true },
  [TOOL.viewLog]: { readOnlyHint: true },
};

/** The annotations of a tool; an unknown name is a bug in the registration. */
export function annotationsOf(name: string): ToolAnnotations {
  const row = TABLE[name];
  if (row === undefined) throw new Error(`${name} has no annotations row`);
  return { ...row, openWorldHint: false };
}
